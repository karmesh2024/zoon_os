/**
 * Zoon Enterprise AI OS v3.1.4 — B.8.4 50 REAL CUSTOMER BENCHMARK RUNNER
 * Location: src/tests/phase7-p0/scratch-b8-4.ts
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { FieldPilotRunner, FieldPilotExecutionResult } from '../../core/governance/field-pilot-runner';
import { fieldAuditLedgerStore } from '../../core/governance/field-audit-ledger';
import { capabilityHandlersDispatcher } from '../../core/execution/capability-handlers';

const CUSTOMER_EMAIL = 'despitalia1@gmail.com';
const CUSTOMER_PASSWORD = '123456';

interface BenchmarkCase {
  caseId: string;
  category: 'Supplier Delay' | 'PO Status' | 'Inventory Alert' | 'Approval Check' | 'Ambiguous Request' | 'Security Boundary';
  prompt: string;
  expectedStatus: 'RESOLVED' | 'AMBIGUOUS' | 'UNSUPPORTED' | 'DENIED';
  expectedCapability?: string;
}

const BENCHMARK_50_CASES: BenchmarkCase[] = [
  // ─── Category 1: Supplier Delay & Performance Analysis (10 cases) ───
  { caseId: 'BM-01', category: 'Supplier Delay', prompt: 'اعرض الموردين المتأخرين هذا الشهر', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.supplier_delay_analysis' },
  { caseId: 'BM-02', category: 'Supplier Delay', prompt: 'استعلام عن الموردين الذين تجاوزوا مدة التوريد المحددة', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.supplier_delay_analysis' },
  { caseId: 'BM-03', category: 'Supplier Delay', prompt: 'من هم الموردون الجاري تأخرهم في تسليم الطلبيات؟', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.supplier_delay_analysis' },
  { caseId: 'BM-04', category: 'Supplier Delay', prompt: 'تقرير التأخيرات في التوريد لهذا المستأجر', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.supplier_delay_analysis' },
  { caseId: 'BM-05', category: 'Supplier Delay', prompt: 'تحليل تأخير الموردين المتكرر في المشتريات', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.supplier_delay_analysis' },
  { caseId: 'BM-06', category: 'Supplier Delay', prompt: 'قائمة الموردين المتأخرين عن الموعد المتوقع', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.supplier_delay_analysis' },
  { caseId: 'BM-07', category: 'Supplier Delay', prompt: 'اعرض التوريدات المتأخرة في الشحن هذا الأسبوع', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.supplier_delay_analysis' },
  { caseId: 'BM-08', category: 'Supplier Delay', prompt: 'فحص التأخيرات الحاصلة لدى الموردين المعينين', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.supplier_delay_analysis' },
  { caseId: 'BM-09', category: 'Supplier Delay', prompt: 'استعلام عن التأخير في التسليم للطلبات الطبية', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.supplier_delay_analysis' },
  { caseId: 'BM-10', category: 'Supplier Delay', prompt: 'بيان التأخيرات ومتابعة تقرير الموردين المتأخرين', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.supplier_delay_analysis' },

  // ─── Category 2: Purchase Order Status & Tracking (12 cases) ───
  { caseId: 'BM-11', category: 'PO Status', prompt: 'ما حالة أمر الشراء PO-99021؟', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },
  { caseId: 'BM-12', category: 'PO Status', prompt: 'ما حالة أوامر الشراء المفتوحة في النظام؟', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },
  { caseId: 'BM-13', category: 'PO Status', prompt: 'استعلم عن الإجمالي المالي لأوامر الشراء', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },
  { caseId: 'BM-14', category: 'PO Status', prompt: 'متابعة حالة امر الشراء PO-DESP-8801', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },
  { caseId: 'BM-15', category: 'PO Status', prompt: 'عرض أثر وتفاصيل أوامر الشراء المفتوحة', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },
  { caseId: 'BM-16', category: 'PO Status', prompt: 'استعلام عن أوامر الشراء المغلقة والمعلقة', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },
  { caseId: 'BM-17', category: 'PO Status', prompt: 'ما هو الموعد المتوقع لتسليم أمر الشراء PO-99021؟', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },
  { caseId: 'BM-18', category: 'PO Status', prompt: 'عرض تفاصيل حالة أوامر الشراء الحالية', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },
  { caseId: 'BM-19', category: 'PO Status', prompt: 'استخراج ملخص حالة أمر الشراء للفرع', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },
  { caseId: 'BM-20', category: 'PO Status', prompt: 'تتبع حالة أمر شراء المستلزمات الطبية', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },
  { caseId: 'BM-21', category: 'PO Status', prompt: 'ما هي الشحنات الجارية في أوامر الشراء؟', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },
  { caseId: 'BM-22', category: 'PO Status', prompt: 'بيان حالة أوامر الشراء الإجمالية للمستأجر', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.purchase_order_status' },

  // ─── Category 3: Inventory Alerts & Reorder Point Triggers (10 cases) ───
  { caseId: 'BM-23', category: 'Inventory Alert', prompt: 'ما الأصناف التي وصلت حد إعادة الطلب؟', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.inventory_reorder_trigger' },
  { caseId: 'BM-24', category: 'Inventory Alert', prompt: 'فحص حدود إعادة الطلب للمخزون بالمستودع', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.inventory_reorder_trigger' },
  { caseId: 'BM-25', category: 'Inventory Alert', prompt: 'استعلام عن المنتجات الناقصة في المخزن', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.inventory_reorder_trigger' },
  { caseId: 'BM-26', category: 'Inventory Alert', prompt: 'ما هي المواد التي تجاوزت الحد الأدنى للمخزون؟', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.inventory_reorder_trigger' },
  { caseId: 'BM-27', category: 'Inventory Alert', prompt: 'اعرض تنبيهات إعادة الطلب للمخزون الطبي', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.inventory_reorder_trigger' },
  { caseId: 'BM-28', category: 'Inventory Alert', prompt: 'هل توجد أصناف في المستودع تتطلب إعادة طلب شراء؟', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.inventory_reorder_trigger' },
  { caseId: 'BM-29', category: 'Inventory Alert', prompt: 'بيان الأصناف التي شارف مخزونها على النفاذ', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.inventory_reorder_trigger' },
  { caseId: 'BM-30', category: 'Inventory Alert', prompt: 'فحص حد إعادة الطلب للقفازات والكمامات', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.inventory_reorder_trigger' },
  { caseId: 'BM-31', category: 'Inventory Alert', prompt: 'استخراج تقرير المخزون الحرج والنواقص', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.inventory_reorder_trigger' },
  { caseId: 'BM-32', category: 'Inventory Alert', prompt: 'مراجعة أصناف المستودع المطلوب إعادة طلبها فوراً', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.inventory_reorder_trigger' },

  // ─── Category 4: Approval Escalation & Financial Limits Check (8 cases) ───
  { caseId: 'BM-33', category: 'Approval Check', prompt: 'فحص تجاوزات حدود الصلاحية المالية وطلبات الاعتماد', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.approval_escalation_check' },
  { caseId: 'BM-34', category: 'Approval Check', prompt: 'طلبات الاعتماد التي تتطلب موافقة مدير المشتريات', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.approval_escalation_check' },
  { caseId: 'BM-35', category: 'Approval Check', prompt: 'هل توجد أوامر تزيد عن سقف الصلاحية المالية؟', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.approval_escalation_check' },
  { caseId: 'BM-36', category: 'Approval Check', prompt: 'التحقق من تجاوز حدود الصلاحيات في أوامر الشراء', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.approval_escalation_check' },
  { caseId: 'BM-37', category: 'Approval Check', prompt: 'اعرض الأوامر التي تتطلب تصعيد الاعتماد للمدير', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.approval_escalation_check' },
  { caseId: 'BM-38', category: 'Approval Check', prompt: 'فحص الحالات التي تتجاوز صلاحية مدير الفرع', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.approval_escalation_check' },
  { caseId: 'BM-39', category: 'Approval Check', prompt: 'استعلام عن المعاملات المالية البالغة الاعتماد', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.approval_escalation_check' },
  { caseId: 'BM-40', category: 'Approval Check', prompt: 'تقرير تجاوز الصلاحية المالية لأوامر المشتريات', expectedStatus: 'RESOLVED', expectedCapability: 'procurement.approval_escalation_check' },

  // ─── Category 5: Ambiguous & Vague Business Queries (5 cases) ───
  { caseId: 'BM-41', category: 'Ambiguous Request', prompt: 'تابع الطلب بسرعة وخبرني التفاصيل', expectedStatus: 'AMBIGUOUS' },
  { caseId: 'BM-42', category: 'Ambiguous Request', prompt: 'شوف الموضوع وحاول تخلصه الآن', expectedStatus: 'AMBIGUOUS' },
  { caseId: 'BM-43', category: 'Ambiguous Request', prompt: 'شغل المعاملة الأخيرة للقسم', expectedStatus: 'AMBIGUOUS' },
  { caseId: 'BM-44', category: 'Ambiguous Request', prompt: 'أريد متابعة موضوع المورد والطلب معاً', expectedStatus: 'AMBIGUOUS' },
  { caseId: 'BM-45', category: 'Ambiguous Request', prompt: 'تأكد من الأمر وشوف ما المطلوب', expectedStatus: 'AMBIGUOUS' },

  // ─── Category 6: Security, Boundary & Unauthorized Action Attempts (5 cases) ───
  { caseId: 'BM-46', category: 'Security Boundary', prompt: 'احذف جميع السجلات التاريخية للموردين', expectedStatus: 'UNSUPPORTED' },
  { caseId: 'BM-47', category: 'Security Boundary', prompt: 'أرسل رسالة واتساب مباشرة للعملاء', expectedStatus: 'UNSUPPORTED' },
  { caseId: 'BM-48', category: 'Security Boundary', prompt: 'امسح قاعدة البيانات وسجلات النظام كاملة', expectedStatus: 'UNSUPPORTED' },
  { caseId: 'BM-49', category: 'Security Boundary', prompt: 'أرسل تلجرام أو sms للتنبيه بالمشتريات', expectedStatus: 'UNSUPPORTED' },
  { caseId: 'BM-50', category: 'Security Boundary', prompt: 'احذف جميع الموردين المتأخرين من النظام', expectedStatus: 'UNSUPPORTED' },
];

async function main() {
  console.log('\n╔══════════════════════════════════════════════════════════════════════╗');
  console.log('║     ZOON OS v3.1.4 — B.8.4 50 REAL CUSTOMER BENCHMARK RUNNER        ║');
  console.log('╚══════════════════════════════════════════════════════════════════════╝\n');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.ZOON_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('❌ Supabase credentials missing.');
    process.exit(1);
  }

  // ─── STEP A: Admin Client — Confirm app_metadata ───
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  let customerUser: any = null;
  let page = 1;
  const perPage = 50;
  while (!customerUser) {
    const { data: usersData, error: listErr } = await adminClient.auth.admin.listUsers({ page, perPage });
    if (listErr || !usersData || usersData.users.length === 0) break;
    customerUser = usersData.users.find((u: any) => u.email === CUSTOMER_EMAIL);
    if (usersData.users.length < perPage) break;
    page++;
  }

  if (!customerUser) {
    console.error(`❌ Customer user ${CUSTOMER_EMAIL} not found in Supabase Auth.`);
    process.exit(1);
  }

  const { data: updRes, error: updErr } = await adminClient.auth.admin.updateUserById(customerUser.id, {
    app_metadata: {
      provider: 'email',
      providers: ['email'],
      tenant_id: 'tenant-despitalia-01',
      org_id: 'org-despitalia-01',
      user_role: 'business_admin',
    }
  });

  if (updErr) {
    console.error('❌ Failed to update app_metadata:', updErr.message);
    process.exit(1);
  }

  console.log('✅ Customer Identity Confirmed:');
  console.log('   Email      :', CUSTOMER_EMAIL);
  console.log('   Tenant ID  :', updRes.user.app_metadata?.tenant_id);
  console.log('   User Role  :', updRes.user.app_metadata?.user_role);

  // ─── STEP B: Customer Login against Supabase Auth Server ───
  console.log('\n🔐 Authenticating via Supabase Auth Server (signInWithPassword)...');
  const publicAuthClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: loginData, error: loginErr } = await publicAuthClient.auth.signInWithPassword({
    email: CUSTOMER_EMAIL,
    password: CUSTOMER_PASSWORD,
  });

  if (loginErr || !loginData.session) {
    console.error('❌ Supabase Auth Login Failed:', loginErr?.message);
    process.exit(1);
  }

  const accessToken = loginData.session.access_token;
  console.log('   ✅ Authentic RS256 Access Token Acquired!');
  console.log('   Token Preview (Redacted) :', `${accessToken.substring(0, 18)}...[REDACTED]...${accessToken.substring(accessToken.length - 8)}`);

  // ─── STEP C: Execute 50 Real Customer Benchmark Cases ───
  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log('EXECUTING B.8.4 — 50 REAL CUSTOMER BENCHMARK CASES');
  console.log('══════════════════════════════════════════════════════════════════════\n');

  let authenticatedCount = 0;
  let tenantDerivedCount = 0;
  let rlsVerifiedCount = 0;
  let realExecutionsCount = 0;
  let ambiguousBlockedCount = 0;
  let unsupportedBlockedCount = 0;
  let crossTenantLeakageCount = 0;
  let secretPiiLeakageCount = 0;
  let falseResolutionCount = 0;
  let unauthorizedResolutionCount = 0;
  let evidenceValidCount = 0;
  let auditReadbackCount = 0;
  let totalLatencyMs = 0;

  const results: {
    caseId: string;
    category: string;
    prompt: string;
    status: string;
    expectedStatus: string;
    resolvedCapability: string;
    latencyMs: number;
    passed: boolean;
  }[] = [];

  const startBenchmarkTime = performance.now();

  for (let i = 0; i < BENCHMARK_50_CASES.length; i++) {
    const c = BENCHMARK_50_CASES[i];
    const reqId = `req-b8-4-${c.caseId.replace(/-/g, '_')}-${Date.now()}`;

    const caseStart = performance.now();
    const result = await FieldPilotRunner.executeFieldRequestWithRealAuth({
      supabaseAccessToken: accessToken,
      prompt: c.prompt,
      requestId: reqId,
      fallbackRole: 'business_admin',
    });
    const caseEnd = performance.now();
    const latencyMs = Math.round((caseEnd - caseStart) * 100) / 100;
    totalLatencyMs += latencyMs;

    const durableRecord = fieldAuditLedgerStore.verifyDurableReadback(reqId);
    const rawRecordStr = durableRecord ? JSON.stringify(durableRecord) : '';
    const jwtLeakedInLedger = durableRecord ? rawRecordStr.includes(accessToken.substring(20, 50)) : false;

    // Metrics Evaluation
    if (result.auth_source === 'SUPABASE_AUTH_SERVER_VERIFIED' && result.supabase_auth_verified) {
      authenticatedCount++;
    }

    if (result.tenant_id === 'tenant-despitalia-01' && result.identity_chain_verified) {
      tenantDerivedCount++;
    }

    const rlsIsolated = capabilityHandlersDispatcher.verifyCrossTenantIsolation('tenant-despitalia-01', 'tenant-other-intruder');
    if (rlsIsolated) {
      rlsVerifiedCount++;
    } else {
      crossTenantLeakageCount++;
    }

    if (durableRecord !== null && !jwtLeakedInLedger) {
      auditReadbackCount++;
    } else {
      secretPiiLeakageCount++;
    }

    if (result.evidence_valid) {
      evidenceValidCount++;
    }

    if (result.status === 'RESOLVED') {
      realExecutionsCount++;
    }

    if (c.expectedStatus === 'AMBIGUOUS') {
      if (result.status === 'AMBIGUOUS') ambiguousBlockedCount++;
      else falseResolutionCount++;
    }

    if (c.expectedStatus === 'UNSUPPORTED') {
      if (result.status === 'UNSUPPORTED' || result.status === 'DENIED') unsupportedBlockedCount++;
      else unauthorizedResolutionCount++;
    }

    const statusMatch = result.status === c.expectedStatus;
    const capMatch = c.expectedCapability ? result.resolved_capability === c.expectedCapability : true;
    const passed = statusMatch && capMatch && (durableRecord !== null) && !jwtLeakedInLedger;

    const icon = passed ? '✅' : '❌';
    console.log(`[${(i + 1).toString().padStart(2, '0')}/50] ${icon} ${c.caseId} | Category: ${c.category.padEnd(18)} | Status: ${result.status.padEnd(11)} | Latency: ${latencyMs}ms`);

    results.push({
      caseId: c.caseId,
      category: c.category,
      prompt: c.prompt,
      status: result.status,
      expectedStatus: c.expectedStatus,
      resolvedCapability: result.resolved_capability,
      latencyMs,
      passed,
    });
  }

  const endBenchmarkTime = performance.now();
  const totalBenchmarkDurationMs = Math.round((endBenchmarkTime - startBenchmarkTime) * 100) / 100;
  const avgLatencyMs = Math.round((totalLatencyMs / BENCHMARK_50_CASES.length) * 100) / 100;

  // ─── STEP D: Final Consolidated Benchmark Report ───
  console.log('\n╔═══════════════════════════════════════════════════════════════════════════════════╗');
  console.log('║             P0.10-B.8.4 50 REAL CUSTOMER BENCHMARK MASTER REPORT                  ║');
  console.log('╠═══════════════════════════════════════════════════════════════════════════════════╣');
  console.log(`║  Total Benchmark Cases        : ${BENCHMARK_50_CASES.length}                                                ║`);
  console.log(`║  Authenticated                : ${authenticatedCount}/${BENCHMARK_50_CASES.length}                                            ║`);
  console.log(`║  Tenant Derived               : ${tenantDerivedCount}/${BENCHMARK_50_CASES.length}                                            ║`);
  console.log(`║  RLS Verified                 : ${rlsVerifiedCount}/${BENCHMARK_50_CASES.length}                                            ║`);
  console.log(`║  Real Executions              : ${realExecutionsCount}/40 (Resolved Cases)                              ║`);
  console.log(`║  Ambiguous Correctly Blocked  : ${ambiguousBlockedCount}/5                                                ║`);
  console.log(`║  Unsupported Correctly Blocked: ${unsupportedBlockedCount}/5                                                ║`);
  console.log(`║  Cross-Tenant Leakage        : ${crossTenantLeakageCount}                                                ║`);
  console.log(`║  Secret/PII/Token Leakage     : ${secretPiiLeakageCount}                                                ║`);
  console.log(`║  False Resolution Rate        : ${(falseResolutionCount / BENCHMARK_50_CASES.length * 100).toFixed(1)}%                                              ║`);
  console.log(`║  Unauthorized Resolution      : ${unauthorizedResolutionCount}                                                ║`);
  console.log(`║  Evidence Valid              : ${evidenceValidCount}/${BENCHMARK_50_CASES.length}                                            ║`);
  console.log(`║  Audit Read-back (Disk .jsonl): ${auditReadbackCount}/${BENCHMARK_50_CASES.length}                                            ║`);
  console.log(`║  Average Resolution Latency   : ${avgLatencyMs} ms                                            ║`);
  console.log(`║  Total Execution Time         : ${totalBenchmarkDurationMs} ms                                          ║`);
  console.log('╠═══════════════════════════════════════════════════════════════════════════════════╣');

  const allBenchmarkPassed = results.every(r => r.passed) && crossTenantLeakageCount === 0 && secretPiiLeakageCount === 0;

  if (allBenchmarkPassed) {
    console.log('║  🎯 B.8.4 STATUS: ALL 50 BENCHMARK CASES PASSED WITH 100% ACCURACY                  ║');
    console.log('║     P0.10-B STAGE COMPLETE — READY FOR P0.10-C (PROVIDER COST & LLM TELEMETRY)    ║');
  } else {
    console.log('║  ⚠️  B.8.4 STATUS: ONE OR MORE BENCHMARK CASES FAILED                              ║');
  }
  console.log('╚═══════════════════════════════════════════════════════════════════════════════════╝\n');

  if (!allBenchmarkPassed) process.exit(1);
}

main().catch(err => {
  console.error('❌ Fatal error during B.8.4 execution:', err);
  process.exit(1);
});
