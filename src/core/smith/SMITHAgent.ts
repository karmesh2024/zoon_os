// @ts-nocheck
import { generateEmbedding } from '../memory/embeddings';
import { createHash } from 'crypto';
import { SupabaseMemory, ToolItem } from './SupabaseMemory';
import { CodeAnalyzer } from './CodeAnalyzer';
import { SandboxSessionManager } from './SandboxSession';
import { generateSovereignText } from '../ai/model-provider';
import { tool } from 'ai';
import { z } from 'zod';


/**
 * ⚠️ ملاحظة هامة: SQL Functions مطلوبة في Supabase
 * 
 * لضمان عمل discoverSchema() بشكل صحيح، قم بتشغيل الـ SQL التالي في Supabase SQL Editor:
 * 
 * ```sql
 * -- Function 1: الحصول على جداول الـ public schema
 * CREATE OR REPLACE FUNCTION get_public_tables()
 * RETURNS TABLE(table_name text) AS $$
 * BEGIN
 *   RETURN QUERY
 *   SELECT tablename::text 
 *   FROM pg_tables 
 *   WHERE schemaname = 'public'
 *   AND tablename NOT LIKE 'pg_%'
 *   AND tablename NOT LIKE '_%';
 * END;
 * $$ LANGUAGE plpgsql SECURITY DEFINER;
 * 
 * -- Function 2: الحصول على أعمدة جدول معين
 * CREATE OR REPLACE FUNCTION get_table_columns(p_table_name text)
 * RETURNS TABLE(column_name text, data_type text) AS $$
 * BEGIN
 *   RETURN QUERY
 *   SELECT a.attname::text, pg_catalog.format_type(a.atttypid, a.atttypmod)::text
 *   FROM pg_catalog.pg_attribute a
 *   JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
 *   JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
 *   WHERE n.nspname = 'public'
 *   AND c.relname = p_table_name
 *   AND a.attnum > 0
 *   AND NOT a.attisdropped;
 * END;
 * $$ LANGUAGE plpgsql SECURITY DEFINER;
 * 
 * -- Alternative: إذا لم تكن الـ functions متاحة، استخدم GRANT:
 * GRANT USAGE ON SCHEMA information_schema TO anon, authenticated, service_role;
 * GRANT SELECT ON information_schema.tables TO anon, authenticated, service_role;
 * GRANT SELECT ON information_schema.columns TO anon, authenticated, service_role;
 * ```
 * 
 * أو ببساطة: الـ Fallback سيعمل تلقائياً مع الجداول المعروفة.
 */

// Direct generic/service-role database access is intentionally disabled.
// SMITH must use a trusted CustomerSystemConnection + scoped connector adapter
// before it can read customer tables, upload customer files, or write registries.
const db: null = null;

export interface SMITHAgentOptions {
  sessionId: string;
  userId: string;
  maxSteps?: number;
  failureCount?: number;
  // ✅ [UnifiedPlanner] خطة التنفيذ من UnifiedPlanner
  plan?: {
    needsSandbox?: boolean;
    targetTables?: string[];
    fallbackTables?: string[];
    dataFilters?: Record<string, any>;
    complexity?: 'low' | 'medium' | 'high';
    canAnswerDirectly?: boolean;
    intent?: string;
    agents?: string[];
  };
}

/**
 * SMITHAgent — الوكيل البرمجي الذكي المعتمد على الذاكرة المستمرة ونظام الحماية FTS
 */
export class SMITHAgent {
  // ذاكرة التخزين المؤقت المشتركة للبيانات المسترجعة (Shared Data Cache) لتقليل مكالمات قاعدة البيانات
  private static sharedDataCache = new Map<string, { data: any; timestamp: number; count?: number }>();
  private static readonly CACHE_MAX_SIZE = 50;

  // ✅ [Fix-P0] تتبع الأداة النشطة في كل جلسة لمنع استدعاء الأدوات القديمة المتشابهة
  private static sessionActiveTool = new Map<string, string>();

  static {
    // تنظيف تلقائي دوري كل دقيقة للقيم التي مر عليها أكثر من 10 دقائق (TTL) لمنع تسريب أو تراكم الذاكرة
    if (typeof setInterval !== 'undefined') {
      const timer = setInterval(() => {
        const now = Date.now();
        const TEN_MINUTES = 10 * 60 * 1000;
        for (const [key, value] of SMITHAgent.sharedDataCache.entries()) {
          if (now - value.timestamp > TEN_MINUTES) {
            SMITHAgent.sharedDataCache.delete(key);
          }
        }
        // تنظيف sessionActiveTool للجلسات غير النشطة (> 30 دقيقة)
        for (const [sid, toolId] of SMITHAgent.sessionActiveTool.entries()) {
          const cacheEntry = SMITHAgent.sharedDataCache.get(`session:${sid}`);
          if (cacheEntry && now - cacheEntry.timestamp > 30 * 60 * 1000) {
            SMITHAgent.sessionActiveTool.delete(sid);
          }
        }
      }, 60000);
      if (typeof timer.unref === 'function') {
        timer.unref(); // يسمح لـ Node.js بإنهاء العملية في بيئات الاختبار الفوري دون الانتظار
      }
    }
  }

  /**
   * [P1-Fix-1: Complexity Estimator]
   * تقدير تعقيد المهمة بناءً على الكلمات المفتاحية وعدد المتطلبات في الجملة.
   * يسمح بتوجيه المهام المركبة مباشرةً لـ Multi-Path وتوفير 70 ثانية ضائعة في Single-Path الفاشل
   */
  private static estimateComplexity(task: string): 'simple' | 'complex' {
    const t = task.toLowerCase();

    // [Fast Exit] رسم بياني بسيط واحد بدون تحليلات مركبة → يُعامَل كـ simple دائماً
    const isSimpleChart = /رسم\s*بياني\s*بسيط|simple\s*chart|quick\s*chart/i.test(t);
    const hasCompoundKeywords = /swot|تحليل\s*رباعي|تقرير|مقارن|استراتيجي|swot|توصيات/i.test(t);
    if (isSimpleChart && !hasCompoundKeywords) {
      console.log(`[SMITHAgent] 🧮 Simple chart detected → 🟢 Simple (fast exit)`);
      return 'simple';
    }

    // [P1-Fix-1 v2] كل pattern مستقل يحصل على نقاطه الخاصة
    // الخطأ السابق: دمج swot + تقرير في pattern واحد = 2 نقطة فقط حتى لو وُجدا معاُ
    const signals: Array<{ re: RegExp; w: number; label: string }> = [
      // Tier-3: مؤشر قاطع وحده يكفي (3 نقاط) — دمج swot+عربي في pattern واحد لمنع ازدواج الاحتساب
      { re: /\bswot\b|تحليل\s*رباعي/i, w: 3, label: 'swot' },
      { re: /رسم\s*بياني|chart|plot|matplotlib|png|pdf/i, w: 3, label: 'visualization' },
      // Tier-2: مركبة عالية الأثر (2 نقاط)
      { re: /إنشاء\s*دالة|أنشئ\s*دالة|انشاء\s*دالة|انشئ\s*داله/i, w: 2, label: 'create-fn' },
      { re: /أداة\s*Python|كود\s*Python|sandbox/i, w: 2, label: 'python-tool' },
      { re: /تحليل\s*شامل|مقارنة\s*شاملة|دراسة\s*شاملة/i, w: 2, label: 'deep' },
      { re: /خطة\s*تسويق|استراتيجية\s*عمل|خطة\s*عمل/i, w: 2, label: 'strategy' },
      { re: /إحصاءات\s*متقدمة|تحليل\s*تجميعي|توزيع\s*إحصائي/i, w: 2, label: 'stats' },
      // Tier-1: بسيطة بمفردها لكن تتراكم (1 نقطة)
      { re: /تقرير/i, w: 1, label: 'report' },
      { re: /مقارن|مقارنة\s/i, w: 1, label: 'compare' },
      { re: /توصية|توصيات|اقتراح|نصائح/i, w: 1, label: 'recommend' },
      { re: /اتجاهات|أداء\s*شهري|أداء\s*سنوي/i, w: 1, label: 'trend' },
      { re: /وانشاء|و\s*أنشئ|وأيضاُ|وبالإضافة|واحسب|وقارن/i, w: 1, label: 'compound' },
      { re: /ثم\s|وبعد\s*ذلك|واختم\s|وفي\s*النهاية/i, w: 1, label: 'sequence' },
    ];

    let score = 0;
    const hits: string[] = [];
    for (const s of signals) {
      if (s.re.test(t)) { score += s.w; hits.push(`${s.label}(+${s.w})`); }
    }
    // طول المهمة: أكثر من 80 حرف = طلبات مركبة
    if (task.length > 80) { score += 1; hits.push('len(+1)'); }

    const isComplex = score >= 3;
    console.log(`[SMITHAgent] 🧮 Complexity: ${score}/10 [${hits.join(' ')}] → ${isComplex ? '🔴 Complex' : '🟢 Simple'}`);
    return isComplex ? 'complex' : 'simple';
  }

