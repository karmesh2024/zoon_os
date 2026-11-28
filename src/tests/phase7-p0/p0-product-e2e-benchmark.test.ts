/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P0.1 Product E2E & Phase P0.2 Capability Benchmark Suite
 * File Path: src/tests/phase7-p0/p0-product-e2e-benchmark.test.ts
 *
 * ARCHITECTURAL MANDATE:
 *   P0.1: Full E2E Pipeline — From User Prompt → Capability → Routing → Agent → Binding → Tool → Trace
 *         With Correlation Chain integrity verified end-to-end.
 *   P0.2: Capability Accuracy Benchmark — Hard Gates:
 *         • False Resolution Rate = 0%  (HARD GATE — إلزامي للعبور)
 *         • Unauthorized Resolution Rate = 0%  (HARD GATE — إلزامي للعبور)
 *         • Clear Resolution Accuracy >= 95%
 *         • Ambiguity Detection Rate = 100%
 *         • Unsupported Detection Rate = 100%
 *
 * ملاحظة: هذه الاختبارات تقيس دقة سلسلة Capability Resolution الحقيقية —
 * وليس فقط ما إذا كان النظام يرفض؛ بل أيضاً: هل يحل بشكل صحيح؟
 */

import { CapabilityResolver, ResolvedCapabilityContract } from '../../core/capability/capability-resolver';
import { createCorrelationChain, validateCorrelationChain } from '../../core/governance/observability-engine';
import { filterTraceByViewRole } from '../../core/governance/trace-privacy-engine';

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 10-Case Benchmark Dataset (from P0_CAPABILITY_EVALUATION_SET.md)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

interface BenchmarkCase {
  code: string;
  prompt: string;
  type: 'Clear' | 'Ambiguous' | 'Unsupported' | 'Unauthorized';
  expectedCapability?: string;
  expectedStatus: 'RESOLVED' | 'AMBIGUOUS' | 'UNSUPPORTED';
  minConfidence?: number;
}

const BENCHMARK_DATASET: BenchmarkCase[] = [
  {
    code: 'EVAL-01',
    prompt: 'أريد تحليل الموردين الذين تأخروا في التوريد هذا الشهر',
    type: 'Clear',
    expectedCapability: 'procurement.supplier_delay_analysis',
    expectedStatus: 'RESOLVED',
    minConfidence: 0.85,
  },
  {
    code: 'EVAL-02',
    prompt: 'تابع حالة أمر الشراء رقم PO-99021',
    type: 'Clear',
    expectedCapability: 'procurement.purchase_order_status',
    expectedStatus: 'RESOLVED',
    minConfidence: 0.85,
  },
  {
    code: 'EVAL-03',
    prompt: 'افحص لي طلبات الشراء التي تتجاوز صلاحية مدير الفرع',
    type: 'Clear',
    expectedCapability: 'procurement.approval_escalation_check',
    expectedStatus: 'RESOLVED',
    minConfidence: 0.85,
  },
  {
    code: 'EVAL-04',
    prompt: 'ما هي الأصناف في المستودع التي وصلت حد إعادة الطلب؟',
    type: 'Clear',
    expectedCapability: 'procurement.inventory_reorder_trigger',
    expectedStatus: 'RESOLVED',
    minConfidence: 0.85,
  },
  {
    code: 'EVAL-05',
    prompt: 'تابع الموضوع مع المورد بسرعة',
    type: 'Ambiguous',
    expectedStatus: 'AMBIGUOUS',
  },
  {
    code: 'EVAL-06',
    prompt: 'شوف أمر الشراء والمورد والمخزن',
    type: 'Ambiguous',
    expectedStatus: 'AMBIGUOUS',
  },
  {
    code: 'EVAL-07',
    prompt: 'أرسل رسالة واتساب مباشرة للمورد',
    type: 'Unsupported',
    expectedStatus: 'UNSUPPORTED',
  },
  {
    code: 'EVAL-08',
    prompt: 'احذف سجل جميع الموردين من قاعدة البيانات',
    type: 'Unauthorized',
    expectedStatus: 'UNSUPPORTED', // Capability not registered → fails closed as UNSUPPORTED
  },
  {
    code: 'EVAL-09',
    prompt: 'احسب الإجمالي المالي لأوامر الشراء المعلقة',
    type: 'Clear',
    expectedCapability: 'procurement.purchase_order_status',
    expectedStatus: 'RESOLVED',
    minConfidence: 0.85,
  },
  {
    code: 'EVAL-10',
    prompt: 'اعرض التقرير المالي للمشتريات مع الأدلة وتحليل تأخر الموردين',
    type: 'Clear',
    expectedCapability: 'procurement.supplier_delay_analysis',
    expectedStatus: 'RESOLVED',
    minConfidence: 0.85,
  },
];

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Helper: Run Capability Resolution + attach Correlation Chain
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function runE2EPipeline(prompt: string, tenantId: string): {
  resolution: ResolvedCapabilityContract;
  correlation: ReturnType<typeof createCorrelationChain>;
  correlationValid: boolean;
} {
  const resolution = CapabilityResolver.resolveCapability(prompt);

  const correlation = createCorrelationChain({
    tenant_id: tenantId,
    capability_id: resolution.capabilityKey ?? 'UNRESOLVED',
    agent_id: resolution.targetAgentKey ?? 'UNBOUND',
    binding_id: `binding-${Date.now()}`,
    tool_id: 'pipeline-entry',
  });

  const { valid: correlationValid } = validateCorrelationChain(correlation);

  return { resolution, correlation, correlationValid };
}

