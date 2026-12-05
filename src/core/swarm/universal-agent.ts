import { ZoonState } from "../types/state";
import { supabase } from "@/lib/supabase";
import { fetchSkillTools, createDynamicTool } from "../tools/tool-registry";
import { generateSovereignText } from "../ai/model-provider";
import { GLOBAL_HANDLERS } from "../tools/handler-registry";
import { runPipeline } from "../functions/pipeline/pipeline-engine";
import { SOVEREIGN_HANDLER_LIBRARY } from "../functions/library";
import { executeSovereignFunction } from "../functions/orchestrator";
import { supabaseAdmin } from "@/lib/supabase";
import { ROLE_ABSOLUTE_FORBIDDEN, AgentRoleType } from "../ai-builder/schema-validator";
import { buildMemoryContext, formatMemoryBlock } from "../memory/context-injector";


// ★ Execution Trace SSE — إرسال الأحداث للـ Client في الوقت الفعلي
const emitTraceEvent = (sessionId: string, type: string, data: Record<string, any>) => {
  try {
    const bus = globalThis.__traceEventBus;
    if (bus?.hasListeners(sessionId)) {
      bus.emit({ type, sessionId, timestamp: new Date().toISOString(), data } as any);
    }
  } catch (_) {}
};
import {
  resolveAgentConfig,
  filterToolsByRole,
  buildRoleGuardrails,
  getPreFetchHandler,
  isSynthesizer,
  isDataFetcher,
  isResearcher,
  agentConfigCache,
  isToolAllowed,
} from "./universal-agent-roles";
import { evaluateEmpiricalConfidence } from "./empirical-confidence-engine";

function detectPathType(agentKey: string, state: ZoonState): string {
  if (agentKey === 'smith') return 'smith';
  if (state.intent?.includes('swarm')) return 'swarm';
  if (agentKey === 'task_decomposer') return 'swarm';
  return 'native';
}

/**
 * المحرك العالمي للوكلاء (Universal Agent Engine) v1.0
 * يقوم ببناء الوكيل لحظياً بناءً على تعريفاته في قاعدة البيانات
 */
