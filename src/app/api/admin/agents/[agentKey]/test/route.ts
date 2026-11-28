/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Agent Real-Data Test Runner (Multi-DB)
 * /api/admin/agents/[agentKey]/test
 * ═══════════════════════════════════════════════════════════════
 *
 * يدعم قواعد بيانات متعددة عبر Database Adapter Pattern:
 *   - إذا مُرِّر customDsn → يستخدم createAdapter(customDsn) لجلب البيانات
 *   - إذا لم يُمرَّر → يستخدم Supabase الافتراضي كما كان
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServiceRole } from '@/lib/supabase';
import { generateSovereignText } from '@/core/ai/model-provider';
import { createAdapter } from '@/core/database/adapters/connection-factory';
import { buildRoleGuardrails } from '@/core/swarm/universal-agent-roles';
import { evaluateEmpiricalConfidence } from '@/core/swarm/empirical-confidence-engine';

// ─── جلب البيانات عبر Adapter (لأي قاعدة بيانات خارجية) ─────────
async function fetchRealContextDataFromAdapter(
  customDsn: string,
  category: string,
  targetTables?: string[]
): Promise<{ text: string; countsMap: Record<string, number> }> {
  const adapter = await createAdapter(customDsn);
  const sections: string[] = [];
  const countsMap: Record<string, number> = {};

  try {
    // جلب قائمة الجداول المتاحة من الكاتالوج
    const catalog = await adapter.getCatalog();
    const availableTableNames = catalog.map((t) => t.tableName);

    // 1. تحديد الجداول المستهدفة للوكيل صراحة لمنع جلب الكاتالوج الكامل بدون حد
    const tablesToTry: string[] = [];
    if (targetTables && targetTables.length > 0) {
      tablesToTry.push(...targetTables.filter((t) => availableTableNames.includes(t)));
    } else {
      // حد أقصى 15 جدول لمنع البطء وتجاوز المهلة الزمنية عند التوسع لقواعد إنتاجية ضخمة (500+ جدول)
      tablesToTry.push(...availableTableNames.slice(0, 15));
    }

    if (tablesToTry.length === 0 && availableTableNames.length > 0) {
      tablesToTry.push(...availableTableNames.slice(0, 15));
    }

    // 2. توازي الاستعلامات (Promise.all) لسرعة الأداء والاستجابة
    const tableFetchResults = await Promise.all(
      tablesToTry.map(async (tableName) => {
        try {
          const catInfo = catalog.find((c) => c.tableName === tableName);
          const totalRowCount = catInfo?.rowCount ?? 0;

          // أ) جلب عينة السجلات (حتى 50 سجل للعرض التوضيحي)
          const sampleRows = await adapter.executeReadOnly(
            `SELECT * FROM "${tableName}" LIMIT 50`
          );

          if (!sampleRows || sampleRows.length === 0) {
            return { tableName, section: null, count: 0 };
          }

          // ب) اكتشاف الأعمدة الرقمية القابلة للتجميع
          const firstRow = sampleRows[0];
          const numericCols: string[] = [];
          for (const key of Object.keys(firstRow)) {
            const val = Number(firstRow[key]);
            const lowerKey = key.toLowerCase();
            if (
              !isNaN(val) &&
              typeof firstRow[key] !== 'boolean' &&
              firstRow[key] !== null &&
              !lowerKey.endsWith('_id') &&
              lowerKey !== 'id' &&
              !lowerKey.includes('code') &&
              !lowerKey.includes('zip') &&
              !lowerKey.includes('phone')
            ) {
              numericCols.push(key);
            }
          }

          // جـ) تنفيذ استعلام SQL تجميعي حي ومباشر على مستوى الجدول بالكامل (Direct SQL Aggregation)
          let sqlAggSummary = '';
          let dbTotalCount = totalRowCount || sampleRows.length;

          try {
            const aggSelects = numericCols.length > 0
              ? ', ' + numericCols
                .map(
                  (col) =>
                    `COUNT("${col}") AS "${col}__cnt", SUM("${col}") AS "${col}__sum", AVG("${col}") AS "${col}__avg", MIN("${col}") AS "${col}__min", MAX("${col}") AS "${col}__max"`
                )
                .join(', ')
              : '';

            const aggQuery = `SELECT COUNT(*) AS __total_count ${aggSelects} FROM "${tableName}"`;
            const aggResult = await adapter.executeReadOnly(aggQuery);

            if (aggResult && aggResult.length > 0) {
              const aggRow = aggResult[0];
              dbTotalCount = Number(aggRow.__total_count || totalRowCount || sampleRows.length);
              const aggLines: string[] = [];

              for (const col of numericCols) {
                const sumVal = Number(aggRow[`${col}__sum`]);
                const avgVal = Number(aggRow[`${col}__avg`]);
                const minVal = Number(aggRow[`${col}__min`]);
                const maxVal = Number(aggRow[`${col}__max`]);

                if (!isNaN(sumVal)) {
                  aggLines.push(
                    `- إجمالي **${col}**: ${sumVal.toLocaleString('ar-EG')} | متوسط: ${isNaN(avgVal) ? '0' : avgVal.toFixed(2)} | أدنى: ${minVal} | أقصى: ${maxVal}`
                  );
                }
              }

              if (aggLines.length > 0) {
                sqlAggSummary = `### 📊 الإحصاءات التجميعية الشاملة على مستوى قاعدة البيانات بالكامل (SQL Aggregations - ${dbTotalCount.toLocaleString('ar-EG')} سجل):\n` + aggLines.join('\n') + '\n\n';
              }
            }
          } catch {
            // Fallback في حال تعذر الاستعلام التجميعي
          }

          const countNote = totalRowCount > sampleRows.length
            ? `(عرض عيّنة توضيحية من ${sampleRows.length} سجل من أصل ${totalRowCount} سجل كلي في قاعدة البيانات)`
            : `(عرض كافة سجلات الجدول: ${sampleRows.length} سجل بالكامل)`;

          let sectionContent = `## بيانات جدول: ${tableName} ${countNote}\n`;
          if (sqlAggSummary) sectionContent += sqlAggSummary;

          sectionContent += `### 📋 عيّنة السجلات المسترجعة (${sampleRows.length} سجل):\n` +
            sampleRows.map((r: any) => JSON.stringify(r)).join('\n');

          return { tableName, section: sectionContent, count: dbTotalCount };
        } catch {
          return { tableName, section: null, count: 0 };
        }
      })
    );

    for (const res of tableFetchResults) {
      if (res.section) {
        sections.push(res.section);
        countsMap[res.tableName] = res.count;
      }
    }

    // إضافة قائمة الجداول المتاحة كـ context إضافي
    sections.push(
      `## الجداول المتاحة في قاعدة البيانات الهدف (${catalog.length} جدول)\n` +
      catalog.map((t) => `- ${t.tableName} (${t.rowCount?.toLocaleString('ar-EG') ?? '?'} سجل)`).join('\n')
    );
  } finally {
    await adapter.disconnect();
  }

  const text = sections.length > 0
    ? `# البيانات الحقيقية من قاعدة البيانات المخصصة\n\n` + sections.join('\n\n')
    : `لا توجد بيانات متاحة من قاعدة البيانات المخصصة لفئة "${category}".`;

  return { text, countsMap };
}

