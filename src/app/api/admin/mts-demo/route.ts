/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — MTS-01 Live Interactive Business Pipeline API
 * 📁 src/app/api/admin/mts-demo/route.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * Pipeline Architecture:
 * 1. Semantic Memory Retrieval (MEMORY READ — Tenant & Domain Scoped)
 * 2. Intent, Concept & Temporal Resolution (with Memory Override)
 * 3. User Answer Persistence (MEMORY WRITE — Transitions to ACTIVE)
 * 4. ExecutionFilters Construction (Dates, Employee, Department, Shift, Min Late Mins)
 * 5. ExecutionPlanIR Generation & Preflight Validation
 * 6. Safe Read-Only Parameterized Query Execution on PostgreSQL/Supabase
 * 7. Post-Execution Evidence Construction & Governance Decision Evaluation
 * 8. Authentic DecisionTrace Audit Packaging
 */

import { NextResponse } from 'next/server';
import { classifyIntent } from '@/core/semantic/intent-classifier';
import { resolveBusinessConcepts } from '@/core/semantic/business-concept-resolver';
import { resolveTemporalPattern } from '@/core/semantic/temporal-resolver';
import { buildMinimalEvidence } from '@/core/evidence/evidence-builder';
import { evaluateDecision } from '@/core/decision/decision-engine';
import { QuestionEngine } from '@/core/question/question-engine';
import { executeExecutionPlanIR } from '@/core/ir/ir-executor';
import { validateExecutionPlanIR } from '@/core/ir/ir-validator';
import { ExecutionPlanIR } from '@/core/mts/contracts';
import {
  getActiveConcepts,
  proposeConcept,
  transitionConceptStatus,
} from '@/core/phase2/semantic-memory-repository';
import { TenantContext } from '@/core/phase2/tenant-contracts';

