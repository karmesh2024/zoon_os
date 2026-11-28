// @ts-nocheck
import { SOVEREIGN_HANDLER_LIBRARY } from "./library";
import { supabase, supabaseServiceRole } from "@/lib/supabase";

/**
 * الأوركسترا المركزية: المحرك الذي ينفذ الوظائف فعلياً مع نظام حماية البيانات
 */
export async function executeSovereignFunction(
  functionId: string | any, 
  state: any = {}, 
  isInternalApproval: boolean = false
) {
  console.log(`🎯 [Orchestrator] Executing function: ${functionId}`);

  try {
    // ٠. التحقق أولاً إذا كانت الوظيفة موجودة في المكتبة البرمجية مباشرة (O(1) Check)
    if (typeof functionId === 'string' && SOVEREIGN_HANDLER_LIBRARY[functionId]) {
      console.log(`   📦 Executing direct Library Handler: ${functionId}`);

      // ★ HMA Security Enforcement: فحص الصلاحية قبل تنفيذ أي وظيفة مباشرة
      const { isToolAllowed } = await import('../swarm/universal-agent-roles');
      const agentKey = state.agentKey || 'general';
      const secLevel = state.securityLevel || 'standard';
      if (!isToolAllowed(functionId, agentKey, secLevel)) {
        console.warn(`⛔ [Orchestrator Security Guardrail] Function '${functionId}' is BLOCKED for agent '${agentKey}' (secLevel=${secLevel}).`);
        return {
          status: 'blocked',
          error: `PERMISSION_DENIED: Function [${functionId}] blocked for role/security policy.`,
          permission: 'POLICY_BLOCKED'
        };
      }

      const handler = SOVEREIGN_HANDLER_LIBRARY[functionId];
      const schemaParams = handler.defaultSchema?.properties || {};
      const filteredArgs: any = {};
      Object.keys(schemaParams).forEach(key => {
        if (state[key] !== undefined) filteredArgs[key] = state[key];
      });
      return await handler.execute(filteredArgs);
    }

    // ١. جلب تعريف الوظيفة (البحث بالمعرف أو بالاسم الفريد في قاعدة البيانات)
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(functionId);
    const db = supabaseServiceRole || supabase;
    
    if (!db) {
      console.warn(`⛔ [Orchestrator] INVALID_HANDLER_ID: Function '${functionId}' not found in Database or Library (No DB Client).`);
      return {
        status: 'blocked',
        code: 'INVALID_HANDLER_ID',
        error: `INVALID_HANDLER_ID: المعالج البرمجي أو الوظيفة [${functionId}] غير مسجلة في كود المنصة أو قاعدة البيانات.`,
        success: false
      };
    }

    const { data: fn, error: fnError } = typeof functionId === 'string' 
      ? await db.from('ai_skill_functions').select('*').eq(isUuid ? 'id' : 'name', functionId).single()
      : { data: functionId, error: null };

    if (fnError || !fn) {
      console.warn(`⛔ [Orchestrator] INVALID_HANDLER_ID: Function '${functionId}' not found in Database or Library.`);
      return {
        status: 'blocked',
        code: 'INVALID_HANDLER_ID',
        error: `INVALID_HANDLER_ID: المعالج البرمجي أو الوظيفة [${functionId}] غير مسجلة في كود المنصة أو قاعدة البيانات.`,
        success: false
      };
    }

    // ★ HMA Security Enforcement للوظائف المسترجعة من DB
    const { isToolAllowed } = await import('../swarm/universal-agent-roles');
    const agentKey = state.agentKey || 'general';
    const secLevel = state.securityLevel || 'standard';
    if (secLevel !== 'off' && !isToolAllowed(fn.name, agentKey, secLevel)) {
      console.warn(`⛔ [Orchestrator Security Guardrail] DB Function '${fn.name}' is BLOCKED for agent '${agentKey}' (secLevel=${secLevel}).`);
      return {
        status: 'blocked',
        error: `PERMISSION_DENIED: Function [${fn.name}] blocked for role/security policy.`,
        permission: 'POLICY_BLOCKED'
      };
    }

    // ٢. التحقق من نظام التدخل البشري (HITL)
    if (fn.type === 'hitl' && !isInternalApproval) {
      console.log(`⚠️ [HITL] Approval required for: ${fn.name}`);
      
      const { data: approval } = await supabase!.from('zoon_pending_approvals').insert({
        function_name: fn.name,
        parameters: state,
        status: 'pending',
        requested_by: 'Zoon Engine'
      }).select().single();

      return { status: 'WAITING_FOR_APPROVAL', approvalId: approval.id };
    }

    // ٣. تصفية المدخلات بنظام Allow-list صارم
    const schemaParams = fn.input_schema?.properties || fn.parameters?.properties || {};
    const filteredArgs: any = {};
    const BLACKLIST = ['token', 'secret', 'password', 'key', 'auth'];

    Object.keys(schemaParams).forEach(key => {
      if (state[key] !== undefined && !BLACKLIST.some(b => key.toLowerCase().includes(b))) {
        filteredArgs[key] = state[key];
      }
    });

    console.log(`   🛡️ Strict Security Check Passed for ${fn.name}`);

    // ٤. توجيه التنفيذ
    if (fn.handler_id) {
      const handler = SOVEREIGN_HANDLER_LIBRARY[fn.handler_id];
      if (handler) {
        console.log(`   📦 Calling Library Handler: ${fn.handler_id}`);
        return await handler.execute(filteredArgs);
      } else if (fn.type === 'internal' || fn.type === 'handler' || (!fn.type || fn.type === 'custom')) {
        console.warn(`⛔ [Orchestrator] INVALID_HANDLER_ID: Handler '${fn.handler_id}' is not registered in Platform Code.`);
        return {
          status: 'error',
          error: `INVALID_HANDLER_ID: المعالج البرمجي [${fn.handler_id}] غير مسجل في كود المنصة المحصن.`,
          code: 'INVALID_HANDLER_ID',
        };
      }
    }

    if (fn.type === 'python') {
      console.log(`   🐍 Calling Python Cloud Engine...`);
      const response = await fetch(`${process.env.APP_URL}/api/zoon/run-function`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          type: 'python', 
          code: fn.code_content || state.code,
          params: filteredArgs 
        })
      });
      
      const result = await response.json();
      
      if (!result.success || result.error) {
        return `خطأ في تنفيذ كود Python: ${result.error || result.data?.error}. 
                سجل الخطأ (Traceback): ${JSON.stringify(result.data?.traceback || '')}. 
                يرجى تصحيح الكود وإعادة المحاولة.`;
      }

      return result.data || result;
    }

    if (fn.type === 'pipeline' && fn.pipeline_id) {
      const { runPipeline } = await import("./pipeline/pipeline-engine");
      return await runPipeline(fn.pipeline_id, filteredArgs);
    }

    if (fn.type === 'hitl' && !state._hitl_approved) {
      const { data: approval } = await supabase!.from('zoon_pending_approvals').insert({
        function_name: fn.name,
        parameters: filteredArgs,
        status: 'pending',
        requested_by: 'Zoon Engine'
      }).select().single();

      return { status: 'WAITING_FOR_APPROVAL', approvalId: approval.id };
    }

    return { error: `No execution logic found for ${fn.name}` };

  } catch (error: any) {
    console.error(`[Orchestrator Error]`, error.message);
    return { success: false, error: error.message };
  }
}