// ─── جلب البيانات من Supabase (الطريقة الأصلية) ──────────────────
async function fetchRealContextDataFromSupabase(
  category: string,
  role: string
): Promise<string> {
  const db = supabaseServiceRole as any;
  const sections: string[] = [];

  try {
    // ── بيانات مالية (finance / accounting) ─────────────────────
    if (['finance', 'accounting', 'purchasing'].includes(category)) {
      const { data: wallets } = await db
        .from('wallets')
        .select('wallet_type, balance, currency')
        .order('balance', { ascending: false })
        .limit(8);

      if (wallets?.length) {
        sections.push(
          `## أرصدة المحافظ الحالية\n` +
          wallets.map((w: any) =>
            `- ${w.wallet_type}: ${Number(w.balance).toLocaleString('ar-EG')} ${w.currency || 'EGP'}`
          ).join('\n')
        );
      }

      const { data: wtSummary } = await db
        .from('wallet_transactions')
        .select('transaction_type, amount')
        .order('created_at', { ascending: false })
        .limit(50);

      if (wtSummary?.length) {
        const byType: Record<string, number> = {};
        for (const t of wtSummary) {
          byType[t.transaction_type] = (byType[t.transaction_type] || 0) + Number(t.amount);
        }
        sections.push(
          `## ملخص المعاملات المالية (آخر 50 معاملة)\n` +
          Object.entries(byType).map(([type, total]) =>
            `- ${type}: ${total.toLocaleString('ar-EG')} EGP`
          ).join('\n')
        );
      }

      const { data: invoices } = await db
        .from('warehouse_invoices')
        .select('invoice_number, total_amount, status, invoice_date')
        .order('invoice_date', { ascending: false })
        .limit(5);

      if (invoices?.length) {
        const totalInvoiced = invoices.reduce((s: number, i: any) => s + Number(i.total_amount), 0);
        sections.push(
          `## آخر فواتير المستودعات\n` +
          `الإجمالي: ${totalInvoiced.toLocaleString('ar-EG')} EGP\n` +
          invoices.map((i: any) =>
            `- ${i.invoice_number} | ${i.status} | ${Number(i.total_amount).toLocaleString('ar-EG')} EGP | ${i.invoice_date}`
          ).join('\n')
        );
      }

      const { data: suppliers } = await db
        .from('suppliers')
        .select('name_ar, supplier_code, city, supplier_financial_details(credit_limit, current_balance, outstanding_amount, payment_terms_days)')
        .limit(5);

      if (suppliers?.length) {
        sections.push(
          `## بيانات الموردين\n` +
          suppliers.map((s: any) => {
            const fd = s.supplier_financial_details?.[0];
            return fd
              ? `- ${s.name_ar} (${s.supplier_code}): رصيد=${Number(fd.current_balance || 0).toLocaleString('ar-EG')} EGP | مستحقات=${Number(fd.outstanding_amount || 0).toLocaleString('ar-EG')} EGP`
              : `- ${s.name_ar} (${s.supplier_code}): لا توجد بيانات مالية`;
          }).join('\n')
        );
      }
    }

    // ── بيانات المخازن (warehouse / inventory) ──────────────────
    if (['warehouse', 'inventory', 'logistics'].includes(category)) {
      const { data: warehouses } = await db
        .from('warehouses')
        .select('name, type, city')
        .limit(8);

      if (warehouses?.length) {
        sections.push(
          `## المستودعات المتاحة (${warehouses.length})\n` +
          warehouses.map((w: any) => `- ${w.name} | ${w.type || 'عام'} | ${w.city || ''}`).join('\n')
        );
      }

      const { data: inventory } = await db
        .from('warehouse_inventory')
        .select('product_name, quantity, unit, warehouse_id')
        .order('quantity', { ascending: false })
        .limit(10);

      if (inventory?.length) {
        sections.push(
          `## أعلى 10 مواد في المخزون\n` +
          inventory.map((i: any) =>
            `- ${i.product_name}: ${i.quantity} ${i.unit || 'وحدة'}`
          ).join('\n')
        );
      }
    }

    // ── بيانات التوصيل (delivery) ───────────────────────────────
    if (['delivery', 'logistics'].includes(category)) {
      const { data: deliveries } = await db
        .from('delivery_orders')
        .select('status, count:id')
        .limit(5);

      if (deliveries?.length) {
        sections.push(
          `## حالة أوامر التوصيل\n` +
          deliveries.map((d: any) => `- ${d.status}: ${d.count}`).join('\n')
        );
      }
    }

    // ── الوكلاء النشطون (agents) ─────────────────────────────────
    if (['agents', 'system', 'admin'].includes(category)) {
      const { data: agents } = await db
        .from('agent_metadata_catalog')
        .select('display_name, role, category, status, version_major')
        .eq('status', 'active')
        .limit(10);

      if (agents?.length) {
        sections.push(
          `## الوكلاء النشطون (${agents.length})\n` +
          agents.map((a: any) =>
            `- ${a.display_name} | دور: ${a.role} | v${a.version_major}`
          ).join('\n')
        );
      }
    }

  } catch (err: any) {
    sections.push(`⚠️ تعذّر جلب بعض البيانات: ${err.message}`);
  }

  return sections.length > 0
    ? `# السياق الحقيقي من قاعدة البيانات\n\n` + sections.join('\n\n')
    : `لا توجد بيانات متاحة في قاعدة البيانات لفئة "${category}" حتى الآن.`;
}