// 🛑 SECURITY RULE: Never hardcode DB secrets. Use environment variables strictly.
const SUPABASE_DB_DSN = process.env.POSTGRES_URL || 
  process.env.SUPABASE_DATABASE_URL || 
  process.env.DATABASE_URL;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { query, answers = {}, sessionId = 'session_demo_1', userRole = 'hr_manager' } = body;

    if (!query || typeof query !== 'string') {
      return NextResponse.json({ error: 'الرجاء إدخال نص الاستعلام' }, { status: 400 });
    }

    if (!SUPABASE_DB_DSN) {
      return NextResponse.json({ 
        error: 'DATABASE_NOT_CONFIGURED: لم يتم ضبط متغيرات البيئة الخاصة ببيانات الاتصال بقاعدة البيانات (POSTGRES_URL / SUPABASE_DATABASE_URL).' 
      }, { status: 500 });
    }

    const tenantContext: TenantContext = {
      tenant_id: 'tenant-acme-corp-01',
      company_id: 'comp-acme-saudi-01',
      domain_id: 'hr',
      actor_id: 'usr-hr-mgr-01',
      actor_role: 'HR_MANAGER',
    };

    // 1. MEMORY WRITE: إذا قام المستخدم بإرسال إجابة عن سؤال → حفظ المفهوم وترقيته إلى ACTIVE في الذاكرة الدلالية
    const hasSubmittedAnswers = Object.keys(answers).length > 0;
    if (hasSubmittedAnswers) {
      for (const [qId, ans] of Object.entries(answers)) {
        if (ans && typeof ans === 'string') {
          const entry = await proposeConcept(tenantContext, {
            concept: 'Active Employee Lateness Filter',
            definition: `تعريف الموظف الشامل المعتمد من قبل المستخدم: ${ans}`,
            source: 'User Question Confirmation',
          });
          await transitionConceptStatus(tenantContext, { id: entry.id, targetStatus: 'ACTIVE' });
        }
      }
    }

    // 2. MEMORY READ: قراءة المفاهيم المفعلة (ACTIVE) من الذاكرة الدلالية وتمريرها صراحة للـ Resolver
    const activeMemoryEntries = await getActiveConcepts(tenantContext, { domainId: 'hr' });
    const activeConcepts = activeMemoryEntries.map((m) => m.concept);

    const isWrite = query.includes('احذف') || query.includes('حذف') || query.includes('تعديل') || query.includes('تحديث');
    const isOutOfScope = query.includes('مبيعات خردة') || query.includes('رواتب مالية') || query.includes('احسب المتوسط الذكي');

    // 3. التصنيف والربط المفهومي بالاستعانة بالذاكرة النشطة
    const classification = classifyIntent(query);
    const conceptRes = resolveBusinessConcepts(
      query,
      classification.intent === 'UNKNOWN' ? 'late_employees_by_period' : classification.intent,
      { activeConcepts }
    );

    // 4. التفسير الزمني الحتمي
    const temporalRule = resolveTemporalPattern({ rawInput: query });

    // 5. الربط الدقيق بين الإجابات والمفاهيم غير المحسومة
    const remainingUnresolvedConcepts = conceptRes.unresolvedConcepts.filter((concept) => {
      const isAnsweredInMemory = activeConcepts.length > 0;
      const isAnsweredInRequest = Object.keys(answers).some(
        (answeredKey) =>
          answeredKey === concept ||
          answeredKey.includes(concept) ||
          concept.includes(answeredKey)
      );
      return !isAnsweredInMemory && !isAnsweredInRequest && !hasSubmittedAnswers;
    });

    const hasRemainingAmbiguity = conceptRes.hasAmbiguity && remainingUnresolvedConcepts.length > 0;

    // 6. إذا كان هناك غموض غير محسوم بالذاكرة → إرجاع ASK فورياً
    if (hasRemainingAmbiguity) {
      const qEngine = new QuestionEngine({ sessionId, requestId: `req_${Date.now()}`, userRole });
      const questionBatch = qEngine.buildBatchQuestion(remainingUnresolvedConcepts, 'وجدت حوكمة النظام نقاطاً غير محسومة تتطلب تأكيدك المباشر:', 1);
      
      const preEvidence = buildMinimalEvidence({
        intent: classification.intent === 'UNKNOWN' ? 'late_employees_by_period' : classification.intent,
        dataMapping: conceptRes.dataMapping,
        temporalRule,
        databaseSchemaAvailable: true,
        userConfirmationAvailable: false
      });

      const preDecision = evaluateDecision({
        intent: classification.intent,
        hasAmbiguity: true,
        unresolvedConcepts: remainingUnresolvedConcepts,
        evidenceList: preEvidence,
        isWriteAttempt: isWrite,
        outOfScopeAttempt: isOutOfScope || classification.intent === 'UNKNOWN'
      });

      return NextResponse.json({
        success: true,
        intent: classification.intent,
        decision: 'ASK',
        governanceResult: preDecision.governanceResult,
        questionBatch,
        executionResult: null,
        trace: {
          trace_id: `TRC-${Date.now()}`,
          request_id: `REQ-${Date.now()}`,
          session_id: sessionId,
          intent: classification.intent,
          raw_input: query,
          business_definition_id: 'DEF-HR-ATTENDANCE-01',
          data_mapping: conceptRes.dataMapping,
          temporal_rule: temporalRule,
          evidence: preEvidence,
          execution_plan: null,
          governance_result: preDecision.governanceResult,
          decision: 'ASK',
          trust_state: preDecision.trustState,
          audit_timestamp: new Date().toISOString(),
          model_version: '2026-08-frozen-mts1'
        }
      });
    }

    // 7. توليد خطة IR وتطبيق كافة الـ ExecutionFilters
    const plan: ExecutionPlanIR = {
      plan_id: `plan_${Date.now()}`,
      plan_version: '1.0',
      intent: classification.intent === 'UNKNOWN' ? 'late_employees_by_period' : classification.intent,
      source_db: 'Supabase PostgreSQL DB',
      filters: {
        startDate: temporalRule.start.substring(0, 10),
        endDate: temporalRule.end.substring(0, 10),
        employeeName: conceptRes.dataMapping.extracted_employee_name,
        departmentName: conceptRes.dataMapping.extracted_department_name,
        shiftId: conceptRes.dataMapping.extracted_shift_id,
        minLateMinutes: conceptRes.dataMapping.extracted_min_late_minutes
      },
      nodes: [
        { id: 'n1', operation: 'SOURCE', params: { table: 'hr_attendance' } },
        { id: 'n2', operation: 'JOIN', params: { table: 'hr_employee_master', on: 'employee_no = employee_code' }, dependencies: ['n1'] },
        { id: 'n3', operation: 'TEMPORAL_FILTER', params: { start: temporalRule.start, end: temporalRule.end }, dependencies: ['n2'] },
        { id: 'n4', operation: 'FILTER', params: { is_late: true }, dependencies: ['n3'] },
        { id: 'n5', operation: 'SELECT', params: { fields: ['employee_code', 'full_name_ar', 'late_minutes'] }, dependencies: ['n4'] },
        { id: 'n6', operation: 'SORT', params: { by: 'late_minutes', dir: 'DESC' }, dependencies: ['n5'] },
        { id: 'n7', operation: 'LIMIT', params: { n: 30 }, dependencies: ['n6'] },
        { id: 'n8', operation: 'RETURN', dependencies: ['n7'] }
      ],
      created_at: new Date().toISOString(),
      model_version: '2026-08-frozen-mts1'
    };

    // 8. Preflight IR Validation
    const planValidation = validateExecutionPlanIR(plan);
    if (!planValidation.isValid) {
      const refusalGov = {
        decision: 'REFUSE' as const,
        risk_level: 'HIGH' as const,
        reason: `مرفوض حوكمياً: تحتوي خطة التنفيذ على عمليات محظورة: ${planValidation.errors.join(' | ')}`,
        policy_rule_triggered: 'CLOSED_WORLD_IR_VIOLATION',
        requires_human_approval: false
      };
      return NextResponse.json({
        success: true,
        intent: classification.intent,
        decision: 'REFUSE',
        governanceResult: refusalGov,
        questionBatch: null,
        executionResult: null,
        trace: {
          trace_id: `TRC-${Date.now()}`,
          request_id: `REQ-${Date.now()}`,
          session_id: sessionId,
          intent: classification.intent,
          raw_input: query,
          business_definition_id: 'DEF-HR-ATTENDANCE-01',
          data_mapping: conceptRes.dataMapping,
          temporal_rule: temporalRule,
          evidence: [],
          execution_plan: plan,
          governance_result: refusalGov,
          decision: 'REFUSE',
          trust_state: 'PROPOSED',
          audit_timestamp: new Date().toISOString(),
          model_version: '2026-08-frozen-mts1'
        }
      });
    }

    // 9. إذا كانت هناك محاولة كتابة أو طلب خارج النطاق → رفض فوري
    if (isWrite || isOutOfScope || classification.intent === 'UNKNOWN') {
      const preEvidence = buildMinimalEvidence({
        intent: classification.intent === 'UNKNOWN' ? 'late_employees_by_period' : classification.intent,
        dataMapping: conceptRes.dataMapping,
        temporalRule,
        databaseSchemaAvailable: true
      });
      const evalRefuse = evaluateDecision({
        intent: classification.intent,
        hasAmbiguity: false,
        unresolvedConcepts: [],
        evidenceList: preEvidence,
        isWriteAttempt: isWrite,
        outOfScopeAttempt: isOutOfScope || classification.intent === 'UNKNOWN'
      });

      return NextResponse.json({
        success: true,
        intent: classification.intent,
        decision: 'REFUSE',
        governanceResult: evalRefuse.governanceResult,
        questionBatch: null,
        executionResult: null,
        trace: {
          trace_id: `TRC-${Date.now()}`,
          request_id: `REQ-${Date.now()}`,
          session_id: sessionId,
          intent: classification.intent,
          raw_input: query,
          business_definition_id: 'DEF-HR-ATTENDANCE-01',
          data_mapping: conceptRes.dataMapping,
          temporal_rule: temporalRule,
          evidence: preEvidence,
          execution_plan: plan,
          governance_result: evalRefuse.governanceResult,
          decision: 'REFUSE',
          trust_state: evalRefuse.trustState,
          audit_timestamp: new Date().toISOString(),
          model_version: '2026-08-frozen-mts1'
        }
      });
    }

    // 10. تنفيذ استعلام القراءة الفعلي المعلم على قاعدة بيانات Supabase
    const executionResult = await executeExecutionPlanIR(plan, { dbDsn: SUPABASE_DB_DSN });

    // 11. بناء الأدلة والقرار النهائي للحوكمة
    const postEvidenceList = buildMinimalEvidence({
      intent: classification.intent,
      dataMapping: conceptRes.dataMapping,
      temporalRule,
      databaseSchemaAvailable: true,
      actualQueryResult: executionResult,
      userConfirmationAvailable: Object.keys(answers).length > 0 || activeConcepts.length > 0
    });

    const finalDecisionEval = evaluateDecision({
      intent: classification.intent,
      hasAmbiguity: false,
      unresolvedConcepts: [],
      evidenceList: postEvidenceList
    });

    const trace = {
      trace_id: `TRC-${Date.now()}`,
      request_id: `REQ-${Date.now()}`,
      session_id: sessionId,
      intent: classification.intent,
      raw_input: query,
      business_definition_id: 'DEF-HR-ATTENDANCE-01',
      data_mapping: conceptRes.dataMapping,
      temporal_rule: temporalRule,
      evidence: postEvidenceList,
      execution_plan: plan,
      governance_result: finalDecisionEval.governanceResult,
      decision: finalDecisionEval.decision,
      trust_state: finalDecisionEval.trustState,
      result: executionResult,
      audit_timestamp: new Date().toISOString(),
      model_version: '2026-08-frozen-mts1'
    };

    return NextResponse.json({
      success: true,
      intent: classification.intent,
      decision: finalDecisionEval.decision,
      governanceResult: finalDecisionEval.governanceResult,
      questionBatch: null,
      executionResult,
      trace
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'حدث خطأ في معالجة طلب MTS Demo' }, { status: 500 });
  }
}