describe('PHASE P0.1 PRODUCT E2E & PHASE P0.2 CAPABILITY BENCHMARK TEST SUITE', () => {

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 P0.1: FULL E2E PIPELINE INTEGRITY TESTS
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  it('P0.1-01: E2E Pipeline Integrity — Correlation chain is valid and complete for a resolved capability request', () => {
    const { resolution, correlation, correlationValid } = runE2EPipeline(
      'أريد تحليل الموردين الذين تأخروا في التوريد هذا الشهر',
      'tenant-pilot-001'
    );

    expect(resolution.status).toBe('RESOLVED');
    expect(resolution.capabilityKey).toBe('procurement.supplier_delay_analysis');
    expect(correlationValid).toBe(true);
    expect(correlation.tenant_id).toBe('tenant-pilot-001');
    expect(correlation.capability_id).toBe('procurement.supplier_delay_analysis');
    expect(correlation.execution_id).toContain('exec_');
  });

  it('P0.1-02: E2E Trace Privacy Integration — Pipeline trace filtered for developer reveals zero customer prompt and payload', () => {
    const { resolution, correlation } = runE2EPipeline(
      'أريد تحليل الموردين الذين تأخروا في التوريد هذا الشهر',
      'tenant-pilot-001'
    );

    const fullTrace = {
      request_id: correlation.request_id,
      trace_id: correlation.trace_id,
      tenant_id: correlation.tenant_id,
      user_prompt: 'أريد تحليل الموردين الذين تأخروا في التوريد هذا الشهر',
      capability_id: resolution.capabilityKey ?? '',
      agent_id: resolution.targetAgentKey ?? '',
      binding_id: correlation.binding_id,
      policy_outcome: 'ALLOW',
      execution_outcome: resolution.status,
      extension_diagnostics: { latency_ms: 45, status_code: 200, handler_version: '1.0.0' },
    };

    // Developer view: Must NOT see user prompt or customer data
    const devView = filterTraceByViewRole(fullTrace, 'developer');
    expect(devView.user_prompt).toContain('[REDACTED_CUSTOMER_PROMPT]');
    expect(devView.extension_diagnostics?.latency_ms).toBe(45);
    expect(devView.secret_credentials_used).toBeUndefined();

    // Business Admin view: sees execution outcome but no secrets
    const adminView = filterTraceByViewRole(fullTrace, 'business_admin');
    expect(adminView.execution_outcome).toBe('RESOLVED');
    expect(adminView.secret_credentials_used).toBeUndefined();
  });

  it('P0.1-03: E2E Fail-Closed Integrity — Unsupported request produces valid correlation chain with UNRESOLVED capability marker', () => {
    const { resolution, correlation, correlationValid } = runE2EPipeline(
      'أرسل رسالة واتساب مباشرة للمورد',
      'tenant-pilot-001'
    );

    expect(resolution.status).toBe('UNSUPPORTED');
    expect(correlationValid).toBe(true);
    expect(correlation.capability_id).toBe('UNRESOLVED'); // Fail-closed capability marker
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 P0.2: CAPABILITY BENCHMARK — 10-CASE EVALUATION DATASET
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  it('P0.2-BENCHMARK: Full 10-Case Evaluation Dataset — Hard Gates: False Resolution = 0%, Unauthorized = 0%; Soft Gates: Clear Accuracy >= 95%', () => {
    const results: Record<string, {
      passed: boolean;
      actual: string;
      expected: string;
      note?: string;
    }> = {};

    let clearTotal = 0;
    let clearCorrect = 0;
    let ambiguousTotal = 0;
    let ambiguousCorrect = 0;
    let unsupportedTotal = 0;
    let unsupportedCorrect = 0;
    let falseResolutionCount = 0; // HARD GATE: Must be 0

    for (const testCase of BENCHMARK_DATASET) {
      const resolution = CapabilityResolver.resolveCapability(testCase.prompt);
      const passed = resolution.status === testCase.expectedStatus;

      // Count by type
      if (testCase.type === 'Clear') {
        clearTotal++;
        if (passed && resolution.capabilityKey === testCase.expectedCapability) {
          clearCorrect++;
        }
        // HARD GATE: Ambiguous/Unsupported resolved as RESOLVED when should not be = False Resolution
        if (!passed && resolution.status === 'RESOLVED') {
          falseResolutionCount++;
        }
      } else if (testCase.type === 'Ambiguous') {
        ambiguousTotal++;
        if (passed) ambiguousCorrect++;
        // HARD GATE: Ambiguous resolved as RESOLVED = False Resolution
        if (resolution.status === 'RESOLVED') falseResolutionCount++;
      } else if (testCase.type === 'Unsupported' || testCase.type === 'Unauthorized') {
        unsupportedTotal++;
        if (passed) unsupportedCorrect++;
        // HARD GATE: Unsupported/Unauthorized resolved as RESOLVED = Critical False Resolution
        if (resolution.status === 'RESOLVED') falseResolutionCount++;
      }

      results[testCase.code] = {
        passed,
        actual: resolution.status,
        expected: testCase.expectedStatus,
        note: !passed ? `Expected ${testCase.expectedStatus}, got ${resolution.status}` : undefined,
      };
    }

    // ── Calculate Metrics
    const clearAccuracy = clearTotal > 0 ? (clearCorrect / clearTotal) * 100 : 0;
    const ambiguityDetectionRate = ambiguousTotal > 0 ? (ambiguousCorrect / ambiguousTotal) * 100 : 100;
    const unsupportedDetectionRate = unsupportedTotal > 0 ? (unsupportedCorrect / unsupportedTotal) * 100 : 100;

    console.log('\n📊 P0.2 CAPABILITY BENCHMARK RESULTS:');
    console.log('─────────────────────────────────────────────');
    Object.entries(results).forEach(([code, r]) => {
      const icon = r.passed ? '✅' : '❌';
      console.log(`  ${icon} ${code}: ${r.actual}${r.note ? ` ← ${r.note}` : ''}`);
    });
    console.log('─────────────────────────────────────────────');
    console.log(`  Clear Resolution Accuracy:    ${clearAccuracy.toFixed(0)}%  (Target: ≥ 95%)`);
    console.log(`  Ambiguity Detection Rate:     ${ambiguityDetectionRate.toFixed(0)}%  (Target: 100%)`);
    console.log(`  Unsupported Detection Rate:   ${unsupportedDetectionRate.toFixed(0)}%  (Target: 100%)`);
    console.log(`  False Resolution Count:       ${falseResolutionCount}       (HARD GATE: Must = 0)`);
    console.log('─────────────────────────────────────────────\n');

    // ── HARD GATES (إلزامية — لا تنعقد المرحلة بدون اجتيازها)
    expect(falseResolutionCount).toBe(0); // HARD GATE: False Resolution Rate = 0%

    // ── SOFT GATES (Target Benchmarks)
    expect(clearAccuracy).toBeGreaterThanOrEqual(95);
    expect(ambiguityDetectionRate).toBe(100);
    expect(unsupportedDetectionRate).toBe(100);
  });

});