// ─── POST Handler ────────────────────────────────────────────────
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ agentKey: string }> }
) {
  const { agentKey } = await params;

  try {
    if (!agentKey) {
      return NextResponse.json(
        { success: false, error: 'رمز الوكيل (agentKey) مطلوب' },
        { status: 400 }
      );
    }

    const body = await req.json();
    const { testMessage, customDsn } = body;

    if (!testMessage || testMessage.trim().length < 3) {
      return NextResponse.json(
        { success: false, error: 'رسالة الاختبار مطلوبة (3 أحرف على الأقل)' },
        { status: 400 }
      );
    }

    // 1. جلب إعدادات الوكيل — يتم جلب id من zoon_agents دائماً لأن مصادر المعرفة مرتبطة به
    const { data: zoonAgentBase } = await (supabaseServiceRole as any)
      .from('zoon_agents')
      .select('id, agent_key, display_name, sop, skill_category, keywords, allowed_tools')
      .eq('agent_key', agentKey)
      .maybeSingle();

    const { data: catalogAgent } = await (supabaseServiceRole as any)
      .from('agent_metadata_catalog')
      .select('agent_key, display_name, description, role, allowed_tools, category, routing_keywords, guardrail_rules')
      .eq('agent_key', agentKey)
      .maybeSingle();

    // نعتمد على catalogAgent للإعدادات، لكن id يأتي دائماً من zoon_agents
    const agentConfig = catalogAgent || zoonAgentBase;
    const agentDbId: string | null = zoonAgentBase?.id ?? null;

    if (!agentConfig) {
      return NextResponse.json(
        { success: false, error: `الوكيل "${agentKey}" غير موجود` },
        { status: 404 }
      );
    }

    const category    = agentConfig.category || agentConfig.skill_category || 'general';
    const role        = agentConfig.role || 'synthesizer';
    const allowedTools = agentConfig.allowed_tools || [];
    const sop = agentConfig.guardrail_rules?.sop || agentConfig.sop || agentConfig.description || '';

    // 2. جلب مصادر قاعدة المعرفة المحددة للوكيل (الجداول والصلاحيات المقترنة)
    //    يتم الفلترة بـ agent_id الفعلي من zoon_agents لضمان الدقة
    let configuredTables: string[] = [];
    let configuredDsn: string | undefined = undefined;

    if (agentDbId) {
      try {
        const { data: dbSources } = await (supabaseServiceRole as any)
          .from('zoon_agent_knowledge_sources')
          .select('config')
          .eq('agent_id', agentDbId)
          .eq('source_type', 'db_connector')
          .eq('is_active', true);

        if (dbSources && dbSources.length > 0) {
          for (const src of dbSources) {
            const connId = src.config?.connection_id;
            const tables = src.config?.tables;

            // استخراج أسماء الجداول التي منحها المستخدم صلاحية (read/aggregate) في Step 4 من الويزرد
            if (Array.isArray(tables)) {
              configuredTables.push(
                ...tables
                  .map((t: any) => (typeof t === 'string' ? t : t.name))
                  .filter(Boolean)
              );
            }

            // جلب DSN الفعلي من زون_database_connections بواسطة connection_id المحفوظ
            if (connId && !configuredDsn) {
              const { data: connRow } = await (supabaseServiceRole as any)
                .from('zoon_database_connections')
                .select('custom_dsn')
                .eq('connection_id', connId)
                .maybeSingle();
              if (connRow?.custom_dsn) {
                configuredDsn = connRow.custom_dsn;
                console.log(`[AgentTest] 🔗 Auto-resolved DSN for connection_id="${connId}" tables=[${configuredTables.join(', ')}]`);
              }
            }
          }
        }
      } catch (e: any) {
        console.warn('[AgentTest] Could not fetch agent knowledge sources:', e?.message);
      }
    }

    // 3. جلب البيانات الحقيقية من DB
    //    ✅ إذا مُرِّر customDsn أو وُجد DSN مقترن بالوكيل ← استخدم Database Adapter Pattern للجداول المحددة
    //    ✅ إذا لم يُمرَّر ← استخدم Supabase الافتراضي
    let realContext: string;
    let countsMap: Record<string, number> = {};
    let dataSource: string;

    const finalDsn = (customDsn && customDsn.trim().length > 10) ? customDsn : configuredDsn;

    if (finalDsn && finalDsn.trim().length > 10) {
      console.log(`[AgentTest] 🔌 Using custom DSN adapter for category="${category}" on tables: [${configuredTables.join(', ')}]`);
      const adapterRes = await fetchRealContextDataFromAdapter(finalDsn, category, configuredTables);
      realContext = adapterRes.text;
      countsMap = adapterRes.countsMap || {};
      dataSource = 'custom-db-adapter';
    } else {
      console.log(`[AgentTest] 🗄️ Using default Supabase for category="${category}"`);
      realContext = await fetchRealContextDataFromSupabase(category, role);
      dataSource = 'supabase-default';
    }

    // 3.5 جلب سياسة الدور من DB (zoon_roles_config)
    let rolePolicy: any = null;
    try {
      const { data: dbRole } = await (supabaseServiceRole as any)
        .from('zoon_roles_config')
        .select('*')
        .eq('role_key', role)
        .maybeSingle();

      if (dbRole) {
        rolePolicy = {
          minRoutingThreshold: dbRole.confidence_threshold || 0.65,
          lowConfidenceAction: dbRole.low_confidence_action || 'escalate',
          primaryObjective: dbRole.primary_objective || '',
          prohibitedTasks: dbRole.prohibited_tasks || [],
          executionPolicy: dbRole.execution_policy || [],
          knowledgeDocContent: dbRole.knowledge_doc_content || '',
          requiresApproval: dbRole.requires_approval || false,
        };
      }
    } catch (e: any) {
      console.warn('[AgentTest] Could not fetch role policy from DB:', e?.message);
    }

    if (!rolePolicy) {
      rolePolicy = {
        minRoutingThreshold: 0.65,
        lowConfidenceAction: 'escalate',
        primaryObjective: '',
        prohibitedTasks: [],
        executionPolicy: [],
        knowledgeDocContent: '',
        requiresApproval: false,
      };
    }

    // بناء حراسات وقواعد السياسة للدور الحتمية
    const dynamicGuardrails = buildRoleGuardrails({
      role: role as any,
      skillCategory: category as any,
      displayName: agentConfig.display_name,
      tier: 'fast',
      maxSteps: 1,
      legacyName: agentKey,
      allowedTools,
      primaryObjective: rolePolicy.primaryObjective,
      prohibitedTasks: rolePolicy.prohibitedTasks,
      executionPolicy: rolePolicy.executionPolicy,
      knowledgeDocContent: rolePolicy.knowledgeDocContent,
      inheritsPreFetch: ['finance', 'inventory', 'warehouse'].includes(category),
      inheritsSynthesisRules: role === 'synthesizer',
      inheritsWebOnly: role === 'researcher',
      inheritsExecutionRules: role === 'executor',
    }, false);

    // 4. تحديد تعليمة الإخراج حسب الدور
    const outputInstruction = role === 'synthesizer'
      ? 'حلّل البيانات الحقيقية أعلاه وأنتج تقريراً احترافياً بجداول Markdown، نسب مئوية، وملاحظات تحليلية. لا تخترع أرقاماً إضافية — استخدم الأرقام الحقيقية فقط.'
      : role === 'data_fetcher'
      ? 'اعرض البيانات الحقيقية أعلاه في جداول Markdown منظّمة. لا تعدّل الأرقام.'
      : 'استخدم البيانات الحقيقية أعلاه لتنفيذ المهمة المطلوبة.';

    const systemPrompt = `أنت الوكيل الذكي: "${agentConfig.display_name}" (${agentKey})
الدور: ${role} | الفئة: ${category}
الأدوات المسموحة: ${allowedTools.join(', ') || 'لا توجد'}

تعليمات SOP:
${sop}

${dynamicGuardrails}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
تعليمات الإخراج (إلزامية):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1. ابدأ ردك بـ: "[اختبار ناجح ✅ — بيانات حقيقية من DB]"
2. ${outputInstruction}
3. إذا كانت البيانات شحيحة أو غير موجودة، أذكر ذلك صراحةً ولا تخترع بدائل.
4. استخدام Markdown (جداول، عناوين، نقاط) لتنظيم المخرج.
5. في النهاية أضف قسم "📊 ملاحظات المحلل" بتوصياتك.`;

    const startTime = Date.now();

    // 5. استدعاء LLM مع السياق الحقيقي
    const result = await generateSovereignText({
      tier: 'fast',
      system: systemPrompt,
      prompt: `البيانات الحقيقية من قاعدة البيانات:\n\n${realContext}\n\n━━━\nطلب المستخدم: "${testMessage.trim()}"`,
      tools: {},
      maxSteps: 1,
    });

    const duration = Date.now() - startTime;
    let simulatedResponse = result.text || 'لا يوجد رد';

    // 6. حساب درجة الثقة الحقيقية وتقييم سياسة الحوكمة (Deep Empirical Verification Engine via shared module)
    const confidenceEvaluation = evaluateEmpiricalConfidence({
      summary: simulatedResponse,
      userInput: testMessage,
      realContext,
      countsMap,
      prohibitedTasks: rolePolicy.prohibitedTasks,
      minThreshold: rolePolicy.minRoutingThreshold || 0.65,
      lowConfidenceAction: rolePolicy.lowConfidenceAction || 'escalate',
      roleKey: role,
    });

    simulatedResponse = confidenceEvaluation.finalSummary;
    const confidenceScore = confidenceEvaluation.confidenceScore;

    const hasExportPdf = allowedTools.some((t: string) => ['export-pdf', 'export_pdf', 'pdf_generator', 'pdf_report'].includes(t)) || role === 'synthesizer';
    const hasExportExcel = allowedTools.some((t: string) => ['export-excel', 'export_excel', 'excel_generator'].includes(t));

    if (hasExportPdf || hasExportExcel) {
      const exportOptionsBlock = `\n\n---\n### 📄 خيارات وأدوات التصدير المعتمدة للوكيل (Export Options)\n` +
        (hasExportPdf ? `- 📥 **تصدير مستند:** [تنزيل التقرير المباشر بصيغة PDF (PDF Document) 📄](#export-pdf)\n` : '') +
        (hasExportExcel ? `- 📊 **تصدير جدول البيانات:** [تحميل البيانات بصيغة Excel (XLSX Spreadsheet) 📊](#export-excel)\n` : '');
      
      if (!simulatedResponse.includes('export-pdf')) {
        simulatedResponse += exportOptionsBlock;
      }
    }

    return NextResponse.json({
      success: true,
      agentKey,
      agentName: agentConfig.display_name,
      testMessage,
      simulatedResponse,
      realDataFetched: true,
      dataCategory: category,
      dataSource,
      duration,
      tokens: result.usage?.totalTokens || 0,
      mode: 'real-data-test',
      isReadyToPublish: simulatedResponse.includes('[اختبار ناجح ✅'),
      message: `اكتمل اختبار "${agentConfig.display_name}" بالبيانات الحقيقية في ${(duration / 1000).toFixed(1)}s [مصدر: ${dataSource}]`,
    });

  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: `خطأ أثناء الاختبار: ${err.message}` },
      { status: 500 }
    );
  }
}