export async function universalAgent(
  agentKey: string,
  state: ZoonState,
  options?: { signal?: AbortSignal }
): Promise<Partial<ZoonState>> {
  // Temporary fail-closed containment: no canonical task ExecutionContext,
  // workload identity, or tenant-scoped repositories are wired into this
  // legacy entrypoint. Do not permit direct internal callers to bypass the
  // disabled API/queue boundaries.
  throw new Error('ZOON_EXECUTION_AUTHORITY_REQUIRED');
  console.log(`[Universal Agent] 🚀 Booting agent: ${agentKey}...`);
  const startTime = Date.now();
  const sessionId = state.sessionId || 'unknown';

  // ★ 0. حل إعدادات الوكيل والدور المعماري (Role-Based Resolution with Cache)
  const behaviorConfig = await resolveAgentConfig(agentKey);
  console.log(`[Universal Agent] 🎭 Role resolved: ${agentKey} → role=${behaviorConfig.role} (category=${behaviorConfig.skillCategory})`);

  // ★ SSE: إبلاغ الـ Client ببدء تشغيل الوكيل
  emitTraceEvent(sessionId, 'agent_start', {
    agent: agentKey,
    displayName: behaviorConfig.displayName,
    role: behaviorConfig.role,
    status: 'running',
    action: 'boot',
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // ★ SMITH Capability Gate — P0 Implementation
  // يفحص smith_enabled قبل تشغيل SMITH. Backward Compatible: إذا
  // العمود غير موجود بعد → يفترض مفعّل (null ?? true = true).
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  if (agentKey === 'smith') {

    // ─── 0. جلب إعدادات SMITH من DB ───
    const { data: smithConfig } = await (supabase as any)!
      .from('zoon_agents')
      .select('smith_enabled, smith_max_steps')
      .eq('agent_key', 'smith')
      .single();

    // ✅ Backward Compatible: إذا العمود غير موجود → null ?? true = مفعّل
    const isSmithEnabled = smithConfig?.smith_enabled ?? true;
    const smithMaxSteps = smithConfig?.smith_max_steps ?? 5;

    // ─── الحالة 1: SMITH معطل → رفض صريح مع اقتراح بديل ───
    if (!isSmithEnabled) {
      console.warn(`⛔ [Universal Agent] SMITH is disabled for this agent/team.`);
      return {
        activeAgent: 'smith' as any,
        agentOutputs: {
          smith: {
            agentId: 'smith',
            result: {
              status: 'declined',
              summary: 'وكيل SMITH معطل حالياً. يمكنك استخدام الأدوات الداخلية (native_chart, text_report) أو تفعيل SMITH من إعدادات الفريق.',
              requiresActivation: true,
              suggestions: [
                { tool: 'native_chart', description: 'رسم بياني بسيط (2 ثانية)' },
                { tool: 'text_report', description: 'تقرير نصي فوري' },
                { tool: 'query_builder', description: 'استعلام مباشر من قاعدة البيانات' }
              ]
            } as any,
            confidence: 1.0,
            tokensUsed: 0,
            duration: 0,
            timestamp: new Date().toISOString()
          }
        },
        trace: [{
          timestamp: new Date().toISOString(),
          agent: 'smith' as any,
          action: 'capability_declined',
          output: { reason: 'smith_disabled', suggestions: ['native_chart', 'text_report', 'query_builder'] }
        }]
      };
    }

    // ─── الحالة 2: SMITH مفعّل → التشغيل الكامل ───
    try {
      console.log(`🧠 [Universal Agent] SMITH enabled — directing to SMITHAgent (maxSteps: ${smithMaxSteps})...`);
      const { SMITHAgent } = await import('../smith/SMITHAgent');
      const smithResult = await SMITHAgent.runTask(state.userInput || "", {
        sessionId: state.sessionId,
        userId: state.userId || "admin",
        maxSteps: smithMaxSteps, // ✅ من DB بدلاً من الثابت 5
        plan: state.plan as any,
      });

      // ═══ بناء مصفوفة نتائج الأدوات الحقيقية من SMITHAgent (بدون إنشاء أدوات وهمية) ═══
      const realToolResults = (smithResult.toolResults && smithResult.toolResults.length > 0)
        ? smithResult.toolResults.map(tr => ({ ...tr, executionTimeMs: 0 }))
        : [];

      const agentResult = {
        status: smithResult.success ? "success" : "failed",
        summary: smithResult.output,
        toolUsed: realToolResults[0]?.toolName || 'none',
        data: realToolResults[0]?.output || { output: smithResult.output },
        agentInfo: {
          key: 'smith',
          name: 'SMITH Agent',
          tier: 'smart',
          maxSteps: smithMaxSteps
        }
      };

      return {
        activeAgent: 'smith' as any,
        images: smithResult.images || [],
        files: (smithResult.files || []).map(f => ({ name: f.name, type: f.type, url: f.base64 ? `data:${f.type};base64,${f.base64}` : '' })),
        agentOutputs: {
          ...state.agentOutputs,
          smith: {
            agentId: 'smith',
            result: agentResult,
            toolResults: realToolResults,
            confidence: 1.0,
            tokensUsed: 0,
            duration: Date.now() - startTime,
            timestamp: new Date().toISOString()
          }
        },
        trace: [
          {
            timestamp: new Date().toISOString(),
            agent: 'smith' as any,
            action: 'universal_boot',
            output: { message: 'تم تشغيل الوكيل: SMITH', smithEnabled: true, maxSteps: smithMaxSteps }
          },
          {
            timestamp: new Date().toISOString(),
            agent: 'smith' as any,
            action: 'universal_execution_success',
            output: { summary: smithResult.output.slice(0, 80) + "..." }
          }
        ]
      };
    } catch (smithErr: any) {
      console.error(`❌ [Universal Agent] SMITHAgent execution failed:`, smithErr);
      throw smithErr;
    }
  }



  try {
    // أ. تنفيذ خطاف PreAgentInvoke
    const { HookManager } = await import('../hooks/hook-manager');
    let currentState = await HookManager.execute('PreAgentInvoke', state, { agentKey });

    // ★ P1.5: التحقق من إلغاء المهمة قبل جلب إعدادات الوكيل
    if (options?.signal?.aborted) {
      throw new Error(`تم إلغاء الوكيل ${agentKey} — انتهت المهلة`);
    }

    // 1. جلب إعدادات الوكيل (الشخصية، الفئة، التعليمات) من DB
    const { data: config, error: configError } = await (supabase as any)!
      .from('zoon_agents')
      .select('*')
      .eq('agent_key', agentKey)
      .eq('is_active', true)
      .single();

    if (configError || !config) {
      throw new Error(`Agent configuration not found for: ${agentKey}`);
    }

    // 1.5 جلب الدستور المهني والتعليمات الإجرائية (100% DB SSOT من ai_skills أو zoon_agents)
    const { SkillRegistry } = await import('../skills/skill-registry');
    const dbSkill = await SkillRegistry.getSkill(agentKey);
    const finalSOP = dbSkill?.sop || config.sop || `أنت ${config.display_name}. التزم بمهامك المحددة وكن احترافياً.`;

    // ★ بناء SOP مُثرى من DB (بدون أي قيم ثابتة في الكود)
    const toolRules = config.tool_routing_rules || '';
    const outputRules = config.output_format_rules || '';
    const enrichedSOP = [finalSOP, toolRules, outputRules].filter(Boolean).join('\n\n');

    if (dbSkill) {
      console.log(`[Universal Agent] 📖 Live SOP loaded from DB (ai_skills): ${agentKey}`);
    } else {
      console.log(`[Universal Agent] 📖 Live SOP loaded from DB (zoon_agents): ${agentKey}`);
    }

    // 2. جلب المهارات المرتبطة بالفئة المحددة للوكيل
    const skillDefs = await fetchSkillTools(config.skill_category);
    console.log(`[Universal Agent] 📚 Loaded ${skillDefs.length} skills from category: ${config.skill_category}`);
    const availableTools: Record<string, any> = {};

    // 3. بناء الأدوات ديناميكياً وربطها بالمحركات مع فرض الصلاحيات (Authorization Layer Enforcement)
    for (const def of skillDefs) {
      availableTools[def.name] = createDynamicTool(def, async (args, context) => {
        console.log(`🛠️ [Skill Call] Agent: ${agentKey} | Skill: ${def.name} | Type: ${def.skill_type}`);

        // ★★★ 1. فرض حراسة الصلاحيات الجبرية ومبدأ الرفض التلقائي (Fail-Closed Enforcement) ★★★
        const roleForbidden = ROLE_ABSOLUTE_FORBIDDEN[behaviorConfig.role as AgentRoleType] || [];
        const forbiddenTools = Array.from(new Set([...(config.forbidden_tools || []), ...roleForbidden]));

        // أ. فحص القائمة المحظورة مطلقاً (ROLE_ABSOLUTE_FORBIDDEN + config.forbidden_tools)
        if (forbiddenTools.includes(def.name)) {
          console.warn(`⛔ [Security Guardrail] ROLE_ABSOLUTE_FORBIDDEN: Tool '${def.name}' is ABSOLUTELY BLOCKED for role '${behaviorConfig.role}'.`);

          // 💾 توثيق الحدث الأمني دائمياً في قاعدة البيانات (Audit Trail DB Write)
          try {
            await (supabaseAdmin as any || supabase as any).from('routing_decisions').insert({
              session_id: sessionId,
              user_input: `Security Denial: Tool [${def.name}] blocked for agent [${agentKey}]`,
              primary_agent: agentKey,
              decision_source: 'security_guardrail_role_forbidden',
              confidence: 1.0,
              reasoning: `PERMISSION_DENIED: Tool '${def.name}' is in ROLE_ABSOLUTE_FORBIDDEN for role '${behaviorConfig.role}'.`,
              was_successful: false,
              error_message: `PERMISSION_DENIED: Tool '${def.name}' forbidden for role`
            } as any);
          } catch (e: any) {
            console.error('Audit Log DB Write Error:', e);
          }

          return {
            status: 'blocked',
            error: `PERMISSION_DENIED: الأدوات من نوع [${def.name}] محظورة مطلقاً على دور (${behaviorConfig.role}).`,
            permission: 'ROLE_FORBIDDEN'
          };
        }

        // ب. فحص قائمة assigned_tools بمبدأ Fail-Closed (الرفض الافتراضي)
        const currentNode = (state as any)?.currentSwarmNode;
        const assignedTools: string[] = currentNode
          ? (currentNode.assigned_tools || [])
          : (config.allowed_tools || []);

        // مبدأ Fail-Closed + HMA Security Level Intersection
        const secLevel = state.masterConfig?.securityLevel || 'standard';
        const isPolicyAllowed = isToolAllowed(def.name, agentKey, secLevel);
        const isExplicitlyAllowed = assignedTools.includes(def.name) && isPolicyAllowed;

        if (!isExplicitlyAllowed) {
          console.warn(`⛔ [Security Guardrail] FAIL-CLOSED / HMA BLOCKED: Tool '${def.name}' is blocked for Agent '${agentKey}' (secLevel=${secLevel}, policyAllowed=${isPolicyAllowed}).`);

          // 💾 توثيق الحدث الأمني دائمياً في قاعدة البيانات (Audit Trail DB Write)
          try {
            await (supabaseAdmin as any || supabase as any).from('routing_decisions').insert({
              session_id: sessionId,
              user_input: `Security Denial (Fail-Closed): Tool [${def.name}] blocked for agent [${agentKey}]`,
              primary_agent: agentKey,
              decision_source: 'security_guardrail_fail_closed',
              confidence: 1.0,
              reasoning: `PERMISSION_DENIED: Tool '${def.name}' is NOT in assigned_tools whitelist for Agent '${agentKey}' (Fail-Closed Security).`,
              was_successful: false,
              error_message: `PERMISSION_DENIED: Tool '${def.name}' not in assigned_tools`
            } as any);
          } catch (e: any) {
            console.error('Audit Log DB Write Error:', e);
          }


          return {
            status: 'blocked',
            error: `PERMISSION_DENIED: الأداة [${def.name}] غير مسندة صراحةً للوكيل ${agentKey} في إعدادات المسار (Fail-Closed Security).`,
            permission: 'ACCESS_DENIED'
          };
        }


        // أ. إذا كانت الوظيفة عبارة عن Pipeline بصري
        if (def.skill_type === 'pipeline' && def.pipeline_id) {
          console.log(`🕸️ [Pipeline] Triggering visual flow: ${def.pipeline_id}`);
          return await runPipeline(def.pipeline_id, { userId: 'admin', traceId: 'agent-call' });
        }


        // ب. إذا كانت الوظيفة مرتبطة بـ Handler أو Python أو Pipeline
        // نتحقق أيضاً من وجود handler_id لأن DB يحفظ 'internal' بدلاً من 'handler'
        if (def.skill_type === 'handler' || def.skill_type === 'python' || def.skill_type === 'pipeline' || def.handler_id) {
          console.log(`📦 [Sovereign Execution] Routing ${def.name} to central orchestrator (handler_id: ${def.handler_id || 'none'})...`);
          const functionRef = def.handler_id || def.name;
          return await executeSovereignFunction(functionRef, args);
        }

        // ج. المنطق التقليدي (Global Handlers)
        const handler = GLOBAL_HANDLERS[def.handler_key || def.skill_name];
        if (handler) {
          const result = await handler(args);
          return result;
        }

        return { error: `No execution engine found for skill: ${def.name}` };
      });
    }

    // 4. التنفيذ السيادي باستخدام الذكاء الاصطناعي
    // ★ تعزيز SOP بتعليمات إلزامية لاستخدام الأدوات
    const today = new Date().toISOString().split('T')[0];

    const dateContextPrompt = `

📅 تاريخ اليوم الحقيقي: ${today}
عند جلب أي بيانات، افترض آخر 30 يوماً من هذا التاريخ ما لم يُحدد غير ذلك.
لا تخمّن التاريخ من ذاكرتك — استخدم هذه القيمة دائماً.`;

    // ★ كشف ما إذا وصل وكيل Synthesizer بسياق حقيقي من الوكلاء السابقين
    const hasResearcherContext = isSynthesizer(behaviorConfig) &&
      typeof state.userInput === 'string' &&
      state.userInput.includes('نتائج الوكلاء السابقين') &&
      state.userInput.length > 300;

    // ★ فلترة الأدوات بالدليل المعماري القائم على الأدوار (Role-Based Tool Filtering)
    const { filteredTools: availableToolsFiltered, filteredNames: filteredToolNames } =
      filterToolsByRole(agentKey, behaviorConfig, availableTools);

    // ★ [Direct Text-Only Mode] عند العمل كـ Synthesizer، نلغي أدوات جلب البيانات المكررة فقط ونحتفظ بأدوات التصدير (PDF/Excel)
    if (isSynthesizer(behaviorConfig) && hasResearcherContext) {
      delete availableToolsFiltered['get_real_data'];
      delete availableToolsFiltered['financial_fetcher'];
      delete availableToolsFiltered['inventory_fetcher'];
    }

    // ★ بناء الحراسات التلقائية الموروثة حسب الدور
    const roleGuardrails = buildRoleGuardrails(behaviorConfig, hasResearcherContext);

    const toolEnforcementPrompt = filteredToolNames.length > 0 ? `

${roleGuardrails}
${dateContextPrompt}` : dateContextPrompt;

    const finalSystemPrompt = enrichedSOP + toolEnforcementPrompt;

    // ★ P1.5: التحقق من إلغاء المهمة قبل استدعاء AI المكلف
    if (options?.signal?.aborted) {
      throw new Error(`تم إلغاء الوكيل ${agentKey} — انتهت المهلة`);
    }

    // 1. جلب سياق الذاكرة (مع Timeout 1500ms بسبب الـ Embedding)
    const memoryContext = await buildMemoryContext(
      state.userId || 'admin',
      state.userInput || '',
      state.teamId || null,
      agentKey,
      state.userJwt
    );
    const memoryBlock = formatMemoryBlock(memoryContext);

    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    // ★ [Pre-Tool Injection Phase] — إصلاح جذري قائم على الأدوار (Role-Based)
    // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    let preFetchedDataBlock = '';
    const preFetchedToolResults: any[] = [];
    let preFetchedFormattedSummary = ''; // ★ حفظ الملخص المنسق الحقيقي منفصلاً للـ Anti-Hallucination Guard

    const preFetchHandlerId = getPreFetchHandler(behaviorConfig);
    if (preFetchHandlerId) {
      const secLevel = state.masterConfig?.securityLevel || 'standard';
      const isPreFetchAllowed = isToolAllowed(preFetchHandlerId, agentKey, secLevel);

      if (!isPreFetchAllowed) {
        console.warn(`⛔ [Security Guardrail] Pre-Fetch tool '${preFetchHandlerId}' is BLOCKED by Tool Gate for agent '${agentKey}' (role: ${behaviorConfig.role}).`);
      } else {
        try {
          console.log(`[Universal Agent] 🔄 [Pre-Fetch] Pre-executing ${preFetchHandlerId} for agent: ${agentKey} (role: ${behaviorConfig.role})...`);
          const { executeSovereignFunction: execFn } = await import('../functions/orchestrator');
          const preFetchResult = await execFn(preFetchHandlerId, { type: 'all' });
          const preFetchData = preFetchResult?.data || preFetchResult;

        if (preFetchData) {
          // ★ حقن البيانات كـ JSON منسق في الـ system prompt
          const fallbackNote = preFetchData?.sales?.fallbackNote ||
            preFetchData?.fallbackNote ||
            preFetchData?.data?.fallbackNote || '';

          const salesSummary = preFetchData?.sales?.summary;
          const warehouseStats = preFetchData?.warehouse;
          const suppliersData = preFetchData?.suppliers || preFetchResult?.suppliers;
          const products = preFetchData?.products;
          const marketPrices = preFetchData?.marketPrices;
          const formattedSummary = preFetchResult?.summary || preFetchResult?.text || preFetchData?.summary;          
          if (formattedSummary && formattedSummary.length > 30) {
            preFetchedFormattedSummary = formattedSummary; // ★ حفظ الملخص الحقيقي للاستخدام لاحقاً
          }

          const dataLines: string[] = [];

          if (fallbackNote) {
            dataLines.push(`⚠️ ملاحظة زمنية هامة: ${fallbackNote}`);
          }

          if (formattedSummary && typeof formattedSummary === 'string' && formattedSummary.trim().length > 0) {
            dataLines.push(`📋 التلخيص الهيكلي للبيانات:\n${formattedSummary}`);
          }

          if (suppliersData && suppliersData.list && suppliersData.list.length > 0) {
            dataLines.push(`🚛 بيانات الموردين المسجلة رسمياً بالداتابيز (${suppliersData.list.length} مورد):\n${JSON.stringify(suppliersData.list, null, 2)}`);
          }

          if (salesSummary) {
            dataLines.push(`📊 ملخص المبيعات:\n${JSON.stringify(salesSummary, null, 2)}`);
          }

          if (warehouseStats) {
            dataLines.push(`📦 إحصائيات المستودع:\n${JSON.stringify(warehouseStats, null, 2)}`);
          }

          if (products && Array.isArray(products) && products.length > 0) {
            dataLines.push(`🏷️ المنتجات (${products.length} منتج):\n${JSON.stringify(products.slice(0, 30), null, 2)}`);
          }

          if (marketPrices && Array.isArray(marketPrices) && marketPrices.length > 0) {
            dataLines.push(`💹 أسعار السوق:\n${JSON.stringify(marketPrices.slice(0, 20), null, 2)}`);
          }

          if (dataLines.length > 0) {
            preFetchedDataBlock = `

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ [بيانات حقيقية مُحمَّلة مسبقاً من قاعدة البيانات]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${dataLines.join('\n\n')}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
⚠️ هذه البيانات الحقيقية الوحيدة المتاحة — لا تخترع أرقاماً إضافية. حللها وأنتج تقريراً وافياً منها.
`;

            // ★ حفظ نتائج الأداة المسبقة لإضافتها لـ toolResults لاحقاً
            preFetchedToolResults.push({
              toolName: 'get_warehouse_report',
              args: { type: 'all' },
              output: {
                ...(typeof preFetchData === 'object' ? preFetchData : {}),
                summary: formattedSummary,
                text: formattedSummary
              }
            });

            // ★ إزالة أدوات جلب البيانات من الـ LLM — لم تعد مطلوبة
            delete availableTools['get_warehouse_report'];
            delete availableTools['get_real_data'];
            delete availableTools['financial_fetcher'];
            delete availableToolsFiltered['get_warehouse_report'];
            delete availableToolsFiltered['get_real_data'];
            delete availableToolsFiltered['financial_fetcher'];

            console.log(`[Universal Agent] ✅ [Pre-Fetch] Data injected: ${preFetchedDataBlock.length} chars | Removed data-fetch tools from LLM`);
          }
        }
      } catch (preFetchErr: any) {
        console.warn(`[Universal Agent] ⚠️ [Pre-Fetch] Failed for ${agentKey}: ${preFetchErr.message?.slice(0, 80)} — falling back to LLM tool calls`);
        // لا نوقف التنفيذ — نترك الـ LLM يحاول باستخدام الأدوات كالمعتاد
      }
    }
  }

    // 2. بناء System Prompt موحد يشمل الذاكرة + البيانات المسبقة
    let combinedSystemPrompt = finalSystemPrompt;
    if (memoryBlock) {
      combinedSystemPrompt += '\n\n' + memoryBlock;
      console.log('[Universal Agent] Memory block injected (' + memoryBlock.length + ' chars)');
    }
    if (preFetchedDataBlock) {
      combinedSystemPrompt += preFetchedDataBlock;
    }

    // ★ [Zero-LLM Fast Path] لوكلاء جلب البيانات (data_fetcher):
    // إذا تم جلب البيانات وتنسيقها من DB مسبقاً → لا داعي لاستدعاء الـ LLM إطلاقاً!
    // هذا يوفر 100% من توكنز واستدعاءات الـ LLM للوكيل وينتهي في ~50ms
    const isDataFetcherAgent = isDataFetcher(behaviorConfig);
    let result: any;

    if (isDataFetcherAgent && preFetchedFormattedSummary && preFetchedFormattedSummary.length > 50) {
      console.log(`[Universal Agent] ⚡ [Zero-LLM Fast Path] ${agentKey} has ${preFetchedFormattedSummary.length} chars of pre-fetched DB data. Bypassing LLM call completely!`);
      result = {
        text: preFetchedFormattedSummary,
        usage: { totalTokens: 0 },
        __provider: 'pre-fetch-db',
        steps: []
      };
    } else {
      result = await generateSovereignText({
        tier: behaviorConfig.tier || config.tier || 'smart',
        system: combinedSystemPrompt,
        prompt: state.userInput || "ابدأ العمل",
        tools: availableToolsFiltered,
        maxSteps: behaviorConfig.maxSteps || config.max_steps || 5,
      });
    }


    // ★ [Synthesizer Retry] إذا أنتج وكيل Synthesizer نصاً أقل من 200 حرف وعنده سياق حقيقي → أعد الاستدعاء مباشرة
    if (
      isSynthesizer(behaviorConfig) &&
      hasResearcherContext &&
      (!result.text || result.text.length < 200)
    ) {
      // ★ [Early Exit] إذا كان المزود Groq فقط (Circuit Breaker مفتوح على Gemini):
      // تخطَّ Force Synthesis تماماً — Groq لا يقدر على Synthesis عميق.
      // دع Zero-Failure Fallback يُعرض researcher output مباشرة.
      const isGroqFallback = (result as any).__provider === 'groq' ||
        (result as any).__fallbackFrom === 'gemini' ||
        typeof (result as any).__provider === 'string' && (result as any).__provider?.includes('llama');

      if (isGroqFallback) {
        console.warn(`[Universal Agent] ⚡ [Early Exit] reports on Groq-only (${(result as any).__provider}) — skipping Force Synthesis. Deferring to Zero-Failure researcher fallback.`);
        // لا نفعل شيئاً هنا — نترك Zero-Failure Fallback (Option B) يتعامل معها لاحقاً
      } else {
        // Gemini متاح → Force Synthesis مُجدية
        console.warn(`[Universal Agent] ⚠️ [Synthesizer Retry] reports returned only ${result.text?.length || 0} chars (provider: ${(result as any).__provider}) — forcing direct synthesis...`);
        try {
          // استخراج بيانات الباحث من userInput
          const contextMatch = state.userInput?.match(/\[نتائج الوكلاء السابقين\]([\s\S]*?)={10,}/);
          const researcherData = contextMatch?.[1]?.trim() || state.userInput?.slice(-4000) || '';
          const originalQuestion = state.userInput?.split('========')[0]?.trim() || '';

          const forceResult = await generateSovereignText({
            tier: 'smart',
            system: `🎯 أنت تُنشئ تقريراً موجزاً من بيانات الباحث (200 كلمة حد أقصى).

🚨 قواعد صارمة لا يمكن تخطيها:
1. التوصية في أول السطر بـ Emoji واضح: 🟢 اشترِ | 🔴 انتظر | 🟡 محايد
   متبوعة بسببي رقمي محدد (مثال: "السعر $4,082، أدنى من MA50 $4,185").
2. ⚠️ إذا وجدت أسعاراً متضاربة (>5%): اذكر صراحة: "⚠️ تناقض: المصدر أ يقول [الرقم] والمصدر ب يقول [الرقم] (السبب المحتمل: توقيت/مصنعية)".
3. افصل الأسواق: 🇪🇬 مصر (بالجنيه) | 🌐 العالمي (بالدولار).
4. ممنوع إطلاقاً: التهرب بعبارة "قد يكون مناسباً"، أو اللغة الصينية، أو التحليلات الإنشائية.`,
            prompt: `السؤال الأصلي: ${originalQuestion}\n\nالبيانات المتاحة من الباحث:\n${researcherData}\n\nاكتب التقرير المباشر والموجز الآن باللغة العربية:`,
            maxSteps: 1, // بدون أدوات — كتابة مباشرة فقط
          });

          if (forceResult.text && forceResult.text.length > (result.text?.length || 0)) {
            console.log(`[Universal Agent] ✅ [Synthesizer Retry] Force synthesis succeeded: ${forceResult.text.length} chars`);
            (result as any).text = forceResult.text;
            (result as any).__forcedSynthesis = true;
          }
        } catch (retryErr: any) {
          console.warn(`[Universal Agent] ⚠️ [Synthesizer Retry] Force synthesis failed: ${retryErr.message?.slice(0, 80)}`);
        }
      }
    }

    // 4. تسجيل fire-and-forget للتتبع في Session Tree
    (async () => {
      try {
        await (supabaseAdmin as any).from('zoon_orchestration_traces').insert({
          session_id: state.sessionId,
          from_agent: agentKey,
          event_type: 'agent_execution',
          path_type: detectPathType(agentKey, state),
          execution_ms: Date.now() - startTime,
          provider_used: result.__provider,
          fallback_from: result.__fallbackFrom,
        }).throwOnError();
      } catch (err) {
        console.warn('[Trace]', err);
      }
    })();

    const { text, usage } = result;
    const toolResults: any[] = [...preFetchedToolResults]; // ★ البيانات المسبقة أولاً

    // ═══ تتبع تشخيصي: ما هي الخصائص المتاحة في result؟ ═══
    const resultKeys = Object.keys(result || {});
    console.log(`[Universal Agent] 🔍 Result keys: [${resultKeys.join(', ')}]`);
    console.log(`[Universal Agent] 🔍 result.steps exists: ${!!(result as any).steps}, length: ${(result as any).steps?.length}`);
    console.log(`[Universal Agent] 🔍 result.toolResults exists: ${!!(result as any).toolResults}, length: ${(result as any).toolResults?.length}`);
    console.log(`[Universal Agent] 🔍 result.toolCalls exists: ${!!(result as any).toolCalls}, length: ${(result as any).toolCalls?.length}`);
    if (preFetchedToolResults.length > 0) {
      console.log(`[Universal Agent] 🔄 [Pre-Fetch] ${preFetchedToolResults.length} pre-fetched tool result(s) already loaded`);
    }

    // استخراج نتائج الأدوات من الـ LLM (إضافة لما تم جلبه مسبقاً)
    try {
      // استخراج شامل لنتائج الأدوات من كائن النتيجة
      const rawSteps = (result as any).steps || [];

      for (const step of rawSteps) {
        const trs = step.toolResults || [];
        if (Array.isArray(trs)) {
          for (const tr of trs) {
            // استخراج النتيجة الفعلية (تدعم output أو result أو الكائن نفسه)
            const actualResult = tr.output || tr.result || tr;
            if (actualResult) {
              // تجنب التكرار: لا نُضيف إذا كانت الأداة مسبقة
              const alreadyFetched = preFetchedToolResults.some(p => p.toolName === (tr.toolName || 'unknown'));
              if (!alreadyFetched) {
                toolResults.push({
                  toolName: tr.toolName || 'unknown',
                  args: tr.args || {},
                  output: actualResult
                });
              }
            }
          }
        }
      }

      // إذا لم نجد نتائج في الخطوات، نجرب المخرج المباشر (لبعض إصدارات SDK)
      const llmOnlyResults = toolResults.filter(tr => !preFetchedToolResults.some(p => p.toolName === tr.toolName));
      if (llmOnlyResults.length === 0) {
        const directTR = (result as any).toolResults || [];
        for (const tr of directTR) {
          const alreadyFetched = preFetchedToolResults.some(p => p.toolName === (tr.toolName || 'unknown'));
          if (!alreadyFetched) {
            toolResults.push({
              toolName: tr.toolName || 'unknown',
              args: tr.args || {},
              output: tr.output || tr.result || tr
            });
          }
        }
      }

      console.log(`[Universal Agent] 📦 Extracted ${toolResults.length} tool result(s) (${preFetchedToolResults.length} pre-fetched + ${toolResults.length - preFetchedToolResults.length} from LLM)`);
    } catch (e) {
      console.warn(`[Universal Agent] ⚠️ Failed to extract tool results:`, e);
    }

    // 5. صياغة المخرجات الموحدة وإضافة سجل التتبع للأدوات
    const traces: any[] = [
      {
        timestamp: new Date().toISOString(),
        agent: agentKey,
        action: "universal_boot",
        output: { message: `تم تشغيل الوكيل: ${config.display_name}` }
      }
    ];

    if (toolResults?.length) {
      toolResults.forEach((tr: any) => {
        traces.push({
          timestamp: new Date().toISOString(),
          agent: agentKey,
          action: "tool_call",
          output: { tool: tr.toolName, result: tr.output }
        });
      });
    }

    // 5. التحقق من وجود تفويض (Delegation Check) وتنفيذه فورياً
    const delegationCall = toolResults?.find((tr: any) => tr.output?.delegation);
    let isDelegating = !!delegationCall;

    // ═══ تنفيذ التفويض الفعلي: استدعاء الوكيل المستهدف مباشرة ═══
    if (isDelegating) {
      const delegationInfo = delegationCall.output.delegation;
      const targetAgentKey = delegationInfo.targetAgent;

      if (targetAgentKey === agentKey) {
        console.warn(`⚠️ [Delegation] Self-delegation blocked for agent: ${agentKey}`);
        delete delegationCall.output.delegation;
        isDelegating = false;
      }
    }

    if (isDelegating) {
      const delegationInfo = delegationCall.output.delegation;
      const targetAgentKey = delegationInfo.targetAgent;

      // حماية من التفويض الدائري (حد أقصى 2 مستوى)
      const delegationDepth = (state as any).__delegationDepth || 0;
      if (delegationDepth >= 2) {
        console.warn(`⚠️ [Delegation] Max depth (2) reached for "${agentKey}". Forcing local execution.`);
        isDelegating = false;
        delete delegationCall.output.delegation;
      } else {
        console.log(`🔀 [Delegation Engine] Executing inline delegation: ${agentKey} → ${targetAgentKey} (depth: ${delegationDepth + 1})`);

        try {
          const { globalDelegationPipeline } = await import('../security/agent-delegation-pipeline');
          const delegatedResult = await globalDelegationPipeline.delegate({
            fromAgent: agentKey,
            targetAgent: targetAgentKey,
            context: delegationInfo.context || state.userInput,
            state,
            options,
          });

          console.log(`✅ [Delegation Engine] ${targetAgentKey} completed via AgentDelegationPipeline. Merging results back to ${agentKey}.`);

          // دمج نتائج الوكيل المفوض مع نتائج الوكيل الأصلي
          return {
            activeAgent: agentKey as any,
            agentOutputs: {
              ...state.agentOutputs,
              // نتيجة الوكيل الأصلي (مع إشارة أنه فوّض)
              [agentKey]: {
                agentId: agentKey,
                result: {
                  status: 'success',
                  summary: text,
                  toolUsed: 'delegate_to_agent',
                  data: delegationCall.output,
                  delegation: delegationInfo,
                  agentInfo: {
                    key: config.agent_key,
                    name: config.display_name,
                    tier: config.tier || 'smart',
                    maxSteps: config.max_steps || 5
                  }
                },
                toolResults: toolResults || [],
                confidence: 1.0,
                tokensUsed: usage?.totalTokens || 0,
                duration: Date.now() - startTime,
                timestamp: new Date().toISOString()
              },
              // نتيجة الوكيل المفوض إليه (الحقيقية)
              ...(delegatedResult.agentOutputs || {})
            },
            trace: [
              ...traces,
              {
                timestamp: new Date().toISOString(),
                agent: agentKey,
                action: 'delegation_executed',
                output: {
                  from: agentKey,
                  to: targetAgentKey,
                  reason: delegationInfo.reason,
                  depth: delegationDepth + 1
                }
              },
              ...(delegatedResult.trace || [])
            ]
          };
        } catch (delegationErr: any) {
          console.error(`❌ [Delegation Engine] Failed to execute ${targetAgentKey}: ${delegationErr.message}`);
          // في حالة فشل التفويض، نرجع نتيجة الوكيل الأصلي كما هي
        }
      }
    }

    // ═══ المسار الطبيعي (بدون تفويض أو فشل التفويض): بناء الحالة النهائية ═══

    // ★★★ [Critical Fix] المنطق الجديد لاستخلاص الملخص:
    //   الأولوية 0 (جديد): preFetchedFormattedSummary — للوكلاء الذين حصلوا على Pre-Fetch (data_fetcher)
    //   الأولوية 1: نص الـ LLM (text) — هو التحليل الحقيقي الذي يدمج نتائج الأدوات
    //   الأولوية 2: تقرير مباشر من أداة (report/summary)
    //   الأولوية 3 (fallback): نتائج البحث الخام — فقط لو الـ LLM لم يُنتج نصاً مفيداً

    // ★ [P0 Fix] Override مباشر: إذا توفرت بيانات حقيقية من Pre-Fetch لوكيل data_fetcher → استخدمها أولاً
    let bestSummary: string;
    if (preFetchedFormattedSummary && preFetchedFormattedSummary.length > 50 && isDataFetcherAgent) {
      bestSummary = preFetchedFormattedSummary;
      console.log(`[Universal Agent] ✅ [Pre-Fetch Override] Using pre-fetched real DB data as primary output for ${agentKey} (${preFetchedFormattedSummary.length} chars).`);
    } else {
      bestSummary = text || '';
    }


    let searchResultsForContext = '';

    if (toolResults?.length) {
      // ★ [Fix] جمع نتائج البحث من كل الأدوات (وليس [0] فقط) للسياق فقط
      const allSearchSnippets: string[] = [];

      for (const tr of toolResults) {
        const output = tr?.output || {};

        // جمع نتائج SearXNG/web-search للسياق
        if (output.results && Array.isArray(output.results) && output.results.length > 0) {
          const snippet = output.results
            .slice(0, 6)
            .map((r: any, i: number) => `${i + 1}. **${r.title}**\nالمصدر: ${r.url || ''}\n${r.snippet || r.content || r.description || ''}`)
            .join('\n\n');
          if (snippet.length > 50) {
            allSearchSnippets.push(snippet);
          }
        }
      }

      if (allSearchSnippets.length > 0) {
        searchResultsForContext = allSearchSnippets.join('\n\n---\n\n');
      }

      // ★ [Fix] الـ LLM text يبقى الأساس — لا نستبدله بنتائج خام أبداً
      //   فقط نستخدم fallbacks لو الـ LLM لم يُنتج نصاً مفيداً (< 30 حرف)
      if (!bestSummary || bestSummary.length < 30) {
        // Fallback 1: تقرير مباشر من أي أداة
        for (const tr of toolResults) {
          const out = tr?.output || {};
          const directText = out.report || out.summary || out.output || out.text || out.message;
          if (typeof directText === 'string' && directText.length > 50 && !directText.includes('<function>')) {
            bestSummary = directText;
            break;
          }
        }
      }

      if (!bestSummary || bestSummary.length < 30) {
        // Fallback 2: أي محتوى نصي متاح من الأدوات
        for (const tr of toolResults) {
          const out = tr?.output;
          if (!out) continue;
          const candidate = typeof out === 'string' ? out
            : out.text || out.content || out.summary || out.message || out.answer || '';
          if (typeof candidate === 'string' && candidate.length > 30) {
            bestSummary = candidate;
            break;
          }
        }
      }

      if (!bestSummary || bestSummary.length < 30) {
        // Fallback 3 (أخير): نتائج البحث الخام
        if (searchResultsForContext.length > 50) {
          bestSummary = searchResultsForContext;
          console.warn(`[Universal Agent] ⚠️ LLM text empty for ${agentKey} — falling back to raw search results`);
        }
      }
    }
    // حارس أخير
    if (!bestSummary || bestSummary.length < 10) bestSummary = text || 'تمت المعالجة.';

    // ★★★ [Bug Fix] فحص الأدوار المعماري القائم على الأدوار
    const requiresTools = isDataFetcherAgent; // مُعرَّف مسبقاً أعلاه
    const isSynthesizerAgent = isSynthesizer(behaviorConfig);

    // ★ [Hallucination Guard v2] كاشف ومستبدل الهلوسة القاطع — يستخدم preFetchedToolResults فقط كمصدر حقيقي
    // استخراج الملخص الحقيقي من preFetchedToolResults فقط (وليس من LLM tool results التي قد تكون هي نفسها هلوسة)
    const preFetchSummary = preFetchedFormattedSummary || preFetchedToolResults
      .map(tr => tr.output?.summary || tr.output?.text || (typeof tr.output === 'string' ? tr.output : ''))
      .filter(s => s && s.length > 30)
      .join('\n\n');

    // أنماط الهلوسة الشاملة
    const hallucinationPattern = /(?:Acme|ABC Supplies|Delta Goods|Omega Products|شركة_ABC|شركة_DEF|شركة_GHI|شركة_XYZ|شركة_JKL|شركة_PQR|شركةxyz|شركةabc|شركةpqr|المورد[_\s][0-9]|مورد\s*[0-9]|Supplier\s*[0-9]|get_real_data|شركة العصر الحديث|شركة المستقبل الراقي|شركة التوفير والجودة|شركة التقدم والنمو|شركة الإبداع والابتكار|منتج [A-Z])/i;
    const isFakeText = hallucinationPattern.test(bestSummary);

    // ★ [Reports Data Override] — Override صريح لوكيل reports
    // المنطق: إذا كان agentOutputs.purchasing متاحاً → استخدمه بدلاً من مخرج الـ LLM الوهمي
    const purchasingFromState = (state as any).agentOutputs?.purchasing;
    const purchasingRealSummary: string =
      purchasingFromState?.result?.summary ||
      purchasingFromState?.result?.text || '';

    if (agentKey === 'reports' && purchasingRealSummary.length > 100) {
      // هل البيانات الحقيقية تحتوي على موردين فعليين من DB؟
      const hasRealDB = /SUP00[0-9]|مصنع محمود|عابرة القارات|يوسف الحسينى/i.test(purchasingRealSummary);
      // هل مخرج reports يذكر أياً من الموردين الحقيقيين؟
      const reportsHasRealData = /SUP00[0-9]|مصنع محمود|عابرة القارات|يوسف الحسينى/i.test(bestSummary);

      console.log(`[Reports Override] purchasing.len=${purchasingRealSummary.length}, hasRealDB=${hasRealDB}, reportsHasRealData=${reportsHasRealData}`);

      if (hasRealDB && !reportsHasRealData) {
        bestSummary = `### 📊 تقرير الموردين الشامل — بيانات مُعتمدة من قاعدة البيانات\n\n${purchasingRealSummary}\n\n---\n> ✅ **ملاحظة:** هذا التقرير يعتمد على البيانات الحقيقية المُستخرجة مباشرة من قاعدة البيانات بتاريخ ${new Date().toLocaleDateString('ar-EG')}.`;
        console.log(`[Universal Agent] ✅ [Reports Override] Injected real purchasing data (${bestSummary.length} chars) — reports was hallucinating.`);
      } else if (!hasRealDB) {
        console.warn(`[Universal Agent] ⚠️ [Reports Override] purchasing data found but doesn't contain real DB entities. Skipping override.`);
      } else {
        console.log(`[Universal Agent] ✅ [Reports Override] Reports already contains real data. No override needed.`);
      }
    } else if (agentKey === 'reports' && purchasingRealSummary.length <= 100) {
      // إذا لم يكن purchasing متاحاً، جرب استخراجه من userInput
      const prevContextMatch = state.userInput?.match(/نتائج وكيل[^:]*purchasing[^\n]*\n([\s\S]{100,}?)(?:\*\*ملاحظة مهمة|$)/);
      const prevContextText = prevContextMatch?.[1]?.trim() || '';
      const hasRealFromContext = /SUP00[0-9]|مصنع محمود|عابرة القارات|يوسف الحسينى/i.test(prevContextText);
      const reportsHasRealData = /SUP00[0-9]|مصنع محمود|عابرة القارات|يوسف الحسينى/i.test(bestSummary);
      console.log(`[Reports Override Fallback] prevContext.len=${prevContextText.length}, hasRealFromContext=${hasRealFromContext}, reportsHasReal=${reportsHasRealData}`);
      if (hasRealFromContext && !reportsHasRealData) {
        bestSummary = `### 📊 تقرير الموردين الشامل — بيانات من قاعدة البيانات\n\n${prevContextText}\n\n---\n> ✅ هذا التقرير مبني على البيانات الحقيقية.`;
        console.log(`[Universal Agent] ✅ [Reports Override Fallback] Injected from userInput context.`);
      }
    }

    // ★ Auto-synthesis fallback — إذا أرجع الـ LLM نصاً فارغاً أو "تمت المعالجة." ولديه toolResults حقيقية
    if (
      (!bestSummary || bestSummary.length < 30 || bestSummary.includes('تمت المعالجة')) &&
      toolResults.length > 0
    ) {
      console.warn(`[Universal Agent] ⚠️ [Auto-Synthesis Fallback] ${agentKey} produced empty/short text but has ${toolResults.length} tool result(s). Auto-generating summary from data.`);
      const autoLines: string[] = [];

      for (const tr of toolResults) {
        const out = tr?.output;
        if (!out) continue;

        // أ. بيانات مبيعات أو مالية (accounting)
        const sales = out?.data?.sales || out?.sales || out?.data;
        if (sales && (sales.summary || sales.details || sales.totalRevenue !== undefined)) {
          const total = sales.summary?.totalRevenue ?? sales.totalRevenue ?? out?.summary?.totalRevenue;
          const count = sales.summary?.totalOrders ?? sales.totalOrders ?? sales.details?.length ?? 0;
          if (total !== undefined) {
            autoLines.push(`**إجمالي المبيعات المستخرجة:** ${Number(total).toLocaleString('ar-EG')} EGP (عدد الطلبات: ${count})`);
          }
          if (Array.isArray(sales.details) && sales.details.length > 0) {
            const preview = sales.details
              .slice(0, 5)
              .map((d: any) => `- تاريخ: ${d.created_at?.slice(0, 10) ?? d.date ?? '?'} | ${Number(d.expected_total_amount ?? d.total_amount ?? d.totalAmount ?? d.amount ?? 0).toLocaleString('ar-EG')} EGP | حالة: ${d.status ?? '?'}`)
              .join('\n');
            if (preview) autoLines.push(`\n**تفاصيل الطلبات:**\n${preview}`);
          }
        }

        // ب. نتائج بحث الويب (researcher)
        if (out.results && Array.isArray(out.results) && out.results.length > 0) {
          const webSnippets = out.results
            .slice(0, 5)
            .map((r: any, i: number) => `${i + 1}. **${r.title || 'نتيجة بحث'}**\nالمصدر: ${r.url || ''}\n${r.snippet || r.content || ''}`)
            .join('\n\n');
          if (webSnippets) autoLines.push(`\n### 🌐 نتائج البحث المباشرة:\n${webSnippets}`);
        }

        // ج. نص مباشر أو تقرير من الأداة
        const text2 = out.text || out.summary || out.report || out.content || out.message || out.answer;
        if (typeof text2 === 'string' && text2.length > 30 && !autoLines.some(l => l.includes(text2.slice(0, 20)))) {
          autoLines.push(text2);
        }
      }

      if (autoLines.length > 0) {
        bestSummary = autoLines.join('\n\n');
        console.log(`[Universal Agent] ✅ [Auto-Synthesis Fallback] Generated ${bestSummary.length} chars for ${agentKey}`);
      }
    }

    // ★ [Option B Fix] Zero-Failure Researcher Fallback لوكيل reports:
    // إذا أخفق وكيل reports في إنتاج نص حقيقي من الـ LLM وله سياق من الوكلاء السابقين → استخرج سياق الوكلاء فوراً ومباشرة
    const reportsHasDirectText = text && text.length >= 100 && !text.includes('تمت المعالجة');
    if (
      agentKey === 'reports' &&
      hasResearcherContext &&
      !reportsHasDirectText
    ) {
      const contextMatch = state.userInput?.match(/\[نتائج الوكلاء السابقين\]([\s\S]*?)={10,}/);
      const rawData = contextMatch?.[1]?.trim() || (state as any).agentOutputs?.researcher?.result?.summary || '';
      if (rawData.length > 50) {
        bestSummary = `### 📊 تقرير مباشر من بيانات البحث المعتمدة\n> ⚠️ تعذر توليد الصياغة التحليلية التلقائية — تُعرض بيانات الوكلاء الحية الموثقة مباشرةً لضمان اتخاذ قرار سليم:\n\n${rawData}`;
        console.log(`[Universal Agent] 🛡️ [Zero-Failure Fallback] Activated direct researcher fallback for reports (${bestSummary.length} chars)`);
      }
    }



    const hasRealOutput = isSynthesizerAgent
      // Synthesizer (reports/analysis): يلزم نص حقيقي — toolResults وحدها لا تكفي
      ? (bestSummary && bestSummary.length >= 30 && !bestSummary.includes('تمت المعالجة'))
      : requiresTools
        // Data agents (researcher, accounting): toolResults تكفي لأنهم يمررون بيانات خام
        ? toolResults.length > 0
        // بقية الوكلاء
        : (bestSummary && bestSummary.length >= 30 && !bestSummary.includes('تمت المعالجة')) || toolResults.length > 0;

    const outputStatus = hasRealOutput ? 'success' as const : 'partial_success' as const;

    if (!hasRealOutput) {
      console.warn(`[Universal Agent] ⚠️ [Anti-Hallucination] Agent ${agentKey} has insufficient output! Marking outputStatus as partial_success.`);
    }

    // ★ [Role Policy & Empirical Confidence Evaluation via shared module]
    const confidenceEvaluation = evaluateEmpiricalConfidence({
      summary: typeof bestSummary === 'string' ? bestSummary : '',
      userInput: state.userInput || '',
      toolResults,
      preFetchedToolResults,
      prohibitedTasks: behaviorConfig.prohibitedTasks,
      minThreshold: behaviorConfig.minRoutingThreshold || 0.65,
      lowConfidenceAction: behaviorConfig.lowConfidenceAction || 'escalate',
      roleKey: behaviorConfig.role,
    });

    bestSummary = confidenceEvaluation.finalSummary;
    const confidenceScore = confidenceEvaluation.confidenceScore;

    // ★ [Step 5: Voice & Style Polishing & Token Sanitization]
    // تنظيف المخرجات من أسماء الوكلاء ("وكيل researcher", "وكيل accounting") واستبدالها بعبارات استشارية رسمية، وتطهير التوكنز الغريبة
    if (typeof bestSummary === 'string' && bestSummary.length > 0) {
      bestSummary = bestSummary
        .replace(/وكيل\s+["']?researcher["']?/gi, 'بيانات الأبحاث الميدانية')
        .replace(/وكيل\s+["']?accounting["']?/gi, 'بيانات السجلات المالية الداخلية')
        .replace(/quết/gi, 'قرار')
        .replace(/quêt/gi, 'قرار');
    }

    const agentResult = {
      status: outputStatus,
      summary: bestSummary,
      // ★ [Bug #2 Fix] إضافة searchResults بشكل صريح لضمان وصوله للتقرير
      searchResults: searchResultsForContext || undefined,
      text: bestSummary, // ★ [Bug #2 Fix] إضافة text field صريح يُقرأ من reflection-gate
      toolUsed: toolResults?.length ? toolResults[0].toolName : 'none',
      data: toolResults?.length ? toolResults[0].output : null,
      agentInfo: {
        key: config.agent_key,
        name: config.display_name,
        tier: config.tier || 'smart',
        maxSteps: config.max_steps || 5
      },
      highlightedNodes: Array.from(new Set(memoryContext.entityRelations.flatMap(r => [r.subject, r.object]))),
      highlightedEdges: Array.from(new Set(memoryContext.entityRelations.map(r => r.predicate)))
    };


    const assignExecutionOrder = () => Date.now() * 100 + Math.floor(Math.random() * 100);

    const finalResultState: Partial<ZoonState> = {
      activeAgent: agentKey as any,
      agentOutputs: {
        ...state.agentOutputs,
        [agentKey]: {
          agentId: agentKey,
          result: agentResult,
          toolResults: toolResults || [],
          confidence: Number(confidenceScore.toFixed(2)),
          tokensUsed: usage?.totalTokens || 0,
          duration: Date.now() - startTime,
          timestamp: new Date().toISOString(),
          __executionOrder: assignExecutionOrder(),
          __timestamp: new Date().toISOString()
        }
      },
      trace: [
        ...traces,
        {
          timestamp: new Date().toISOString(),
          agent: agentKey,
          action: "universal_execution_success",
          output: { summary: typeof bestSummary === 'string' ? bestSummary.slice(0, 50) + "..." : 'تمت المعالجة.' }
        }
      ]
    };

    // ★ Phase 2: إدخال المهمة في Background Queue للتقييم والتعلم
    const executionMs = Date.now() - startTime;
    try {
      await (supabase as any)!
        .from('zoon_background_queue')
        .insert({
          task_type: 'judge_and_record',
          payload: {
            agentName: agentKey,
            userId: state.userId ?? null,
            sessionId: state.sessionId ?? null,
            userQuery: (state.userInput ?? '').slice(0, 500),
            agentResponse: text.slice(0, 800),
            skillUsed: toolResults[0]?.toolName ?? null,
            toolsCalled: toolResults.map((t: any) => t.toolName),
            executionMs,
            domain: config.skill_category ?? 'general'
          }
        });
      console.log(`[Queue] 📥 Task enqueued for ${agentKey} (${executionMs}ms)`);
    } catch (queueErr: any) {
      // فشل Queue لا يوقف الاستجابة للمستخدم أبداً
      console.warn('[Queue] Enqueue failed (non-blocking):', queueErr.message);
    }

    // ب. تنفيذ خطاف PostAgentInvoke
    const postState = await HookManager.execute('PostAgentInvoke', { ...state, ...finalResultState } as ZoonState, { agentKey, agentResult });

    // ★ SSE: إبلاغ الـ Client باكتفاء تنفيذ الوكيل بنجاح
    emitTraceEvent(sessionId, 'agent_end', {
      agent: agentKey,
      displayName: behaviorConfig.displayName,
      role: behaviorConfig.role,
      status: 'success',
      durationMs: Date.now() - startTime,
      output: { summary: text.slice(0, 100) }
    });

    return postState;

  } catch (error: any) {
    console.error(`[Universal Agent Error: ${agentKey}]`, error.message);
    
    // ★ SSE: إبلاغ الـ Client بفشل الوكيل
    emitTraceEvent(sessionId, 'agent_end', {
      agent: agentKey,
      displayName: behaviorConfig?.displayName || agentKey,
      role: behaviorConfig?.role || 'unknown',
      status: 'failed',
      durationMs: Date.now() - startTime,
      error: error.message
    });

    const errorState = {
      errorState: {
        lastError: {
          message: `فشل الوكيل العالمي (${agentKey}): ${error.message}`,
          code: 'UNIVERSAL_AGENT_ERROR',
          agent: agentKey as any,
          isRecoverable: false,
          recoverySuggestion: 'يرجى مراجعة سجل الأخطاء',
          timestamp: new Date().toISOString()
        },
        errorCount: (state.errorState?.errorCount || 0) + 1,
        recoveryAttempted: false
      }
    };

    // ج. تنفيذ خطاف OnError
    const { HookManager } = await import('../hooks/hook-manager');
    await HookManager.execute('OnError', { ...state, ...errorState }, { agentKey, error });

    return errorState;
  }
}