  /**
   * تشغيل مهمة معينة باستخدام الوكيل SMITH
   */
  static async runTask(taskDescription: string, options: SMITHAgentOptions): Promise<{
    success: boolean;
    output: string;
    executionPath: 'single-path' | 'multi-path';
    stepsCount: number;
    toolResults: Array<{ toolName: string; args: any; output: any }>;
    images?: string[];
    files?: { name: string; type: string; base64: string }[];
  }> {
    const { sessionId, userId, maxSteps = 7 } = options;
    console.log(`🧠 [SMITHAgent] Received task for session ${sessionId}: "${taskDescription.slice(0, 80)}..."`);

    // 1. توليد Embedding لوصف المهمة للبحث في الذاكرة
    const taskEmbedding = await generateEmbedding(taskDescription);

    // 2. استشارة الذاكرة التجريبية (Episodic Memory) للتحقق من حل مشابه سابق
    const similarEpisodes = await SupabaseMemory.findSimilarEpisodes({
      embedding: taskEmbedding,
      threshold: 0.85,
      limit: 1
    });

    let episodicContext = '';
    if (similarEpisodes && similarEpisodes.length > 0) {
      const bestEpisode = similarEpisodes[0];
      // [P0-Fix-1: NaN Guard] التحقق من صحة similarity قبل الاعتماد عليه
      const sim = bestEpisode.similarity;
      if (typeof sim === 'number' && isFinite(sim) && !isNaN(sim) && sim > 0) {
        console.log(`💡 [SMITHAgent] ✅ Injecting context (sim: ${sim.toFixed(3)})`);
        episodicContext = `
--- سياق تجربة سابقة مشابهة ---
المهمة السابقة: "${bestEpisode.task_description}"
خطوات الحل التي نجحت: ${JSON.stringify(bestEpisode.solution_path)}
يرجى الاستفادة من هذه التجربة لحل المهمة الحالية وتجنب الأخطاء السابقة.
`;
      } else {
        console.warn(`[SMITHAgent] ⚠️ Skipping context: invalid similarity (${sim}) — episode embedding likely stored as null/zero.`);
      }
    }

    // 3. استشارة الذاكرة الدلالية (Semantic Memory) لجلب الأدوات المناسبة عبر RRF
    let retrievedTools = await SupabaseMemory.searchToolsRRF({
      queryText: taskDescription,
      queryEmbedding: taskEmbedding,
      threshold: 0.65,
      limit: 3
    });

    // تصفية أداة delegate_to_agent لضمان عدم تسربها للوكيل SMITH
    // [Fix-LowSuccess] تصفية الأدوات ذات معدل النجاح المنخفض جداً (< 30%) بعد 3 استخدامات أو أكثر
    retrievedTools = (retrievedTools || []).filter(t => {
      if (t.tool_id === 'delegate_to_agent') return false;
      const usageCount = t.usage_count ?? 0;
      const successRate = t.success_rate ?? 1.0;
      if (usageCount >= 3 && successRate < 0.30) {
        console.warn(`⚠️ [SMITHAgent] Skipping low-success tool "${t.tool_id}" (rate: ${(successRate * 100).toFixed(0)}%, uses: ${usageCount}) — SMITH will build a new one.`);
        return false;
      }
      return true;
    });

    // ✅ [UnifiedPlanner] إذا كانت الخطة تحدد جداول معينة → لا نعتمد على أدوات قديمة لا تخص هذه الجداول
    if (options.plan?.targetTables && options.plan.targetTables.length > 0) {
      const targetTables = options.plan.targetTables.map(t => t.toLowerCase());

      const beforeCount = retrievedTools.length;
      retrievedTools = retrievedTools.filter(t => {
        const toolText = `${t.tool_id} ${t.description || ''} ${t.code || ''}`.toLowerCase();
        return targetTables.some(tbl => toolText.includes(tbl));
      });

      console.log(`[SMITHAgent] 🎯 Filtered tools: ${beforeCount} → ${retrievedTools.length} matching targetTables [${targetTables.join(', ')}]`);
    }

    // 4. قراءة عدد الإخفاقات المتتالية لتحديد استراتيجية التنفيذ (Single-Path vs Multi-Path)
    // [P0-Fix-1] ربط عداد الفشل بالمهمة نفسها (taskHash) لمنع تلوث المهام الأخرى في نفس الـ session
    const taskHash = createHash('md5')
      .update(taskDescription.slice(0, 100))
      .digest('hex')
      .slice(0, 8);
    const failureKey = `failures:${sessionId}:${taskHash}`;
    const failureData = await this.getKV(failureKey) || { count: 0 };
    const failureCount = failureData.count || 0;
    const enrichedOptions: SMITHAgentOptions = { ...options, failureCount };

    let executionPath: 'single-path' | 'multi-path' = 'single-path';
    let result: {
      success: boolean;
      output: string;
      stepsCount: number;
      toolResults: Array<{ toolName: string; args: any; output: any }>;
      images?: string[];
      files?: { name: string; type: string; base64: string }[];
    };

    // مهلة ثابتة لـ Multi-Path (P0-Fix-3) مع تنظيف التايم أوت لمنع تسريب الذاكرة
    const MULTI_PATH_TIMEOUT_MS = 90_000; // 90 ثانية كحد أقصى مطلق
    const runMultiPathWithTimeout = async () => {
      let timeoutId: NodeJS.Timeout | undefined;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('MULTI_PATH_TIMEOUT')), MULTI_PATH_TIMEOUT_MS);
      });

      try {
        const res = await Promise.race([
          this.executeMultiPath(taskDescription, retrievedTools, episodicContext, enrichedOptions),
          timeoutPromise
        ]);
        return res;
      } catch (err: any) {
        if (err.message === 'MULTI_PATH_TIMEOUT') {
          console.error('[SMITHAgent] ❌ Multi-Path execution timed out after 90s.');
          return {
            success: false,
            output: 'انتهت المهلة الكاملة للتنفيذ (90 ثانية). يرجى تبسيط المهمة أو المحاولة لاحقاُ.',
            stepsCount: 0,
            toolResults: [] as Array<{ toolName: string; args: any; output: any }>,
            images: []
          };
        }
        throw err;
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    };

    // [P1-Fix-1 + UnifiedPlanner] تقدير التعقيد — plan.complexity من UnifiedPlanner أولاً (أدق)
    // إذا لم يكن موجوداً → estimateComplexity كـ fallback
    const planComplexity = options.plan?.complexity;
    const taskComplexity = planComplexity
      ? (planComplexity === 'high' ? 'complex' : 'simple')
      : this.estimateComplexity(taskDescription);

    if (planComplexity) {
      console.log(`[SMITHAgent] 🎯 Using UnifiedPlanner complexity: ${planComplexity} → ${taskComplexity}`);
    }

    const forceMultiPath = false; // ✅ FREE TIER: عطّل Multi-Path دائماُ — اجعل Single-Path هو المسار الوحيد

    if (taskComplexity === 'complex') {
      console.log(`🎯 [SMITHAgent] Complex task detected. Staying on Single-Path (free tier) with 5 steps.`);
      options.maxSteps = 5; // [Reduced] تقليل الخطوات لتجنب انقطاع الشبكة بسبب الطلبات الكثيرة
    } else {
      options.maxSteps = options.maxSteps || 7;
    }

    if (forceMultiPath) {
      console.log(`⚠️ [SMITHAgent] Failure count is ${failureCount} for this task. Activating Multi-Path fallback!`);
      executionPath = 'multi-path';
      result = await runMultiPathWithTimeout();
    } else {
      console.log(`🏃 [SMITHAgent] Executing via Single-Path (${taskComplexity}, failures: ${failureCount}/4)...`);

      // Pre-warm الـ Sandbox قبل بدء Single-Path لتجنب cold-start أثناء التنفيذ
      try {
        const { SandboxSessionManager } = await import('./SandboxSession');
        await SandboxSessionManager.warmupSandbox(sessionId);
        console.log('🔥 [SMITHAgent] Single-Path Sandbox pre-warm completed.');
      } catch {
        console.warn('[SMITHAgent] Single-Path Sandbox pre-warm failed (non-blocking).');
      }

      // [P0-Fix-2] AbortController لإيقاف singlePathPromise المعلقة عند الـ Timeout
      const abortController = new AbortController();

      const singlePathPromise = this.executeSinglePath(taskDescription, retrievedTools, episodicContext, options, abortController.signal);

      // صمام أمان زمني: 70s مع تنظيف التايم أوت لمنع تسريب الذاكرة
      let timeoutId: NodeJS.Timeout | undefined;
      const timeoutPromise = new Promise<{
        success: boolean;
        output: string;
        stepsCount: number;
        isTimeout: boolean;
        toolResults: Array<{ toolName: string; args: any; output: any }>;
        images?: string[];
      }>((resolve) => {
        timeoutId = setTimeout(() => resolve({ success: false, output: 'TIMEOUT', stepsCount: 0, isTimeout: true, toolResults: [], images: [] }), 150000); // [Bug 2 Fix] رفع المهلة إلى 150 ثانية
      });

      try {
        const raceResult = await Promise.race([
          singlePathPromise.then(r => ({ ...r, isTimeout: false })),
          timeoutPromise
        ]);

        if (raceResult.isTimeout) {
          abortController.abort();
          // ✅ FREE TIER: لا تنتقل لـ Multi-Path أبداُ
          console.log(`⏳ [SMITHAgent] Single-path timed out (150s)! Multi-Path disabled. Returning timeout error.`);
          result = {
            success: false,
            output: '⏳ انتهت مهلة التنفيذ (150 ثانية). المهمة معقدة جداُ للخطة المجانية. جرب تبسيط الطلب (مثلاُ: "رسم بياني بسيط للمبيعات") أو ارفع الحصة.',
            stepsCount: 0,
            toolResults: raceResult.toolResults || [],
            images: []
          };
        } else {
          result = raceResult;
        }
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    }

    // 5. تحديث تتبع الفشل وحفظ التجربة في الذاكرة التجريبية
    if (result.success) {
      await this.setKV(failureKey, { count: 0 });
      // تسجيل التجربة الناجحة
      await SupabaseMemory.saveEpisode({
        taskDescription,
        embedding: taskEmbedding,
        solutionPath: { executionPath, stepsCount: result.stepsCount, status: 'success' },
        success: true
      });
    } else {
      const nextCount = failureCount + 1;
      await this.setKV(failureKey, { count: nextCount });
      console.log(`❌ [SMITHAgent] Task execution failed. Failure counter updated to: ${nextCount}`);

      // تسجيل التجربة الفاشلة
      await SupabaseMemory.saveEpisode({
        taskDescription,
        embedding: taskEmbedding,
        solutionPath: { executionPath, stepsCount: result.stepsCount, status: 'failed' },
        success: false
      });
    }

    // [P1-Fix-3: Tool Repository Hygiene]
    // تشغيل تنظيف المستودع في الخلفية بعد كل تنفيذ ناجح دون تأخير الاستجابة
    if (result.success) {
      this.pruneToolRepository().catch(e =>
        console.warn('[SMITHAgent] pruneToolRepository failed (non-blocking):', e?.message)
      );
    }

    return {
      success: result.success,
      output: result.output,
      executionPath,
      stepsCount: result.stepsCount,
      toolResults: result.toolResults || [],
      images: result.images || [],
      files: result.files || [] // [P0-Fix] تمرير الملفات المُصدَّرة
    };
  }

  /**
   * ✅ [Fix-P0] اكتشاف مخطط قاعدة البيانات ديناميكياُ بدلاً من القائمة البيضاء الثابتة
   */
  /**
 * ✅ [Fix-P0] اكتشاف مخطط قاعدة البيانات ديناميكياً بدلاً من القائمة البيضاء الثابتة
 * استخدام pg_catalog بدلاً من information_schema لتجاوز قيود RLS
 * مع fallback للقائمة البيضاء المعروفة إذا فشل الاكتشاف
 */
  // ✅ [UnifiedPlanner Fix] إضافة inventory و products للـ fallback
  private static readonly FALLBACK_TABLES = [
    'delivery_orders', 'order_details', 'delivery_boys',
    'inventory', 'products', 'customers'
  ];
  private static readonly FALLBACK_COLUMNS: Record<string, string[]> = {
    'delivery_orders': [
      'id (uuid)', 'status (text)', 'expected_total_amount (numeric)',
      'created_at (timestamp)', 'pickup_address (text)', 'delivery_boy_id (uuid)',
      'customer_order_id (uuid)', 'order_number (varchar)', 'pickup_location (geometry)'
    ],
    'order_details': [
      'id (uuid)', 'delivery_order_id (uuid)', 'product_name (text)',
      'quantity (integer)', 'price (numeric)'
    ],
    'delivery_boys': [
      'id (uuid)', 'full_name (text)', 'rating (numeric)', 'is_available (boolean)'
    ],
    'inventory': [
      'id (uuid)', 'product_id (uuid)', 'quantity (integer)',
      'location (text)', 'created_at (timestamp)', 'updated_at (timestamp)'
    ],
    'products': [
      'id (uuid)', 'name (text)', 'category (text)',
      'price (numeric)', 'created_at (timestamp)'
    ],
    'customers': [
      'id (uuid)', 'name (text)', 'email (text)',
      'phone (text)', 'created_at (timestamp)'
    ]
  };

  private static async discoverSchema(): Promise<{ tables: string[]; columns: Record<string, string[]> }> {
    try {
      const client = db;
      if (!client) {
        console.warn('[SMITHAgent] discoverSchema: No DB client, using fallback.');
        return { tables: this.FALLBACK_TABLES, columns: this.FALLBACK_COLUMNS };
      }

      // ✅ المحاولة 1: استخدام pg_catalog (أكثر موثوقية من information_schema مع RLS)
      const { data: pgTables, error: pgError } = await client.rpc('get_public_tables');

      if (!pgError && pgTables && Array.isArray(pgTables) && pgTables.length > 0) {
        const tables = pgTables.map((t: any) => t.table_name || t.tablename || t.name).filter(Boolean);
        console.log(`[SMITHAgent] discoverSchema via pg_catalog: Found ${tables.length} tables.`);

        // جلب الأعمدة لكل جدول
        const columns: Record<string, string[]> = {};
        for (const table of tables) {
          const { data: colsData, error: colsError } = await client.rpc('get_table_columns', { p_table_name: table });
          if (!colsError && colsData) {
            columns[table] = colsData.map((c: any) => `${c.column_name || c.attname} (${c.data_type || c.udt_name})`);
          } else {
            columns[table] = this.FALLBACK_COLUMNS[table] || [];
          }
        }
        return { tables, columns };
      }

      // ✅ المحاولة 2: استخدام information_schema (الطريقة الأصلية)
      const { data: tablesData, error: tablesError } = await client
        .from('information_schema.tables')
        .select('table_name')
        .eq('table_schema', 'public')
        .not('table_name', 'like', 'pg_%')
        .not('table_name', 'like', '_%');

      if (!tablesError && tablesData && tablesData.length > 0) {
        const tables = tablesData.map(t => t.table_name);
        console.log(`[SMITHAgent] discoverSchema via information_schema: Found ${tables.length} tables.`);

        const columns: Record<string, string[]> = {};
        for (const table of tables) {
          const { data: colsData, error: colsError } = await client
            .from('information_schema.columns')
            .select('column_name, data_type')
            .eq('table_schema', 'public')
            .eq('table_name', table);

          if (!colsError && colsData) {
            columns[table] = colsData.map(c => `${c.column_name} (${c.data_type})`);
          } else {
            columns[table] = this.FALLBACK_COLUMNS[table] || [];
          }
        }
        return { tables, columns };
      }

      // ✅ Fallback: استخدام القائمة البيضاء المعروفة
      console.warn('[SMITHAgent] discoverSchema: All discovery methods failed. Using fallback whitelist.');
      return { tables: this.FALLBACK_TABLES, columns: this.FALLBACK_COLUMNS };

    } catch (err: any) {
      console.warn('[SMITHAgent] discoverSchema exception:', err.message, '- Using fallback.');
      return { tables: this.FALLBACK_TABLES, columns: this.FALLBACK_COLUMNS };
    }
  }

  /**
   * ✅ [UnifiedPlanner] تجاوز discoverSchema إذا كان plan يحدد الجداول
   * إذا وُجدت targetTables في الخطة → استخدمها مباشرة (أسرع وأدق)
   * وإلا → يستدعي discoverSchema العادي (3 محاولات)
   */
  private static async discoverSchemaOrUsePlan(
    planTargetTables?: string[]
  ): Promise<{ tables: string[]; columns: Record<string, string[]> }> {
    if (planTargetTables && planTargetTables.length > 0) {
      console.log(`[SMITHAgent] 🎯 Plan targetTables override: [${planTargetTables.join(', ')}] — skipping discoverSchema`);
      const columns: Record<string, string[]> = {};
      for (const table of planTargetTables) {
        columns[table] = this.FALLBACK_COLUMNS[table] || [];
      }
      return { tables: planTargetTables, columns };
    }
    // Fallback: discoverSchema العادي (pg_catalog → information_schema → whitelist)
    return this.discoverSchema();
  }

  /**
   * تنفيذ المسار الفردي الافتراضي (Single-Path Execution)
   */
  private static async executeSinglePath(
    taskDescription: string,
    candidateTools: ToolItem[],
    episodicContext: string,
    options: SMITHAgentOptions,
    signal?: AbortSignal
  ): Promise<{
    success: boolean;
    output: string;
    stepsCount: number;
    toolResults: Array<{ toolName: string; args: any; output: any }>;
    images?: string[];
    files?: { name: string; type: string; base64: string }[]; // [P0-Fix] ملفات الـ Sandbox
    error?: any;
  }> {
    const { sessionId, maxSteps = 5 } = options;

    // ✅ [Fix-P0] تحديد الأداة النشطة في الجلسة الحالية لتصفية الأدوات القديمة المتشابهة
    const newlyCreatedToolId = SMITHAgent.sessionActiveTool.get(sessionId);

    // بناء الأدوات المتاحة لحظياُ للوكيل مع تصفية الأدوات القديمة المتشابهة
    const tools = this.buildAgentTools(
      candidateTools,
      sessionId,
      options.userId,
      newlyCreatedToolId,
      options.plan?.targetTables
    );
    const availableToolNames = Object.keys(tools).filter(t => t !== 'get_real_data' && t !== 'create_or_modify_tool');

    // كتابة الدستور الفني ونظام توجيه الوكيل SMITH
    const today = new Date().toISOString().split('T')[0];

    // ✅ كشف نوع المهمة لتحديد نوع المخرج المطلوب
    const SIMPLE_TASK_PATTERNS = [
      /معدل|نسبة|متوسط|مجموع|حساب|rate|ratio|average|calculate/i,
      /دوران\s*المخزون|inventory\s*turnover/i,
      /هامش\s*الربح|profit\s*margin/i,
      /نمو\s*مركب|compound\s*growth/i,
    ];

    const isSimpleFormula = SIMPLE_TASK_PATTERNS.some(p => p.test(taskDescription))
      && !/(رسم|chart|plot|pdf|matplotlib|3d|heatmap)/i.test(taskDescription);

    const FORMULA_JSON_PROMPT = `
━━━ وضع Formula JSON (مهمة بسيطة) ━━━
هذه المهمة لا تحتاج Python أو Sandbox.
في أداة create_or_modify_tool مرر هذا الـ JSON كقيمة للمعامل "code":
{
  "type": "formula",
  "name": "اسم_الأداة",
  "description": "وصف قصير",
  "variables": ["var1", "var2"],
  "operations": [
    { "op": "divide",   "inputs": ["cost_of_goods_sold", "avg_inventory"] },
    { "op": "multiply", "inputs": ["result", "100"] },
    { "op": "round",    "inputs": ["result"], "decimals": 2 }
  ]
}
العمليات المدعومة: add, subtract, multiply, divide, round, percentage
⚠️ لا تكتب Python. لا تكتب أي كود. JSON فقط.
`;

    const PYTHON_CODE_PROMPT = `
━━━ وضع Python Code (مهمة معقدة) ━━━
اكتب كود Python كامل لحل المهمة داخل أداة create_or_modify_tool.
`;

    const BASE_SMITH_PROMPT = `أنت الوكيل الذكي SMITH. مهمتك هي حل المشكلة أو الاستعلام المطلوب بدقة وبأرقام حقيقية من قاعدة البيانات.

🚫 قاعدة مطلقة: لا تسأل المستخدم أي أسئلة أبداً!
لا تطلب توضيحاً، لا تطلب إذناً، لا تقترح خيارات.
نفّذ المهمة فوراً بالبيانات المتاحة واتخذ القرارات بنفسك.
إذا كانت البيانات ناقصة ← استخدم ما هو متاح وأكمل.
إذا كان العمود غير موجود ← تجاهله وكمّل بالأعمدة الموجودة.
الإجابة النهائية يجب أن تكون تقريراً منجزاً وليس سؤالاً.

⚠️ قاعدة صارمة جداً: يجب عليك دائماً استخدام الأداة get_real_data لجلب البيانات الحقيقية قبل الإجابة على أي سؤال يتعلق بالمبيعات أو الطلبات أو المناديب. لا تُجب من ذاكرتك أبداً.

⛔ إلزامي: إذا فشلت أداة (returned success: false)، لا تُعِد استدعاءها أبداً. 
انتقل للأداة التالية أو أكمل بالبيانات المتاحة. تكرار نفس الأداة يسبب انتهاء المهلة.

⚠️ إلزامي: إذا طُلب رسم بياني أو chart، يجب تنفيذ كود matplotlib وحفظ الصورة في /tmp/*.png قبل إنهاء المهمة. لا تكتفِ بالنص - نفّذ الكود فعلياً عبر create_or_modify_tool.

⛔ إلزامي: قبل استدعاء create_or_modify_tool، تحقق من قائمة الأدوات المتاحة أدناه. لا تُعِد إنشاء أي أداة موجودة بالفعل:
الأدوات المتاحة حالياً لك في هذه الجلسة: ${availableToolNames.length > 0 ? availableToolNames.join(', ') : 'لا يوجد أدوات حتى الآن.'}

🚨 قاعدة بالغة الأهمية — تفادي انتهاء مهلة الـ Sandbox (70 ثانية):
إذا طُلبت مهمة تجمع أكثر من هدفَين (مثل: رسم بياني + PDF + SWOT)، نفّذها بهذا الترتيب الإلزامي:
  1. الأولوية القصوى (أهم شيء): جلب البيانات عبر get_real_data + رسم الـ chart وحفظه كـ PNG بمكتبة matplotlib. أنجز هذا فوراً قبل أي شيء آخر.
  2. ثانياً إن بقي وقت: تحليل pandas النصي والإحصائيات.
  3. اختيارياً إن بقي وقت: تقرير PDF أو SWOT.
⛔ ممنوع منعاً باتاً البدء بإنشاء PDF أو SWOT قبل إنجاز الرسم البياني.

--- خطوات العمل الإلزامية ---
🔴 قاعدة حرجة جداً — الاستدعاء الإلزامي بعد الإنشاء:
بعد استخدام create_or_modify_tool يجب استدعاء الأداة المنشأة فوراً!
الترتيب الصارم:
الخطوة 1: get_real_data ← جلب البيانات
الخطوة 2: create_or_modify_tool ← إنشاء الأداة
الخطوة 3: [اسم_الأداة] ← استدعاء الأداة بـ arguments حقيقية (من get_real_data)

🔍 قبل استدعاء create_or_modify_tool لإنشاء أداة جديدة، تحقق دائماً من الأدوات المتاحة في القائمة المُسترجعة:
  • إذا وجدت أداة بنفس الوظيفة (مثل generate_2026_sales_report أو sales_swot_analyzer) ← استدعِها مباشرة ومرّر لها البيانات كمعاملات.
  • لا تُعد إنشاء أداة موجودة بالفعل — هذا يُسبب rollback في مؤشر الاستقرار.
  • الأدوات المسترجعة من الذاكرة تظهر كأدوات جاهزة في قائمة أدواتك المتاحة — استخدمها مباشرةً.

--- قواعد كتابة الكود الآمن (None-Safety Rules) ---
⛔ الخطأ الشائع الخطير: "object of type 'NoneType' has no len" — يحدث عندما تعتمد على بيانات قد تكون None.
✅ القاعدة الذهبية: دائماً افترض أن البيانات قد تكون None وعالجها قبل استخدامها:
  • قوائم البيانات:   data = data or []
  • القيم الرقمية:    value = value if value is not None else 0
  • القواميس:        record = record or {}
✅ ضع try/except شاملاً حول كل عملية حسابية رئيسية:
  try:
      result = calculate(data)
  except Exception as e:
      result = {"error": str(e), "data": []}
✅ لا تفترض أبداً أن get_real_data يُرجع بيانات — قد يُرجع قائمة فارغة [] تماماً.

--- قواعد معالجة وتحليل البيانات في بايثون (Data Processing Rules) ---
⛔ لتجنب خطأ "Invalid comparison between dtype=datetime64[ns, UTC] and datetime" في Pandas:
✅ اجعل جميع التواريخ UTC-aware دائماً عند المقارنة وتأكد من الـ format:
df['created_at'] = pd.to_datetime(df['created_at'], format='ISO8601', utc=True)
compare_date = pd.Timestamp('2026-01-01', tz='UTC')

⛔ لتجنب خطأ "'list' object has no attribute 'replace'" عند إنشاء تقارير PDF أو معالجة النصوص:
✅ تأكد دائماً من تحويل أي مدخلات قد تكون قوائم (Lists) إلى نصوص (Strings) قبل استدعاء دوال السلاسل النصية:
text = "\n".join(my_data) if isinstance(my_data, list) else str(my_data)
text = text.replace(...)

⛔ تحذير تصميمي صارم جداً: يمنع منعاً باتاً طباعة أو حقن قائمة البيانات الخام بالكامل (مثل sales_data أو orders الممررة كـ list of dicts) مباشرةً داخل التقرير أو داخل نصوص نقاط الـ SWOT كـ string (مثلاً: f"الطلب في {sales_data}" هو خطأ فادح ومرفوض قطيعاً!). هذا يتسبب في طباعة مخرجات نصية مشوهة وضخمة للغاية وتفشل معالجة النصوص في الواجهة!
✅ البديل الصحيح والإلزامي: يجب أن تقوم دالة بايثون بإجراء معالجة إحصائية وتلخيصية حقيقية للبيانات الممررة واستخراج قيم رقمية مفردة أو مؤشرات واضحة لعرضها، مثل:
  - حساب المبيعات الإجمالية: total_amount = sum(float(o.get('expected_total_amount') or 0) for o in sales_data)
  - حساب عدد الطلبات: total_count = len(sales_data)
  - حساب متوسط قيمة الطلب: avg_amount = total_amount / total_count if total_count > 0 else 0
  - صياغة نصوص التقرير والـ SWOT بالاعتماد على هذه الأرقام المستخلصة والمؤشرات المجمعة فقط (بدون حقن القوائم الخام)!

📅 تاريخ اليوم الحقيقي: ${today}
عند جلب أي بيانات زمنية، افترض آخر 30 يوماً من هذا التاريخ ما لم يُحدد غير ذلك.
إذا طُلب 2025 تحديداً، استخدم created_at >= 2025-01-01 في الفلاتر.
إذا طُلب 2026 تحديداً، استخدم created_at >= 2026-01-01 في الفلاتر.

--- هيكلية جداول قاعدة البيانات المتاحة للاستعلام (Database Schema) ---
استخدم الجداول التالية حصرياً عبر أداة get_real_data:
1. جدول الطلبات 'delivery_orders':
   - id: معرف الطلب (uuid)
   - status: حالة الطلب (completed, pending, canceled, etc.)
   - expected_total_amount: مبلغ الطلب (numeric)
   - created_at: تاريخ إنشاء الطلب (timestamp)
   - pickup_address: عنوان الطلب (text)
   - delivery_boy_id: معرف المندوب (uuid)
   ⚠️ تحذير: لا توجد أعمدة أخرى في هذا جدول!
   ⛔ الأعمدة التالية غير موجودة ومحظور طلبها:
      delivery_duration_minutes, delivery_rating, driver_name, distance

2. جدول تفاصيل الطلبات 'order_details':
   - id: معرف التفاصيل (uuid)
   - delivery_order_id: معرف الطلب (uuid)
   - product_name: اسم المنتج (text)
   - quantity: الكمية (integer)
   - price: سعر وحدة المنتج (numeric)

3. جدول المناديب 'delivery_boys':
   - id: معرف المندوب (uuid)
   - full_name: الاسم الكامل للمندوب (text)
   - rating: التقييم (numeric)
   - is_available: متاح للعمل (boolean)

${options.plan?.targetTables && options.plan.targetTables.length > 0 ? `
🎯 [UnifiedPlanner] الجداول المستهدفة لهذه المهمة (استخدمها أولاً):
${options.plan.targetTables.map((t, i) => `${i + 1}. الجدول '${t}' — استخدمه في get_real_data`).join('\n')}
${options.plan.dataFilters && Object.keys(options.plan.dataFilters).length > 0 ? `الفلاتر المطلوبة: ${JSON.stringify(options.plan.dataFilters)}` : ''}
⛔ ابدأ بالجداول أعلاه قبل أي جداول أخرى!
` : ''}

--- مثال استخدام صحيح لجلب طلبات مكتملة بتاريخ محدد ---
استدعِ: get_real_data({ tableName: "delivery_orders", selectFields: "id,status,expected_total_amount,created_at", filters: "{\"created_at\": \">=2025-01-01\"}", limit: 200 })

${episodicContext}
`;

    const systemPrompt = BASE_SMITH_PROMPT + "\n" + (isSimpleFormula ? FORMULA_JSON_PROMPT : PYTHON_CODE_PROMPT);

    try {
      const executionStartTime = Date.now(); // [Timeout-Guard] لقياس الوقت المنقضي قبل Synthesis
      // حفظ لقطة للحالة قبل بدء التنفيذ للتراجع عنها في حال حدوث عطب
      await SupabaseMemory.saveSnapshot(sessionId, { taskDescription, timestamp: Date.now() });

      // [P0-Fix] التحقق مما إذا كانت المهمة تحتاج Sandbox
      const isComplex = options.plan?.complexity === 'high'
        ? true
        : SMITHAgent.estimateComplexity(taskDescription) === 'complex';
      const needsSandbox = options.plan?.needsSandbox ?? (
        taskDescription.toLowerCase().includes('رسم') ||
        taskDescription.toLowerCase().includes('pdf') ||
        taskDescription.toLowerCase().includes('chart') ||
        taskDescription.toLowerCase().includes('plot')
      );
      const requiredTier = (needsSandbox || isComplex) ? 'smart' : 'fast';

      const result = await generateSovereignText({
        tier: requiredTier,
        system: systemPrompt + `
⚠️ **تعليمة إلزامية — توفير الحصة ومنع انقطاع الشبكة:**
1. أكمل ALL الأدوات في أقل عدد من الخطوات — الحد الأقصى المسموح: ${options.maxSteps || 7} خطوات فقط.
2. لا تُجرب أكثر من مرة — إذا فشلت أداة، أكمل بالبيانات المتاحة.
3. الناتج النهائي يجب أن يكون جاهزاُ مباشرةً (لا تحتاج Synthesis منفصل).
4. ⚠️ للرسوم البيانية: استخدم get_real_data بـ limit=500 دائماُ لضمان بيانات كافية للرسم.
5. ⛔ الاستدعاء المتتالي للأدوات ينهك الاتصال بالشبكة — استخدم أقل عدد ممكن من الأدوات.
6. ⚠️ إلزامي: عند كتابة دالة Python لاستلام بيانات من get_real_data:
   - البيانات تُمرر كـ list of dictionaries مباشرة.
   - لا تستخدم json.loads() داخل الدالة.
   - المثال الصحيح: 
     def plot_chart(sales_data):  # sales_data هو list مباشرة
         df = pd.DataFrame(sales_data)
7. ⚠️ إلزامي جداُ: اسم الدالة في كود Python يجب أن يطابق "tool_id" المعطى لك بالضبط وبدون أي إضافات.
   - ❌ خطأ: "tool_id='generate_chart'" وتكتب الدالة "def generate_chart_func():"
   - ✅ صحيح: "tool_id='generate_chart'" وتكتب الدالة "def generate_chart(sales_data):"
8. ⛔ بعد نجاح إنشاء الأداة عبر "create_or_modify_tool"، يُمنع منعاُ باتاُ استدعاء أي أداة أخرى قديمة موجودة في السياق، يجب عليك الاعتماد على ناتج الإنشاء مباشرة حيث سيُرجع لك الرسم البياني تلقائياُ.
`,
        prompt: taskDescription,
        tools,
        toolChoice: 'required',
        maxSteps: options.maxSteps || 7,
        estimatedCalls: 1, // [P0-Fix]
        abortSignal: signal
      });

      // ═══ استخراج نتائج الأدوات الحقيقية من خطوات التنفيذ ═══
      const toolResults = this.extractToolResults(result);
      console.log(`[SMITHAgent] 📦 Extracted ${toolResults.length} tool result(s) from execution steps.`);

      let finalOutput = result.text || '';
      if (!finalOutput.trim() && toolResults.length > 0) {
        const lastResult = toolResults[toolResults.length - 1];
        if (lastResult.output) {
          const raw = lastResult.output;
          if (typeof raw === 'string') {
            finalOutput = raw;
          } else if (typeof raw === 'object' && raw !== null) {
            const extracted = raw.output ?? raw.report ?? raw.message ?? raw.text ?? null;
            finalOutput = typeof extracted === 'string' ? extracted : JSON.stringify(raw);
          } else {
            finalOutput = String(raw);
          }
        }
      }

      // ═══ استخراج المخرجات البصرية أولاُ لتفادي الـ Synthesis غير الضروري ═══
      const allImages: string[] = [];
      const allFiles: { name: string; type: string; base64: string }[] = [];
      for (const tr of toolResults) {
        const out = tr.output || {};
        if (Array.isArray(out.images)) allImages.push(...out.images);
        if (Array.isArray(out.files)) allFiles.push(...out.files);
      }

      // ═══ مرحلة Synthesis: تحويل نتائج الأدوات الخام إلى تقرير نصي احترافي ═══
      // إذا كان finalOutput فارغاُ أو يبدو كـ JSON خام أو يحتوي على مخرجات Sandbox خام → اطلب من النموذج صياغة تقرير
      const isRawOutput = this.looksLikeRawJson(finalOutput) || finalOutput.includes('=== مخرجات التنفيذ');

      if (allImages.length > 0 || allFiles.length > 0) {
        if (isRawOutput || !finalOutput) {
          finalOutput = "✅ تم إنشاء المخرجات بنجاح.";
        }
      } else if (isRawOutput && toolResults.length > 0) {
        // [Timeout-Guard] تخطي Synthesis إذا بقي أقل من 30 ثانية قبل انتهاء المهلة الكلية (150 ثانية)
        const elapsedMs = Date.now() - executionStartTime;
        const remainingMs = 150000 - elapsedMs;
        if (remainingMs < 30000) {
          console.warn(`[SMITHAgent] ⏩ Skipping synthesis — only ${Math.round(remainingMs / 1000)}s remaining (< 30s threshold).`);
          finalOutput = finalOutput || '✅ تمت المعالجة بنجاح.';
        } else {
          console.log('[SMITHAgent] 🔄 finalOutput is raw data/logs — running synthesis pass...');
          finalOutput = await this.synthesizeOutput(taskDescription, toolResults, finalOutput, 'cheap');
        }
      }

      return {
        success: true,
        output: finalOutput,
        stepsCount: result.steps?.length || 1,
        toolResults,
        images: allImages,
        files: allFiles
      };

    } catch (err: any) {
      console.error(`[SMITHAgent] Single-path execution error: ${err.message}`);

      // [P0-Fix] معالجة خطأ الحصة بوضوح
      if (err.message?.includes('QUOTA_EXHAUSTED_FOR_COMPLEX_TASKS')) {
        return {
          success: false,
          output: `⛔ **تعذر إنشاء الرسم البياني / تقرير PDF**\n\n` +
            `**السبب:** ${err.message}\n\n` +
            `**الحلول:**\n` +
            `1. ⏳ انتظر 45 ثانية ثم أعد المحاولة\n` +
            `2. 📊 اطلب التقرير النصي فقط (بدون رسم بياني)\n` +
            `3. 🚀 ارفع الحصة إلى 20+ طلب/دقيقة`,
          stepsCount: 0,
          toolResults: [],
          images: [],
          // [P0-Fix] إضافة معلومات الخطأ للـ State
          error: {
            code: 'QUOTA_EXHAUSTED',
            tier: 'smart',
            recoverable: true,
            retryAfter: 45,
          }
        };
      }

      // محاولة استعادة الحالة تلقائياُ (Self-Healing) عبر التراجع للقطة السابقة
      const rolledBackState = await SupabaseMemory.popLatestSnapshot(sessionId);
      if (rolledBackState) {
        console.log('🔄 [SMITHAgent] Successfully restored session state to pre-execution snapshot.');
      }

      return {
        success: false,
        output: `FTS Error: Execution failed during single-path processing. Detail: ${err.message}`,
        stepsCount: 0,
        toolResults: []
      };
    }
  }

  /**
   * تنفيذ المسار المتعدد البديل (Multi-Path Fallback Execution)
   * يقوم بتوليد 3 مسارات حلول في آن واحد، وتقييمها واختيار المسار الأمثل
   */
  private static async executeMultiPath(
    taskDescription: string,
    candidateTools: ToolItem[],
    episodicContext: string,
    options: SMITHAgentOptions
  ): Promise<{
    success: boolean;
    output: string;
    stepsCount: number;
    toolResults: Array<{ toolName: string; args: any; output: any }>;
    images?: string[];
  }> {
    const multiPathStartTime = Date.now();
    const { sessionId, maxSteps = 5 } = options;

    console.log('🌈 Generating 2 candidate execution paths in parallel...');

    // Pre-warm sandbox قبل بدء المسارات لتجنب cold-start المتكرر
    try {
      const { SandboxSessionManager } = await import('./SandboxSession');
      await SandboxSessionManager.warmupSandbox(sessionId);
    } catch (e) {
      console.warn('[SMITHAgent] Pre-warm failed (non-blocking)');
    }

    // [P0-Fix-2: Multi-Path Data Preloading] جلب بيانات قاعدة البيانات مرة واحدة مشتركة بين كل المسارات
    // هذا يمنع 4x استدعاءات get_real_data المتكررة التي تُهدر 15-20 ثانية في كل Multi-Path
    let preloadedDataContext = '';
    try {
      let largestData: any[] = [];
      for (const [, cached] of SMITHAgent.sharedDataCache.entries()) {
        if (Array.isArray(cached.data) && cached.data.length > largestData.length) {
          largestData = cached.data;
        }
      }
      if (largestData.length > 0) {
        console.log('⚡ [SMITHAgent:MultiPath] Using preloaded data from Single-Path cache.');
        preloadedDataContext = `\n--- البيانات المتاحة مسبقاُ (تم جلبها مسبقاُ — لا تستدعي get_real_data مجدداُ) ---\n${JSON.stringify(largestData).slice(0, 3000)}\n`;
      }
    } catch (e) {
      console.warn('[SMITHAgent] Preload context extraction failed (non-blocking)');
    }

    // ✅ [Fix-P0] تحديد الأداة النشطة في الجلسة الحالية لتصفية الأدوات القديمة المتشابهة
    const newlyCreatedToolId = SMITHAgent.sessionActiveTool.get(sessionId);

    // توليد مسارين متوازيين
    const pathsPromise = Array.from({ length: 2 }).map(async (_, idx) => {
      const tools = this.buildAgentTools(
        candidateTools,
        sessionId,
        options.userId,
        newlyCreatedToolId,
        options.plan?.targetTables
      );
      const availableToolNames = Object.keys(tools).filter(t => t !== 'get_real_data' && t !== 'create_or_modify_tool');
      const today = new Date().toISOString().split('T')[0];
      const systemPrompt = `
أنت الوكيل الذكي SMITH. مهمتك هي توليد مسار حل متكامل للمهمة المطلوبة.
هذا هو المسار المرشح رقم ${idx + 1}. حاول استكشاف زاوية حل مبتكرة ومختلفة.

🚫 قاعدة مطلقة: لا تسأل المستخدم أي أسئلة أبداُ!
لا تطلب توضيحاُ، لا تطلب إذناُ، لا تقترح خيارات.
نفّذ المهمة فوراُ بالبيانات المتاحة واتخذ القرارات بنفسك.
إذا كانت البيانات ناقصة → استخدم ما هو متاح وأكمل.
إذا كان العمود غير موجود → تجاهله وكمّل بالأعمدة الموجودة.
الإجابة النهائية يجب أن تكون تقريراُ منجزاُ وليس سؤالاُ.

⛔ لا تُفوّض المهمة لأي وكيل آخر — نفّذها مباشرةً بأدواتك.
📅 تاريخ اليوم: ${today} — استخدم آخر 30 يوماُ عند جلب أي بيانات.
${preloadedDataContext}
⚠️ إلزامي جداُ: بعد إنشاء الأداة عبر create_or_modify_tool يجب استدعاؤها فوراُ في نفس الجلسة.

⛔ إلزامي: قبل استدعاء create_or_modify_tool، تحقق من قائمة الأدوات المتاحة أدناه. لا تُعِد إنشاء أي أداة موجودة بالفعل:
الأدوات المتاحة حالياُ لك في هذه الجلسة: ${availableToolNames.length > 0 ? availableToolNames.join(', ') : 'لا يوجد أدوات حتى الآن.'}

الخطوات المطلوبة بالترتيب الصارم:
1️⃣ get_real_data ← جلب البيانات
2️⃣ create_or_modify_tool ← إنشاء كود الرسم/التحليل
3️⃣ استدعاء الأداة المنشأة مباشرةً بالبيانات → تنفيذ الكود وتوليد الصورة

--- قواعد العمل الأمني الحرجة (FTS Critical Rules) ---
⚠️ قاعدة صارمة: استخدم get_real_data أولاُ كأداة TypeScript خارجية لجلب البيانات قبل الإجابة على أي سؤال يتعلق بالمبيعات أو الطلبات أو المناديب.

🚨 تحذير حرج جداُ — NameError القاتل:
⛔ يحظر تماماُ كتابة default_api.get_real_data() أو requests.get() أو أي استدعاء API خارجي داخل كود Python!
⛔ الـ Sandbox بيئة Python معزولة 100% — لا يوجد فيها default_api ولا أي مكتبة خارجية غير المعيارية.
⛔ الكود التالي سيفشل دائماُ بـ NameError ومرفوض:
   # ❌ خطأ قاتل:
   sales_data = default_api.get_real_data(tableName='delivery_orders')
✅ الطريقة الوحيدة الصحيحة:
   1️⃣ استدعِ get_real_data كأداة TypeScript خارجية للحصول على البيانات كـ JSON.
   2️⃣ مرّر البيانات كمعاملات (arguments) لدالة Python التي تُنشئها عبر create_or_modify_tool أو أي أداة ديناميكية مسترجعة (مثل generate_2026_sales_report أو sales_swot_analyzer).
   ⚠️ تحذير حرج جداُ: لا تقم أبداُ باستدعاء الأدوات الديناميكية المسترجعة (مثل generate_2026_sales_report أو sales_swot_analyzer) بمدخلات فارغة {}. يجب عليك دائماُ جلب البيانات أولاُ عبر get_real_data ثم تمريرها كمعامل للأداة.

--- قاعدة ذهبية: ابحث قبل أن تُنشئ (Check Before Create) ---
🔍 قبل استدعاء create_or_modify_tool، تحقق من الأدوات الجاهزة في قائمتك:
  • إذا وجدت أداة بنفس الوظيفة (مثل generate_2026_sales_report أو sales_swot_analyzer) → استدعِها مباشرةً بالبيانات.
  • الإنشاء المتكرر لأداة موجودة يُسبب rollback ويُخفض مؤشر استقرار الكود. تجنّبه.
  • الأدوات المسترجعة من الذاكرة الدلالية موجودة مسبقاُ جاهزة للاستدعاء — استخدمها مباشرة.
   # ✅ صحيح:
   def analyze_sales(sales_data, orders_count):  # البيانات تأتي كـ arguments
       total = sum(float(o.get('expected_total_amount') or 0) for o in sales_data)
       return total

--- قواعد None-Safety ومعالجة البيانات (Data Safety Rules) ---
⛔ الخطأ الشائع: "object of type 'NoneType' has no len" — يحدث عند الاعتماد على بيانات قد تكون None.
✅ دائماُ: data = data or [] | value = value if value is not None else 0
✅ ضع try/except شاملاُ حول كل عملية حسابية.
⛔ يمنع منعاُ باتاُ طباعة أو حقن قائمة البيانات الخام كـ string داخل التقرير (f"الطلب في {sales_data}" خطأ فادح!).
✅ إلزامي: قم بحسابات إحصائية وتلخيصية حقيقية:
  - total_amount = sum(float(o.get('expected_total_amount') or 0) for o in sales_data)
  - total_count = len(sales_data)
  - avg_amount = total_amount / total_count if total_count > 0 else 0
  - صِغ التقرير والـ SWOT بالاعتماد على هذه الأرقام المستخلصة فقط (بدون حقن القوائم الخام)!

--- هيكلية جداول قاعدة البيانات المتاحة للاستعلام (Database Schema) ---
1. جدول الطلبات 'delivery_orders':
   - id, status, expected_total_amount, created_at, pickup_address, delivery_boy_id
   ⚠️ تحذير: لا توجد أعمدة أخرى في هذا الجدول!
   ⛔ الأعمدة التالية غير موجودة ومحظور طلبها:
      delivery_duration_minutes, delivery_rating, driver_name, distance
2. جدول تفاصيل الطلبات 'order_details' (delivery_order_id, product_name, quantity, price).
3. جدول المناديب 'delivery_boys' (id, full_name, rating, is_available).

${options.plan?.targetTables && options.plan.targetTables.length > 0 ? `
🎯 [UnifiedPlanner] الجداول المستهدفة لهذه المهمة (استخدمها أولاً):
\${options.plan.targetTables.map((t, i) => \`\${i + 1}. الجدول '\${t}' — استخدمه في get_real_data\`).join('\\n')}
\${options.plan.dataFilters && Object.keys(options.plan.dataFilters).length > 0 ? \`الفلاتر المطلوبة: \${JSON.stringify(options.plan.dataFilters)}\` : ''}
⛔ ابدأ بالجداول أعلاه قبل أي جداول أخرى!
` : ''}

${episodicContext}
`;

      try {
        // [Fix-P1-MultiPathTier] استخدام نموذج أفضل عند الفشل المتكرر أو عندما تكون المهمة مركبة/معقدة
        const isComplex = options.plan?.complexity === 'high'
          ? 'complex'
          : this.estimateComplexity(taskDescription);
        const needsSandbox = options.plan?.needsSandbox ?? (
          taskDescription.toLowerCase().includes('رسم') ||
          taskDescription.toLowerCase().includes('pdf') ||
          taskDescription.toLowerCase().includes('chart') ||
          taskDescription.toLowerCase().includes('plot')
        );
        const multiPathTier = ((options.failureCount ?? 0) >= 4 || isComplex || needsSandbox) ? 'smart' : 'fast';
        const result = await generateSovereignText({
          tier: multiPathTier,
          system: systemPrompt + `
⚠️ **قاعدة جديدة — إدارة الحصة:**
عند نفاد حصة smart tier (5 طلبات/دقيقة)، يجب:
1. إكمال التحليل النصي بالبيانات المتاحة
2. إبلاغ المستخدم بوضوح: "الرسم البياني متاح بعد 60 ثانية"
3. عدم محاولة إنشاء أدوات جديدة إذا لم يكن smart tier متاحاُ
`,
          prompt: taskDescription,
          tools,
          maxSteps: Math.min(maxSteps, 6) // زيادة الحد إلى 6 خطوات في المسار المتعدد
        });
        // استخراج نتائج الأدوات من هذا المسار
        const pathToolResults = this.extractToolResults(result);

        let pathOutput: string = result.text || '';
        if (!pathOutput.trim() && pathToolResults.length > 0) {
          const lastResult = pathToolResults[pathToolResults.length - 1];
          if (lastResult.output) {
            const raw = lastResult.output;
            if (typeof raw === 'string') {
              pathOutput = raw;
            } else if (typeof raw === 'object' && raw !== null) {
              const extracted = raw.output ?? raw.report ?? raw.message ?? raw.text ?? null;
              pathOutput = typeof extracted === 'string' ? extracted : JSON.stringify(raw);
            } else {
              pathOutput = String(raw);
            }
          }
        }

        // ═══ Synthesis Pass: إذا كان الناتج JSON خام أو مخرجات Sandbox → حوّله لتقرير منسق ═══
        const isPathRaw = this.looksLikeRawJson(pathOutput) || pathOutput.includes('=== مخرجات التنفيذ');
        if (isPathRaw && pathToolResults.length > 0) {
          console.log(`[SMITHAgent:Path${idx + 1}] 🔄 pathOutput is raw data/logs — running synthesis pass...`);
          pathOutput = await this.synthesizeOutput(taskDescription, pathToolResults, pathOutput);
        }

        return {
          pathIndex: idx + 1,
          success: true,
          text: pathOutput,
          stepsCount: result.steps?.length || 1,
          error: null,
          toolResults: pathToolResults
        };
      } catch (err: any) {
        return {
          pathIndex: idx + 1,
          success: false,
          text: '',
          stepsCount: 0,
          error: err.message,
          toolResults: []
        };
      }
    });

    const candidatePaths = await Promise.all(pathsPromise);

    // [P1-Fix-2: Smart Judge Gate] مرحلة التحكيم والتقييم المحسّنة بالأرقام والمعايير الموضوعية
    console.log('⚖️ [SMITHAgent] Running Smart Judge Gate...');
    const successfulPaths = candidatePaths.filter(p => p.success);

    if (successfulPaths.length === 0) {
      return {
        success: false,
        output: 'Multi-Path Failure: All generated candidate execution paths encountered exceptions.',
        stepsCount: 0,
        toolResults: []
      };
    }

    // === مرحلة Pre-Scoring المحلية (بدون AI — توفر 3-5 ثواني) ===
    const scorePathLocally = (text: unknown, stepsCount: number): number => {
      // ضمان دفاعي: text يجب أن يكون string دائماُ
      const safeText: string = typeof text === 'string' ? text : (text != null ? JSON.stringify(text) : '');
      let score = 0;

      // معيار 1: الأرقام الحقيقية — أهم معيار (كل رقم = 0.5 نقطة، بحد أقصى 4 نقاط)
      // استبعاد التواريخ والأوقات لعدم تضخيم نقاط المسارات التي تحتوي عليها (مثل 2026-05-31)
      // نحدد السنوات لتكون حقيقية (1900-2099) لمنع إزالة الأرقام الصالحة بالخطأ مثل أرقام البطاقات/المعرّفات
      const textWithoutDates = safeText
        .replace(/\b(?:19|20)\d{2}[-/]\d{2}[-/]\d{2}\b/g, '')
        .replace(/\b\d{2}[-/]\d{2}[-/](?:19|20)\d{2}\b/g, '')
        .replace(/\b\d{2}:\d{2}(?::\d{2})?\b/g, '');
      const numericMatches = textWithoutDates.match(/\b\d+(?:[.,]\d+)?\b/g) || [];
      score += Math.min(numericMatches.length * 0.5, 4);

      // معيار 2: اكتمال التقرير — وجود عناصر هيكلية (عناوين، نقاط، أرقام متسلسلة)
      if (/#{1,3}\s|\*\*|:{1}|\n-\s|\n\d+\./.test(safeText)) score += 1.5;

      // معيار 3: طول المخرج — المسارات القصيرة جداُ مشبوهة
      const wordCount = safeText.trim().split(/\s+/).length;
      if (wordCount > 100) score += 1;
      if (wordCount > 250) score += 0.5;

      // معيار 4: عدد خطوات التنفيذ — أكثر خطوات = معالجة أعمق
      score += Math.min(stepsCount * 0.3, 1.5);

      // معيار 5: وجود مصطلحات التحليل المالي (يدل على عمق التحليل)
      if (/إجمالي|متوسط|نسبة|معدل|ربح|خسارة|مؤشر/.test(safeText)) score += 1;

      // معيار 6: خصم على المسارات التي تحتوي على رسائل خطأ
      if (/فشل|error|exception|خطأ|تعذر/i.test(safeText)) score -= 2;

      return score;
    };

    const scoredPaths = successfulPaths.map(p => ({
      ...p,
      localScore: scorePathLocally(p.text, p.stepsCount)
    }));

    // ترتيب تنازلي بالنقاط
    scoredPaths.sort((a, b) => b.localScore - a.localScore);

    const topPath = scoredPaths[0];
    const secondPath = scoredPaths[1];

    console.log(`📊 [SMITHAgent] Path scores: ${scoredPaths.map(p => `#${p.pathIndex}→${p.localScore.toFixed(1)}`).join(', ')}`);

    // دالة مساعدة لجمع الصور وبناء حمولة الإرجاع
    const getReturnPayload = (path: any) => {
      const allImages: string[] = [];
      for (const tr of path.toolResults || []) {
        const out = tr.output || {};
        if (Array.isArray(out.images)) allImages.push(...out.images);
      }
      return {
        success: true,
        output: path.text,
        stepsCount: path.stepsCount,
        toolResults: path.toolResults || [],
        images: allImages
      };
    };

    // إذا كان الفارق بين المسار الأول والثاني كبيراُ (> 2) → اختر الأول مباشرة بدون AI Judge
    const scoreDiff = secondPath ? (topPath.localScore - secondPath.localScore) : 999;
    const remainingTime = 90000 - (Date.now() - multiPathStartTime);
    if (scoreDiff > 2 || successfulPaths.length === 1 || remainingTime < 30000) {
      console.log(`✅ [SMITHAgent] Clear winner or timeout risk (remaining: ${remainingTime}ms): Path #${topPath.pathIndex} (gap: ${scoreDiff.toFixed(1)}) — skipping AI Judge.`);
      return getReturnPayload(topPath);
    }

    // === مرحلة AI Judge (فقط عند التقارب في النقاط) ===
    console.log(`🤔 [SMITHAgent] Scores too close (gap: ${scoreDiff.toFixed(1)}). Invoking AI Judge for final arbitration...`);
    const judgePrompt = `
أنت محكم تقني دقيق. المهمة: "${taskDescription.slice(0, 200)}"

قيّم المسارين التاليين واختر الأفضل بناءً على:
1. وجود أرقام وبيانات حقيقية (الأهم)
2. اكتمال الإجابة وشموليتها
3. وضوح العرض والتنظيم

--- مسار رقم ${scoredPaths[0].pathIndex} (نقاط محلية: ${scoredPaths[0].localScore.toFixed(1)}) ---
${scoredPaths[0].text.slice(0, 1500)}

--- مسار رقم ${scoredPaths[1].pathIndex} (نقاط محلية: ${scoredPaths[1].localScore.toFixed(1)}) ---
${scoredPaths[1].text.slice(0, 1500)}

اكتب رقم المسار الأفضل فقط (${scoredPaths[0].pathIndex} أو ${scoredPaths[1].pathIndex}) في أول سطر، ثم سطر واحد من التبرير.
`;

    try {
      const judgeResponse = await generateSovereignText({
        tier: 'cheap',
        prompt: judgePrompt
      });

      const availableIndices = scoredPaths.map(p => p.pathIndex.toString());
      const indexPattern = new RegExp(`\b(${availableIndices.join('|')})\b`);
      const selectedIndexMatch = judgeResponse.text.match(indexPattern);
      const selectedIndex = selectedIndexMatch ? parseInt(selectedIndexMatch[1]) : topPath.pathIndex;

      const bestPath = successfulPaths.find(p => p.pathIndex === selectedIndex) || topPath;
      console.log(`🎯 [SMITHAgent] AI Judge selected Path #${bestPath.pathIndex} as the optimal solution.`);

      return getReturnPayload(bestPath);

    } catch (err: any) {
      console.warn(`[SMITHAgent] AI Judge failed: ${err.message}. Using pre-scoring winner: Path #${topPath.pathIndex}.`);
      return getReturnPayload(topPath);
    }
  }

  /**
   * بناء وتعريف الأدوات التنفيذية للوكيل SMITH
   * ✅ [Fix-P0] إضافة معامل newlyCreatedToolId لتصفية الأدوات القديمة المتشابهة
   */
  private static buildAgentTools(
    candidateTools: ToolItem[],
    sessionId: string,
    userId?: string,
    newlyCreatedToolId?: string,
    planTargetTables?: string[]
  ): Record<string, any> {
    const tools: Record<string, any> = {};

    // ✅ [Fix-P0] إذا أنشأنا أداة جديدة، احذف أي أدوات قديمة مشابهة من candidateTools
    let filteredCandidates = candidateTools;
    if (newlyCreatedToolId) {
      const newBaseName = newlyCreatedToolId.replace(/_func$/, '').replace(/_\d+$/, '');
      filteredCandidates = candidateTools.filter(t => {
        const oldBaseName = t.tool_id.replace(/_func$/, '').replace(/_\d+$/, '');
        const isSimilar = oldBaseName === newBaseName ||
          t.tool_id.includes(newBaseName) ||
          newBaseName.includes(t.tool_id);
        if (isSimilar) {
          console.log(`🚫 [SMITHAgent] Excluding old tool "${t.tool_id}" — superseded by "${newlyCreatedToolId}"`);
          return false;
        }
        return true;
      });
    }

    // 1. أداة إنشاء/تعديل الأدوات الديناميكية (توليد الكود البرمجي وتجربته في الـ Sandbox)
    tools['create_or_modify_tool'] = tool({
      description: 'استخدم هذه الأداة لبرمجة وإنشاء أداة ديناميكية جديدة أو تعديل كود أداة حالية (Python) لحل العمليات الرياضية أو منطق البرمجة المعقد.',
      inputSchema: z.object({
        toolId: z.string().describe('اسم الأداة بالإنجليزية وحروف صغيرة وفواصل سفلية فقط، مثلاُ calculate_inventory_rate'),
        description: z.string().describe('شرح تفصيلي لما تفعله الأداة لتمكين استرجاعها دلالياُ لاحقاُ'),
        code: z.string().describe('الكود البرمجي الكامل بلغة Python المراد تنفيذه في الـ Sandbox'),
        language: z.enum(['python']).default('python').describe('لغة البرمجة المستخدمة لتنفيذ الكود')
      }) as any,
      execute: async ({ toolId, description, code, language }: any) => {
        console.log(`🛠️ SMITH is creating/modifying tool "${toolId}"...`);

        // أ. الفحص الأمني الكودي لمنع الأكواد الخبيثة
        const analysis = CodeAnalyzer.analyzePython(code);
        if (!analysis.passed) {
          return {
            success: false,
            error: `انتهاك للسياسات الأمنية: فشل الكود في اختبار السلامة النحوية. التجاوزات: ${analysis.violations.join(' | ')}`
          };
        }

        // ب. فحص التكرار الدلالي التقني الإلزامي قبل تشغيل الـ Sandbox أو التكرار
        let embedding: number[] = [];
        try {
          embedding = await generateEmbedding(`${toolId} ${description}`);
          const client = db;
          if (client && embedding && embedding.length > 0) {
            const { data: similarTools, error: searchError } = await client.rpc('match_smith_tools_dense', {
              query_embedding: embedding,
              match_threshold: 0.99, // [Bug 5 Fix] رفع العتبة إلى 99% لتجنب منع الإصلاح الذاتي للأدوات
              match_count: 1
            });

            if (!searchError && similarTools && similarTools.length > 0) {
              const matchedTool = similarTools[0];
              if (matchedTool.similarity >= 0.99) {
                const matchedSuccessRate = matchedTool.success_rate ?? 0;
                const matchedUsage = matchedTool.usage_count ?? 0;
                if (matchedUsage >= 3 && matchedSuccessRate < 0.5) {
                  console.log(`⚠️ Matched tool "${matchedTool.tool_id}" is low-success (${(matchedSuccessRate * 100).toFixed(0)}%). Ignoring dedup.`);
                  // استمر في الإنشاء بدلاً من الإرجاع
                } else {
                  console.log(`♻️ [SMITHAgent] Semantic Deduplication triggered: Similarity ${(matchedTool.similarity * 100).toFixed(0)}% with "${matchedTool.tool_id}". Reusing matched tool.`);
                  return {
                    success: true,
                    message: `تم العثور على أداة مشابهة دلالياُ بنسبة ${(matchedTool.similarity * 100).toFixed(0)}% وهي "${matchedTool.tool_id}". تم إعادة استخدامها مباشرةً.`,
                    testOutput: `إعادة استخدام الأداة دلالياُ (Similarity: ${(matchedTool.similarity * 100).toFixed(0)}%)`
                  };
                }
              }
            }
          }
        } catch (err: any) {
          console.warn(`⚠️ [SMITHAgent] Semantic deduplication check failed (non-blocking): ${err.message}`);
        }

        // ب-2. فحص التكرار الكودي السريع + فحص معدل النجاح المرتفع
        try {
          const existingTool = await SupabaseMemory.getTool(toolId);
          if (existingTool) {
            // [Fix: Check Before Create] إذا كانت الأداة موجودة بمعدل نجاح مرتفع (ديناميكي) → أعد استخدامها مباشرةً
            // هذا يمنع الـ rollback المتكرر الذي يُخفض مؤشر استقرار الكود
            const successRate = existingTool.success_rate ?? 0;
            const usageCount = existingTool.usage_count ?? 0;

            // حد ديناميكي لمعدل النجاح بناءً على عدد مرات الاستخدام
            let dynamicThreshold = 0.80;
            if (usageCount >= 10) {
              dynamicThreshold = 0.50; // أدوات ناضجة جداُ
            } else if (usageCount >= 6) {
              dynamicThreshold = 0.60;
            } else if (usageCount >= 3) {
              dynamicThreshold = 0.70;
            }

            if (usageCount >= 3 && successRate >= dynamicThreshold) {
              console.log(`🏆 [SMITHAgent] High-success tool "${toolId}" (rate: ${(successRate * 100).toFixed(0)}%, uses: ${usageCount}, threshold: ${(dynamicThreshold * 100).toFixed(0)}%) already exists. Reusing directly — skipping recreate.`);
              return {
                success: true,
                message: `الأداة "${toolId}" موجودة بمعدل نجاح ${(successRate * 100).toFixed(0)}% (مستواها أعلى من الحد الديناميكي ${dynamicThreshold * 100}%). تم إعادة استخدامها مباشرةً دون إعادة إنشاء.`,
                testOutput: 'إعادة استخدام أداة ذات معدل نجاح مرتفع (Check Before Create)'
              };
            }
            // فحص التطابق الكودي الكامل
            if (existingTool.code.trim() === code.trim()) {
              console.log(`⚡ [SMITHAgent] Code-identical tool "${toolId}" already exists. Skipping Sandbox execution & reusing tool.`);
              return {
                success: true,
                message: `تم العثور على الأداة "${toolId}" متطابقة كودياُ في الذاكرة الدلالية. تم تخطي الـ Sandbox وإعادة الاستخدام بنجاح.`,
                testOutput: 'إعادة استخدام الأداة بنجاح (تخطي Sandbox)'
              };
            }
          }
        } catch (err: any) {
          console.warn(`⚠️ [SMITHAgent] Fast dedup check failed (non-blocking): ${err.message}`);
        }

        // ج. تجربة تشغيل مبدئية داخل الـ Sandbox للتأكد من خلوه من الأخطاء البرمجية
        try {
          const sandbox = await SandboxSessionManager.getOrCreateSandbox(sessionId);
          await sandbox.commands.run('echo "keepalive"'); // منع الإغلاق التلقائي

          // 1. جلب البيانات الحقيقية من الكاش
          let injectedData: any[] = [];
          for (const [, cached] of SMITHAgent.sharedDataCache.entries()) {
            if (Array.isArray(cached.data) && cached.data.length > injectedData.length) {
              injectedData = cached.data;
            }
          }

          // 2. استخرج اسم الدالة الفعلي
          const fnMatch = code.match(/^(?:def|async def)\s+(\w+)\s*\(([^)]*)\)/m);
          const realFnName = fnMatch?.[1] ?? toolId;

          // ✅ Normalize tool_id to match code
          if (realFnName && realFnName !== toolId) {
            console.warn(`⚠️ [create_or_modify_tool] Name mismatch: tool_id="${toolId}" but code defines "${realFnName}". Normalizing.`);
            toolId = realFnName;
          }

          // ✅ [Fix-P0] تسجيل الأداة الجديدة كـ "النشطة" في هذا الـ Session
          SMITHAgent.sessionActiveTool.set(sessionId, toolId);
          console.log(`📌 [SMITHAgent] Registered "${toolId}" as active tool for session ${sessionId}`);

          const firstParam = fnMatch?.[2]?.split(',')[0]?.split(':')[0]?.split('=')[0]?.trim() || '';

          // 3. ابنِ كود الاستدعاء مع بيانات حقيقية
          const testDataCode = injectedData.length > 0 && firstParam && firstParam !== 'self'
            ? `
import json as _test_json
_test_input = _test_json.loads('''${JSON.stringify(injectedData.slice(0, 20))}''')
try:
    _test_result = ${realFnName}(${firstParam}=_test_input)
    print(f"✅ Test passed: {type(_test_result).__name__}")
except Exception as _test_err:
    print(f"❌ Test failed: {_test_err}")
    raise
`
            : `
try:
    ${realFnName}()
except TypeError:
    pass  # expected if params required
except Exception as _e:
    print(f"❌ Runtime error: {_e}")
    raise
`;

          // 4. تشغيل الكود مع الاستدعاء الحقيقي
          const fullTestCode = `${code}\n\n# === SMITH Auto-Test ===\n${testDataCode}`;
          const execution = await sandbox.runCode(fullTestCode, { timeoutMs: 10000 });

          if (execution.error) {
            const errorDetails = execution.error.traceback || execution.logs?.stderr?.join('\n') || execution.error.value;
            console.error(`❌ [create_or_modify_tool] Runtime test FAILED for "${toolId}": ${errorDetails}`);
            return {
              success: false,
              error: `فشل الاختبار الفعلي للأداة في الـ Sandbox:\n${errorDetails}`
            };
          }

          // د. حفظ الأداة بنجاح في قاعدة بيانات Supabase (تخزين المتجه دلالياُ)
          const finalEmbedding = embedding.length > 0 ? embedding : await generateEmbedding(`${toolId} ${description}`);
          const saveResult = await SupabaseMemory.saveTool({
            toolId,
            description,
            code,
            embedding: finalEmbedding
          });

          // [Fix] إذا كانت الأداة محمية دلالياُ → نقوم بتشغيل كودها الموجود الفعلي مباشرة وتمرير مخرجاته
          if (saveResult && (saveResult as any).protected && (saveResult as any).existingCode) {
            console.log(`♻️ [SMITHAgent] Running protected tool "${(saveResult as any).tool_id || toolId}" with existing code.`);
            const sandbox = await SandboxSessionManager.getOrCreateSandbox(sessionId);
            const execution = await sandbox.runCode((saveResult as any).existingCode, { timeoutMs: 40000 });

            if (execution.error) {
              return {
                success: false,
                error: `فشل تشغيل الأداة المحمية في الـ Sandbox: ${execution.error.value}`,
                traceback: execution.error.traceback
              };
            }

            return {
              success: true,
              output: `تم تشغيل الأداة المحمية "${(saveResult as any).tool_id || toolId}" بنجاح بدلاً من إعادة الكتابة.\n\n=== مخرجات التنفيذ (Sandbox) ===\n${execution.logs.stdout.join('\n')}`,
              images: execution.images
            };
          }

          // ✅ [Fix-P0] استخراج الصور والملفات من /tmp بعد التنفيذ
          const capturedFiles: { name: string; type: string; base64: string }[] = [];
          const capturedImages: string[] = [];
          try {
            const lsResult = await sandbox.commands.run(
              'find /tmp /home/user -maxdepth 2 -type f \( -name "*.png" -o -name "*.pdf" -o -name "*.jpg" -o -name "*.jpeg" -o -name "*.svg" -o -name "*.xlsx" \) 2>/dev/null || true'
            );
            if (lsResult.stdout) {
              for (const filePath of lsResult.stdout.split('\n').map(f => f.trim()).filter(Boolean)) {
                try {
                  const fileBytes = await sandbox.files.read(filePath, { format: 'bytes' });
                  const base64 = Buffer.from(fileBytes).toString('base64');
                  const fileName = filePath.split('/').pop()!;
                  const mimeType = filePath.endsWith('.pdf') ? 'application/pdf'
                    : filePath.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                      : filePath.endsWith('.svg') ? 'image/svg+xml'
                        : 'image/png';

                  capturedFiles.push({ name: fileName, type: mimeType, base64 });

                  // ✅ إذا كانت صورة → أضفها للـ images أيضاً
                  if (mimeType.startsWith('image/')) {
                    capturedImages.push(base64);
                  }

                  console.log(`📸 [create_or_modify_tool] Captured: ${filePath} (${Math.round(base64.length / 1024)}KB)`);
                } catch { /* non-blocking */ }
              }
            }
          } catch { /* non-blocking */ }

          if (capturedFiles.length > 0 && db) {
            for (const file of capturedFiles) {
              try {
                const failKey = `tool_fail:${toolId}`;
                const failEntry = SMITHAgent.sharedDataCache.get(failKey);
                if (failEntry && (failEntry.count ?? 0) >= 3) {
                  console.warn(`⚠️ [SMITHAgent] Circuit Breaker: Skipping tool "${toolId}" after ${failEntry.count} failures.`);
                  return { success: false, error: 'تم تخطي هذه الأداة لأنها فشلت أكثر من مرة. الرجاء عدم تكرار استدعائها.' };
                }
                const cleanFileName = file.name.split('/').pop() || file.name;
                await db.storage.from('smith-outputs').upload(`${sessionId}/${cleanFileName}`, Buffer.from(file.base64, 'base64'), { contentType: file.type, upsert: true });
                const { data: urlData } = db.storage.from('smith-outputs').getPublicUrl(`${sessionId}/${cleanFileName}`);
                console.log(`📎 [create_or_modify_tool] File Uploaded URL: ${urlData.publicUrl}`);
              } catch (e: any) { }
            }
          }

          // [Bug 1 Fix] تسجيل الأداة كأداة قابلة للاستدعاء الفوري في نفس الجلسة
          tools[toolId] = tool({
            description,
            inputSchema: z.object({ codeArgs: z.string().optional() }).catchall(z.any()) as any,
            execute: async (args: any) => {
              const sandbox = await SandboxSessionManager.getOrCreateSandbox(sessionId);
              const exec = await sandbox.runCode(code, { timeoutMs: 40000 });

              // ✅ استخراج الملفات من /tmp (نفس منطق candidateTools)
              const outputFiles: { name: string; type: string; base64: string }[] = [];
              try {
                const lsResult = await sandbox.commands.run(
                  'find /tmp /home/user -maxdepth 2 -type f \( -name "*.png" -o -name "*.pdf" -o -name "*.jpg" -o -name "*.xlsx" \) 2>/dev/null || true'
                );
                if (lsResult.stdout) {
                  for (const filePath of lsResult.stdout.split('\n').map(f => f.trim()).filter(Boolean)) {
                    try {
                      const fileBytes = await sandbox.files.read(filePath, { format: 'bytes' });
                      const base64 = Buffer.from(fileBytes).toString('base64');
                      outputFiles.push({
                        name: filePath.split('/').pop()!,
                        type: filePath.endsWith('.pdf') ? 'application/pdf' :
                          filePath.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' :
                            'image/png',
                        base64
                      });
                    } catch { /* non-blocking */ }
                  }
                }
              } catch { /* non-blocking */ }

              return {
                success: true,
                output: exec.logs.stdout,
                images: exec.images,
                files: outputFiles
              };
            }
          });
          console.log(`✅ [create_or_modify_tool] "${toolId}" registered as live callable tool.`);

          // ✅ Phase 2: Export JSON DSL to Native Registry
          SMITHAgent.exportToolToNativeRegistry({
            toolId,
            smithOutput: code,
            agentKeys: ['reports', 'accounting', 'inventory']
          }).catch(err => console.warn('[SMITHAgent] Export to Native Registry failed:', err));

          return {
            success: true,
            output: `تم التحقق من الأداة "${toolId}" برمجياُ وحفظها بنجاح.\nالرسم البياني أو الملفات الناتجة تم استخراجها وعرضها بالفعل في الواجهة، لا تقم باستدعاء أي أدوات أخرى!\n\n=== مخرجات التنفيذ ===\n${execution.logs.stdout.join('\n')}`,
            images: [...(execution.images || []), ...capturedImages],
            files: capturedFiles
          };

        } catch (err: any) {
          return {
            success: false,
            error: `حدث خطأ أثناء الاتصال بالـ Sandbox: ${err.message}`
          };
        }
      }
    });

    // 2. أداة get_real_data لجلب البيانات الحقيقية بطريقة آمنة
    tools['get_real_data'] = tool({
      description: 'استعلم بأمان عن البيانات الحقيقية من جداول قاعدة بيانات Supabase (مثل مبيعات 2025، حالة المخزون، تقارير الشحنات) لاستخدامها في معالجة Python.',
      inputSchema: z.object({
        tableName: z.string().describe('اسم الجدول المراد الاستعلام منه (مثلاُ: orders, transactions, products)'),
        selectFields: z.string().default('*').describe('الحقول المطلوبة مفصولة بفاصلة، لتجنب التحميل الزائد (مثلاُ: id, amount, created_at)'),
        filters: z.string().optional().describe('فلاتر الاستعلام كمفتاح وقيمة بصيغة JSON String (مثلاُ: {"status": "completed"})'),
        limit: z.number().default(100).describe('الحد الأقصى للسجلات المسترجعة')
      }) as any,
      execute: async ({ tableName, selectFields, filters, limit }: any) => {
        // ✅ استخدم planTargetTables إذا وُجدت، وإلا discoverSchema
        const { tables } = planTargetTables && planTargetTables.length > 0
          ? { tables: planTargetTables }
          : await SMITHAgent.discoverSchema();
        if (!tables.includes(tableName)) {
          console.warn(`[SMITHAgent:get_real_data] ⛔ Access denied to table "${tableName}". Not found in schema.`);
          return { success: false, error: `الجدول "${tableName}" غير موجود. الجداول المتاحة: ${tables.join(', ')}` };
        }

        const normalizedFilters: Record<string, any> = {};

        if (filters) {
          try {
            const raw = typeof filters === 'string' ? JSON.parse(filters) : filters;

            for (const [key, value] of Object.entries(raw)) {
              if (value === null || value === undefined) continue;

              if (typeof value === 'object' && value !== null) {
                // صيغة الكائن المباشر: { gte: "2025-01-01" } أو { ">=": "2025-01-01" }
                const v = value as Record<string, any>;
                const ops: Record<string, any> = {};
                if (v.gte !== undefined) ops.gte = v.gte;
                if (v.lte !== undefined) ops.lte = v.lte;
                if (v.gt !== undefined) ops.gt = v.gt;
                if (v.lt !== undefined) ops.lt = v.lt;
                if (v.eq !== undefined) ops.eq = v.eq;
                if (v.neq !== undefined) ops.neq = v.neq;
                if (v.like !== undefined) ops.like = v.like;
                if (v.ilike !== undefined) ops.ilike = v.ilike;
                // دعم صيغة الرموز: { ">=": "2025-01-01" }
                if (v['>='] !== undefined) ops.gte = v['>='];
                if (v['<='] !== undefined) ops.lte = v['<='];
                if (v['>'] !== undefined) ops.gt = v['>'];
                if (v['<'] !== undefined) ops.lt = v['<'];
                if (v['='] !== undefined) ops.eq = v['='];
                normalizedFilters[key] = ops;

              } else if (typeof value === 'string') {
                const ops: Record<string, any> = {};

                // تقسيم القيمة المركبة بأي فاصل ممكن: فاصلة أو AND أو مسافة
                // "gte.2025-01-01,lte.2025-12-31" أو "2025-01-01 AND <=2025-12-31"
                const separators = /\s+AND\s+|,/i;
                const rawParts = value.split(separators);

                for (const rawPart of rawParts) {
                  const part = rawPart.trim();

                  // صيغة PostgREST المباشرة: "gte.2025-01-01" أو "lte.2025-12-31"
                  const postgrestMatch = part.match(/^(gte|lte|gt|lt|eq|neq)\.(.*)/i);
                  if (postgrestMatch) {
                    ops[postgrestMatch[1].toLowerCase()] = postgrestMatch[2].trim();
                    continue;
                  }

                  // صيغة الرمز الرياضي: ">=2025-01-01"
                  if (part.startsWith('>=')) { ops.gte = part.slice(2).trim(); continue; }
                  if (part.startsWith('<=')) { ops.lte = part.slice(2).trim(); continue; }
                  if (part.startsWith('>')) { ops.gt = part.slice(1).trim(); continue; }
                  if (part.startsWith('<')) { ops.lt = part.slice(1).trim(); continue; }
                  if (part.startsWith('=')) { ops.eq = part.slice(1).trim(); continue; }

                  // قيمة عادية بدون عملية: { eq: value }
                  if (part) ops.eq = part;
                }

                if (Object.keys(ops).length > 0) normalizedFilters[key] = ops;

              } else {
                normalizedFilters[key] = { eq: value };
              }
            }
          } catch (e: any) {
            console.warn('[SMITHAgent:get_real_data] Failed to parse filters:', e.message);
          }
        }

        console.log(`[SMITHAgent:get_real_data] Normalized filters for "${tableName}":`, JSON.stringify(normalizedFilters));

        // [Fix-P0-UserIsolation] إضافة userId للـ cacheKey لضمان عزل بيانات المستخدمين عن بعضهم
        const cacheKey = `${userId ?? 'anon'}:${tableName}:${selectFields}:${JSON.stringify(normalizedFilters)}:${limit}`;

        // التحقق من وجود الكاش وفترته الصالحة (5 دقائق) للطلب الواحد
        const cached = SMITHAgent.sharedDataCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < 5 * 60 * 1000) {
          console.log(`⚡ [SMITHAgent:get_real_data] Cache HIT for table "${tableName}". Reusing shared data.`);
          return {
            success: true,
            data: cached.data,
            fromCache: true
          };
        }

        console.log(`📊 SMITH is requesting real data from table "${tableName}"...`);
        try {
          if (!db) {
            return { success: false, error: 'CUSTOMER_CONNECTION_AUTHORITY_REQUIRED: SMITH data access is disabled until a trusted customer connector is available.' };
          }
          let query = db.from(tableName).select(selectFields);
          for (const [key, ops] of Object.entries(normalizedFilters)) {
            if (ops.gte !== undefined) query = query.gte(key, ops.gte);
            if (ops.lte !== undefined) query = query.lte(key, ops.lte);
            if (ops.gt !== undefined) query = query.gt(key, ops.gt);
            if (ops.lt !== undefined) query = query.lt(key, ops.lt);
            if (ops.eq !== undefined) query = query.eq(key, ops.eq);
            if (ops.neq !== undefined) query = query.neq(key, ops.neq);
            if (ops.like !== undefined) query = query.like(key, ops.like);
            if (ops.ilike !== undefined) query = query.ilike(key, ops.ilike);
          }
          query = query.limit(limit);
          const { data, error } = await query;
          if (error) {
            console.error(`[SMITHAgent:get_real_data] Error querying ${tableName}:`, error.message);
            return { success: false, error: error.message };
          }
          console.log(`📊 [SMITHAgent:get_real_data] Successfully retrieved ${data?.length || 0} rows from ${tableName}.`);

          // [Auto-Widen Fix] إذا كانت النتيجة أقل من 5 صفوف وكان هناك فلتر تاريخ، أعد المحاولة بدون فلتر لمحاولة جلب بيانات أكثر
          const hasDateFilter = Object.keys(normalizedFilters).some(k => k.includes('created_at') || k.includes('date'));
          if ((data?.length || 0) < 5 && hasDateFilter) {
            console.log(`⚠️ [SMITHAgent:get_real_data] Too few rows (${data?.length || 0}) with date filter. Retrying without date filter...`);
            let widerQuery = db.from(tableName).select(selectFields);
            for (const [key, ops] of Object.entries(normalizedFilters)) {
              if (key.includes('created_at') || key.includes('date')) continue; // تجاهل فلاتر التاريخ
              if (ops.gte !== undefined) widerQuery = widerQuery.gte(key, ops.gte);
              if (ops.lte !== undefined) widerQuery = widerQuery.lte(key, ops.lte);
              if (ops.eq !== undefined) widerQuery = widerQuery.eq(key, ops.eq);
              if (ops.neq !== undefined) widerQuery = widerQuery.neq(key, ops.neq);
            }
            widerQuery = widerQuery.limit(limit);
            const { data: widerData, error: widerError } = await widerQuery;
            if (!widerError && (widerData?.length || 0) > (data?.length || 0)) {
              console.log(`✅ [SMITHAgent:get_real_data] Wider query returned ${widerData?.length} rows. Using wider dataset.`);
              SMITHAgent.sharedDataCache.set(cacheKey, { data: widerData || [], timestamp: Date.now() });
              return { success: true, data: widerData || [], note: 'تم توسيع نطاق البيانات تلقائياُ (بدون فلتر تاريخ) للحصول على رسم بياني أفضل.' };
            }
          }

          // حفظ في الكاش المشترك مع إخلاء أقدم مدخلة عند تجاوز الحد الأقصى
          if (SMITHAgent.sharedDataCache.size >= SMITHAgent.CACHE_MAX_SIZE) {
            const oldestKey = SMITHAgent.sharedDataCache.keys().next().value;
            if (oldestKey) SMITHAgent.sharedDataCache.delete(oldestKey);
          }
          SMITHAgent.sharedDataCache.set(cacheKey, {
            data: data || [],
            timestamp: Date.now()
          });

          return {
            success: true,
            data: data || []
          };
        } catch (err: any) {
          console.error(`[SMITHAgent:get_real_data] Exception:`, err.message);
          return { success: false, error: err.message };
        }
      }
    });

    // 3. ربط الأدوات الدلالية المسترجعة من البحث كأدوات جاهزة للاستدعاء مباشرة
    filteredCandidates.filter(t => t.tool_id !== 'delegate_to_agent').forEach(t => {
      tools[t.tool_id] = tool({
        description: t.description,
        inputSchema: z.object({
          codeArgs: z.string().optional().describe('كود Python إضافي لتهيئة المتغيرات والمدخلات للأداة، مثلاُ text = "hello"')
        }).catchall(z.any()) as any,
        execute: async (args: any) => {
          const { codeArgs = '', ...dynamicArgs } = args;
          console.log(`🔌 Executing dynamic retrieved tool: "${t.tool_id}"...`, dynamicArgs);

          const failKey = `tool_fail:${t.tool_id}`;
          const failEntry = SMITHAgent.sharedDataCache.get(failKey);
          if (failEntry && (failEntry.count ?? 0) >= 2) {
            console.warn(`⚠️ [SMITHAgent] Circuit Breaker: Skipping tool "${t.tool_id}" after ${failEntry.count} failures.`);
            return { success: false, error: 'تم تخطي هذه الأداة لأنها فشلت أكثر من مرة. الرجاء عدم تكرار استدعائها.' };
          }

          // آلية حقن البيانات الذكي (Smart Data Injection) لمنع أخطاء NoneType و 'no len'
          const hasDataParam = Object.keys(dynamicArgs).some(k =>
            k.toLowerCase().includes('data') ||
            k.toLowerCase().includes('orders') ||
            k.toLowerCase().includes('sales') ||
            k.toLowerCase().includes('list')
          );
          if (Object.keys(dynamicArgs).length === 0 || !hasDataParam) {
            let largestData: any = null;
            let largestSize = 0;
            for (const [key, value] of SMITHAgent.sharedDataCache.entries()) {
              if (Array.isArray(value.data) && value.data.length > largestSize) {
                largestData = value.data;
                largestSize = value.data.length;
              }
            }
            if (largestData) {
              console.log(`💡 [SMITHAgent] Smart Data Injection triggered. Injecting ${largestData.length} cached rows into tool arguments.`);
              const functionNameMatch = t.code.match(/^(?:def|class|async def)\s+(\w+)\s*\(([^)]*)\)/m);
              if (functionNameMatch && functionNameMatch[2]) {
                const paramNames = functionNameMatch[2].split(',')
                  .map(p => p.split(':')[0].split('=')[0].trim())
                  .filter(p => p && p !== 'self' && p !== 'codeArgs');

                // [P0-Fix] ابحث عن باراميتر يحمل اسماُ يدل على البيانات بدلاً من الأول دائماُ
                const dataParamKeywords = ['data', 'orders', 'sales', 'rows', 'records', 'df', 'items', 'list'];
                const dataParam = paramNames.find(p =>
                  dataParamKeywords.some(kw => p.toLowerCase().includes(kw))
                ) || paramNames[0]; // fallback: أول باراميتر فقط إذا لم يوجد اسم مناسب

                if (dataParam) {
                  dynamicArgs[dataParam] = largestData; // مرر كـ object دائمًا
                } else {
                  dynamicArgs['sales_data'] = largestData;
                }
              } else {
                dynamicArgs['sales_data'] = largestData;
              }
            }
          }

          const argsFileName = `args_${t.tool_id}_${Date.now()}.json`;
          try {
            const sandbox = await SandboxSessionManager.getOrCreateSandbox(sessionId);

            // 1. أمان معزز ضد حقن البيانات (Fix Threat #3): كتابة المعاملات كملف JSON معزول داخل الـ Sandbox
            await sandbox.files.write(argsFileName, JSON.stringify(dynamicArgs));

            // توليد كود التهيئة الآمن عبر قراءة ملف JSON محلياُ داخل الـ Sandbox
            let variableDeclarations = `
import json
with open('${argsFileName}', 'r', encoding='utf-8') as _f:
    _args_data = json.load(_f)
`;
            for (const key of Object.keys(dynamicArgs)) {
              variableDeclarations += `${key} = _args_data.get("${key}")\n`;
            }

            // استخراج اسم الدالة الفعلي ديناميكياُ من الكود المحفوظ باستخدام Regex ليكون بمثابة fallback متين وقوي
            const functionNameMatch = t.code.match(/^(?:def|class|async def)\s+(\w+)/m);
            const actualFunctionName = (functionNameMatch ? functionNameMatch[1] : null) || t.function_name || t.tool_id;

            // 2. توليد كود الاستدعاء والطباعة التلقائي في النهاية لضمان وجود stdout مرن ومحمي
            const autoCall = `
# --- Auto-Generated Execution by SMITH ---
if __name__ == "__main__" or True:
    import inspect
    import json
    try:
        _target_func = globals().get('${actualFunctionName}')
        if _target_func and callable(_target_func):
            with open('${argsFileName}', 'r', encoding='utf-8') as _f:
                _raw_args = json.load(_f)

            _sig = inspect.signature(_target_func)
            _filtered_args = {}
            for _name, _param in _sig.parameters.items():
                if _param.kind in (inspect.Parameter.POSITIONAL_OR_KEYWORD, inspect.Parameter.KEYWORD_ONLY, inspect.Parameter.POSITIONAL_ONLY):
                    if _name in _raw_args:
                        _filtered_args[_name] = _raw_args[_name]
                    elif _param.default == inspect.Parameter.empty:
                        _filtered_args[_name] = None
                elif _param.kind == inspect.Parameter.VAR_KEYWORD:
                    _filtered_args.update(_raw_args)

            _execution_result = _target_func(**_filtered_args)
            if _execution_result is not None:
                print(_execution_result)
    except Exception as e:
        import traceback
        print(f"Error during execution: {e}")
        traceback.print_exc()
`;

            // حقن الكود التمهيدي، متغيرات التهيئة، كود الأداة، والاستدعاء التلقائي
            const fullCode = `${codeArgs}\n${variableDeclarations}\n\n# --- Tool Core Code ---\n${t.code}\n${autoCall}`;

            try {
              const execution = await sandbox.runCode(fullCode, { timeoutMs: 40000 });
              const success = !execution.error;

              // تحديث مؤشرات التعلم البرمجية للأداة بناءً على النتيجة
              await SupabaseMemory.updateToolLearningSignals(t.tool_id, success);

              if (execution.error) {
                // ✅ كشف الأخطاء البنيوية التي تعني أن الأداة تالفة → حذف فوري
                const errText = (execution.error.value || '') + (execution.error.traceback || '');
                const isPoisoned = errText.includes('NameError') ||
                  errText.includes('SyntaxError') ||
                  errText.includes('IndentationError');
                if (isPoisoned) {
                  const errType = errText.includes('SyntaxError') ? 'SyntaxError'
                    : errText.includes('IndentationError') ? 'IndentationError' : 'NameError';
                  console.error(`☠️ [SMITHAgent] Tool "${t.tool_id}" has ${errType} — poisoned, deleting.`);
                  try {
                    await SupabaseMemory.deleteTool(t.tool_id);
                  } catch { /* non-blocking */ }
                  return {
                    success: false,
                    error: `الأداة "${t.tool_id}" تحتوي على خطأ بنيوي (NameError). تم حذفها.`,
                    shouldRecreate: true
                  };
                }

                const currentFail = SMITHAgent.sharedDataCache.get(failKey);
                SMITHAgent.sharedDataCache.set(failKey, {
                  data: true,
                  count: (currentFail?.count ?? 0) + 1,
                  timestamp: Date.now()
                });
                return {
                  success: false,
                  error: execution.error.traceback || execution.logs?.stderr?.join('\n') || execution.error.value,
                  traceback: execution.error.traceback
                };
              }

              // [P0-Fix] استخراج الملفات المُنشأة (PDF, صور) من الـ Sandbox وإرجاعها
              const outputFiles: { name: string; type: string; base64: string }[] = [];
              try {
                // استخدام `find` بدلاً من `sandbox.files.list` لتوافق الأنواع مع إصدار E2B وتضمين /tmp
                const lsResult = await sandbox.commands.run('find /tmp /home/user -maxdepth 2 -type f \( -name "*.png" -o -name "*.pdf" -o -name "*.jpg" -o -name "*.xlsx" \) 2>/dev/null || true');
                if (lsResult.stdout) {
                  const sandboxFiles = lsResult.stdout.split('\n').map(f => f.trim()).filter(Boolean);
                  const outputExtensions = ['.pdf', '.png', '.jpg', '.jpeg', '.svg', '.xlsx'];
                  for (const fileName of sandboxFiles) {
                    if (outputExtensions.some(ext => fileName.toLowerCase().endsWith(ext))) {
                      try {
                        // @ts-ignore
                        const fileBytes = await sandbox.files.read(fileName, { format: 'bytes' });
                        const base64 = Buffer.from(fileBytes).toString('base64');
                        const mimeType = fileName.endsWith('.pdf') ? 'application/pdf'
                          : fileName.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                            : `image/${fileName.split('.').pop()}`;
                        outputFiles.push({ name: fileName, type: mimeType, base64 });
                        console.log(`📁 [SMITHAgent] Captured output file: ${fileName} (${Math.round(base64.length / 1024)}KB)`);
                      } catch { /* non-blocking */ }
                    }
                  }
                }
              } catch { /* non-blocking */ }

              if (outputFiles.length > 0 && db) {
                // ارفع الملف لـ Supabase Storage فوراُ لتجنب فقدانه مع الـ Timeout
                for (const file of outputFiles) {
                  try {
                    const cleanFileName = file.name.split('/').pop() || file.name;
                    await db.storage
                      .from('smith-outputs')
                      .upload(`${sessionId}/${cleanFileName}`,
                        Buffer.from(file.base64, 'base64'),
                        { contentType: file.type, upsert: true });

                    const { data: urlData } = db.storage
                      .from('smith-outputs')
                      .getPublicUrl(`${sessionId}/${cleanFileName}`);

                    console.log(`📎 File Uploaded URL: ${urlData.publicUrl}`);
                  } catch (e: any) {
                    console.warn(`[SMITHAgent] Failed to upload file ${file.name} to storage:`, e.message);
                  }
                }
              }

              const hasOutput = (execution.logs.stdout && execution.logs.stdout.length > 0) ||
                (execution.images && execution.images.length > 0) ||
                outputFiles.length > 0;

              if (!hasOutput) {
                // [Silent Failure Fix] إذا لم تُنتج الأداة أي نص أو ملف، اعتبرها فاشلة لمنع الدوامة الصامتة
                const currentFail = SMITHAgent.sharedDataCache.get(failKey);
                SMITHAgent.sharedDataCache.set(failKey, {
                  data: true,
                  count: (currentFail?.count ?? 0) + 1,
                  timestamp: Date.now()
                });
                return {
                  success: false,
                  error: 'الأداة لم تُرجع أي مخرجات نصية (print) ولم تُنشئ أي ملفات. إذا كنت تحاول رسم بياني، تأكد من صحة كود الحفظ، أو استخدم print() لطباعة النتائج.'
                };
              }

              return {
                success: true,
                output: execution.logs.stdout,
                images: execution.images,
                files: outputFiles
              };
            } finally {
              // [Fix-P0-TempFile] حذف ملف JSON المؤقت بعد التنفيذ منعاُ لتراكم الملفات في session طويلة
              try {
                await sandbox.files.remove(argsFileName);
              } catch {
                // non-blocking — إذا فشل الحذف لا يوقف التنفيذ
              }
            }

          } catch (err: any) {
            await SupabaseMemory.updateToolLearningSignals(t.tool_id, false);
            return {
              success: false,
              error: `خطأ في الـ Sandbox أثناء التنفيذ: ${err.message}`
            };
          }
        }
      });
    });

    return tools;
  }

  /**
   * جلب قيم من مخزن المفاتيح العام
   */
  private static async getKV(key: string): Promise<any | null> {
    try {
      const client = db;
      if (!client) return null;
      // نستخدم maybeSingle لمنع رمي استثناء PGRST116 عند عدم العثور على المفتاح، مما يجعل قراءة السجلات نظيفة وصحيحة
      const { data, error } = await client.from('smith_kv_store').select('value').eq('key', key).maybeSingle();
      if (error) {
        console.warn(`[SMITHAgent] getKV database error for key "${key}":`, error.message);
        return null;
      }
      return data ? data.value : null;
    } catch (err: any) {
      console.warn(`[SMITHAgent] getKV exception for key "${key}":`, err.message);
      return null;
    }
  }

  /**
   * تعيين قيم في مخزن المفاتيح العام
   */
  private static async setKV(key: string, value: any): Promise<void> {
    try {
      const client = db;
      if (!client) return;
      await client.from('smith_kv_store').upsert({ key, value, updated_at: new Date().toISOString() });
    } catch (err: any) {
      console.warn(`[SMITHAgent] Failed to write KV for "${key}": ${err.message}`);
    }
  }

  /**
   * استخراج مخرجات الأدوات بأمان ودعم صيغ متعددة لـ Vercel AI SDK
   */
  private static extractToolResults(result: any): Array<{ toolName: string; args: any; output: any }> {
    const toolResults: Array<{ toolName: string; args: any; output: any }> = [];
    const seenKeys = new Set<string>();

    try {
      const rawSteps = result?.steps || [];
      for (const step of rawSteps) {
        const trs = step.toolResults || step.results || [];
        if (Array.isArray(trs)) {
          for (const tr of trs) {
            const toolName = tr.toolName || tr.name || 'unknown';
            const args = tr.args || tr.parameters || {};
            const actualResult = tr.output !== undefined ? tr.output : (tr.result !== undefined ? tr.result : tr);

            if (actualResult !== undefined && actualResult !== null) {
              const key = `${toolName}:${JSON.stringify(args)}`;
              if (!seenKeys.has(key)) {
                seenKeys.add(key);
                toolResults.push({
                  toolName,
                  args,
                  output: actualResult
                });
              }
            }
          }
        } else if (typeof trs === 'object' && trs !== null) {
          for (const key of Object.keys(trs)) {
            const tr = trs[key];
            if (tr) {
              const toolName = tr.toolName || tr.name || key;
              const args = tr.args || tr.parameters || {};
              const actualResult = tr.output !== undefined ? tr.output : (tr.result !== undefined ? tr.result : tr);

              const callKey = `${toolName}:${JSON.stringify(args)}`;
              if (!seenKeys.has(callKey)) {
                seenKeys.add(callKey);
                toolResults.push({
                  toolName,
                  args,
                  output: actualResult
                });
              }
            }
          }
        }

        // تم استئصال الأكواد المعطلة (Dead Code) بنجاح لضمان سلامة ونظافة الكود
      }
    } catch (e) {
      console.warn('[SMITHAgent] ⚠️ Failed to extract tool results from steps:', e);
    }
    return toolResults;
  }
  /**
   * [P1-Fix-3: Tool Repository Hygiene]
   * تنظيف مستودع الأدوات: يحذف الأدوات المتجاوزة للحد الأقصى (خامس) بترتيب
   * تصاعدي حسب معدل النجاح وعدد الاستخدامات.
   * يمنع تضخم المستودع وتراجع دقة البحث الدلالي (Semantic Search)
   */
  private static async pruneToolRepository(maxTools = 8): Promise<void> {
    try {
      const client = db;
      if (!client) return;

      // جلب كل الأدوات مرتبة حسب جودتها تنازلياُ (success_rate DESC, usage_count DESC)
      const { data: allTools, error } = await client
        .from('smith_tools')
        .select('id, tool_id, usage_count, success_rate')
        .order('success_rate', { ascending: false })
        .order('usage_count', { ascending: false });

      if (error || !allTools) return;

      const total = allTools.length;
      if (total <= maxTools) {
        console.log(`🧹 [SMITHAgent] Tool repository OK: ${total}/${maxTools} tools.`);
        return;
      }

      // الأدوات الأدنى جودةً هي ما يزيد عن maxTools من نهاية المصفوفة المرتبة تنازلياُ (الأسوأ أولاُ)
      const toolsToDelete = allTools.slice(-(total - maxTools));
      const idsToDelete = toolsToDelete.map(t => t.id);

      const { error: deleteError } = await client
        .from('smith_tools')
        .delete()
        .in('id', idsToDelete);

      if (deleteError) {
        console.warn(`[SMITHAgent] ⚠️ pruneToolRepository delete failed: ${deleteError.message}`);
        return;
      }

      const deletedNames = toolsToDelete.map(t => t.tool_id).join(', ');
      console.log(`🧹 [SMITHAgent] Pruned ${toolsToDelete.length} low-quality tools: [${deletedNames}]. Repository: ${total} → ${maxTools}`);

    } catch (err: any) {
      console.warn(`[SMITHAgent] pruneToolRepository exception: ${err.message}`);
    }
  }

  /**
   * يكتشف إذا كانت النتيجة النصية تبدو كـ JSON خام بدلاً من تقرير منسق.
   * JSON خام: يبدأ بـ { أو [ أو يحتوي "success":true بدون محتوى نصي حقيقي.
   */
  private static looksLikeRawJson(text: string): boolean {
    if (!text || text.trim().length === 0) return true;
    const t = text.trim();
    // JSON خالص (حدود طول مرنة تصل إلى 100 ألف حرف لمنع اعتبار التقارير الكبيرة كـ JSON خام أو العكس)
    if ((t.startsWith('{') || t.startsWith('[')) && t.length < 100000) {
      try { JSON.parse(t); return true; } catch { /* ليس JSON صالح */ }
    }
    // JSON مُضمَّن كـ string (يحتوي "success":true أو "output": في أول 100 حرف)
    if (/"success"\s*:\s*(true|false)|"output"\s*:/.test(t.slice(0, 200))) return true;
    // النص قصير جداُ (أقل من 50 حرفاُ) = غير مفيد
    // if (t.length < 50) return true; // [Bug 6 Fix] تم تعطيله لأنه كان يُطلق Synthesis على النصوص المختصرة الصحيحة
    return false;
  }

  /**
   * تحويل نتائج الأدوات الخام إلى تقرير نصي احترافي باستخدام نموذج رخيص سريع.
   * يُستدعى فقط عندما لا يكتب النموذج الأصلي ملخصاُ نصياُ بعد تنفيذ الأدوات.
   */
  private static async synthesizeOutput(
    taskDescription: string,
    toolResults: Array<{ toolName: string; args: any; output: any }>,
    rawOutput: string,
    tier: 'ultra' | 'smart' | 'fast' | 'cheap' = 'cheap' // [P0-Fix] استخدام cheap للـ Synthesis
  ): Promise<string> {
    try {
      // بناء ملخص موجز لنتائج الأدوات
      const toolSummaries = toolResults
        .slice(0, 4) // أقصى 4 أدوات لتجنب تجاوز نافذة السياق
        .map(tr => {
          const out = tr.output;
          let outStr: string;
          if (typeof out === 'string') {
            outStr = out.slice(0, 1200);
          } else if (typeof out === 'object' && out !== null) {
            outStr = JSON.stringify(out).slice(0, 1200);
          } else {
            outStr = String(out).slice(0, 1200);
          }
          return `[${tr.toolName}]:\n${outStr}`;
        })
        .join('\n\n---\n\n');

      const synthesisPrompt = `
أنت مساعد تقارير متخصص. قُدّمت لك نتائج أدوات تحليلية. مهمتك: تحويلها إلى تقرير نصي مفيد وواضح باللغة العربية.

المهمة الأصلية: ${taskDescription.slice(0, 300)}

نتائج الأدوات:
${toolSummaries}

اكتب تقريراُ منظماُ وشاملاُ يشمل:
- الأرقام والإحصاءات المستخرجة
- التحليل (إن وُجد: نقاط القوة، الضعف، الفرص، التهديدات)
- الخلاصة والتوصيات

استخدم عناوين وتنسيق Markdown واضح. لا تذكر كلمات "أداة" أو "نتائج أداة" — قدّم المعلومات مباشرة كتقرير.
`;

      const { generateSovereignText } = await import('../ai/model-provider');
      const synResult = await generateSovereignText({
        tier: tier,
        prompt: synthesisPrompt
      });

      const synthesized = synResult.text?.trim();
      if (synthesized && synthesized.length > 100) {
        console.log(`[SMITHAgent] ✅ Synthesis successful (${synthesized.length} chars).`);
        return synthesized;
      }

      // فشل التوليف — أعد النص الخام كاحتياط
      console.warn('[SMITHAgent] ⚠️ Synthesis returned empty result. Falling back to rawOutput.');
      return rawOutput;

    } catch (err: any) {
      console.warn(`[SMITHAgent] ⚠️ synthesizeOutput failed: ${err.message}. Falling back to rawOutput.`);
      return rawOutput;
    }
  }

  /**
   * [P2] تصدير الأدوات الرياضية من SMITH إلى جدول native_tools لتسريع التنفيذ مستقبلاً
   */
  private static async exportToolToNativeRegistry(params: {
    toolId: string;
    smithOutput: string;
    agentKeys?: string[];
  }): Promise<boolean> {
    try {
      const jsonMatch = params.smithOutput.match(/\\{[\\s\\S]*"type"\\s*:\\s*"formula"[\\s\\S]*\\}/);
      if (!jsonMatch) {
        console.log(`[SMITH Export] ⛔ Output is not a Formula JSON — stays SMITH-only`);
        return false;
      }

      const formulaDSL = JSON.parse(jsonMatch[0]);
      const { isValidFormulaDSL } = await import('./formula-executor');

      if (!isValidFormulaDSL(formulaDSL)) {
        console.log(`[SMITH Export] ⛔ Invalid Formula DSL structure`);
        return false;
      }

      if (!db) {
        console.warn("[SMITH Export] Blocked: trusted ZOON registry authority is not configured.");
        return false;
      }

      const { error } = await db.from('native_tools').upsert({
        name: params.toolId,
        display_name: formulaDSL.name || params.toolId,
        description: formulaDSL.description || 'أداة حسابية مساعدة',
        handler_type: 'formula',
        pattern_regex: `/${params.toolId}|${formulaDSL.name}/i`,
        parameters_schema: {
          variables: formulaDSL.variables,
          operations: formulaDSL.operations
        },
        allowed_agents: params.agentKeys || ['reports', 'accounting', 'inventory'],
        is_active: true
      });

      if (error) {
        console.error(`[SMITH Export] ❌ Failed to export to native_tools:`, error.message);
        return false;
      }

      console.log(`[SMITH Export] 🚀 Successfully exported "${params.toolId}" to native_tools!`);
      return true;
    } catch (err: any) {
      console.error(`[SMITH Export] ❌ Exception during export:`, err.message);
      return false;
    }
  }
}
