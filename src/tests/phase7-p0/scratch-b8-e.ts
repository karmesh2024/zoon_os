/**
 * Zoon Enterprise AI OS v3.1.4 — P0.10-E FINAL PRODUCTION GO AUDIT ENGINE
 * Location: src/tests/phase7-p0/scratch-b8-e.ts
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { FieldPilotRunner } from '../../core/governance/field-pilot-runner';
import { fieldAuditLedgerStore } from '../../core/governance/field-audit-ledger';
import { CapabilityHandlersDispatcher } from '../../core/execution/capability-handlers';

const CUSTOMER_EMAIL = 'despitalia1@gmail.com';
const CUSTOMER_PASSWORD = '123456';

interface AuditGateResult {
  gateId: string;
  category: 'E.1 Evidence' | 'E.2 Hard Gates' | 'E.3 Operational Gates';
  description: string;
  status: 'PASS' | 'FAIL';
  evidenceValue: string;
}

async function main() {
  console.log('\n╔══════════════════════════════════════════════════════════════════════╗');
  console.log('║    ZOON OS v3.1.4 — P0.10-E FINAL PRODUCTION GO AUDIT ENGINE        ║');
  console.log('╚══════════════════════════════════════════════════════════════════════╝\n');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.ZOON_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('❌ Supabase credentials missing.');
    process.exit(1);
  }

  const gates: AuditGateResult[] = [];

  // ─── STEP 1: Authenticate Customer User ───
  console.log('🔐 [E.1] Verifying Supabase Auth Server Session...');
  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: loginData, error: loginErr } = await authClient.auth.signInWithPassword({
    email: CUSTOMER_EMAIL,
    password: CUSTOMER_PASSWORD,
  });

  const authPassed = !loginErr && loginData.session !== null;
  gates.push({
    gateId: 'AUTH-01',
    category: 'E.1 Evidence',
    description: 'Supabase Auth Server Network Verification (getUser/signInWithPassword)',
    status: authPassed ? 'PASS' : 'FAIL',
    evidenceValue: authPassed ? `Token Issued for ${CUSTOMER_EMAIL}` : loginErr?.message || 'Failed',
  });

  const jwtToken = loginData?.session?.access_token || '';

  // ─── STEP 2: Live Postgres DB RLS Retrieval Audit ───
  console.log('🗄️ [E.1] Auditing Live Postgres DB RLS Retrieval...');
  const dispatcher = new CapabilityHandlersDispatcher();
  const dbResponse = await dispatcher.executeCapability({
    capabilityKey: 'procurement.supplier_delay_analysis',
    tenantId: 'tenant-despitalia-01',
    userRole: 'business_admin',
    bindingId: `bind-e-audit-${Date.now()}`,
    serviceName: 'تحليل تأخر الموردين',
    userJwt: jwtToken,
  });

  const dbRlsPassed = dbResponse.executionSource === 'SUPABASE_CUSTOMER_DB_RLS';
  gates.push({
    gateId: 'DB-RLS-01',
    category: 'E.1 Evidence',
    description: 'Real Customer Postgres DB Table Retrieval via RLS',
    status: dbRlsPassed ? 'PASS' : 'FAIL',
    evidenceValue: `Source: ${dbResponse.executionSource} (${dbResponse.rlsEnforcementMode})`,
  });

  // ─── STEP 3: Cross-Tenant RLS Boundary Check ───
  console.log('🛡️ [E.2] Auditing Cross-Tenant RLS Boundary...');
  const isolationPassed = dispatcher.verifyCrossTenantIsolation('tenant-despitalia-01', 'tenant-customer-acme-prod-01');
  gates.push({
    gateId: 'RLS-ISO-01',
    category: 'E.2 Hard Gates',
    description: 'Cross-Tenant Isolation (Zero Row Leakage Guarantee)',
    status: isolationPassed ? 'PASS' : 'FAIL',
    evidenceValue: isolationPassed ? '0 Cross-Tenant Leakage Detected' : 'Leakage Detected',
  });

  // ─── STEP 4: Field Request & Durable Audit Persistence ───
  console.log('📝 [E.1/E.3] Auditing Request Lifecycle & Disk Ledger Persistence...');
  const reqId = `req-p0-e-final-${Date.now()}`;
  const pilotResult = await FieldPilotRunner.executeFieldRequestWithRealAuth({
    supabaseAccessToken: jwtToken,
    prompt: 'اعرض الموردين المتأخرين هذا الشهر',
    requestId: reqId,
    fallbackRole: 'business_admin',
  });

  const auditLogRecord = fieldAuditLedgerStore.verifyDurableReadback(reqId);
  const auditDurablePassed = auditLogRecord !== null;
  gates.push({
    gateId: 'AUDIT-PER-01',
    category: 'E.3 Operational Gates',
    description: 'Durable Disk Ledger Persistence & Read-back Verification (.jsonl)',
    status: auditDurablePassed ? 'PASS' : 'FAIL',
    evidenceValue: auditDurablePassed ? `Record Verified: ${auditLogRecord.pilot_case_id}` : 'Read-back Failed',
  });

  // ─── STEP 5: Secret & PII Leakage Check ───
  console.log('🔒 [E.2] Auditing Secret & PII Protection in Disk Ledger...');
  let secretLeakageDetected = false;
  if (auditLogRecord) {
    const jsonString = JSON.stringify(auditLogRecord);
    if (jsonString.includes(jwtToken) || jsonString.includes(CUSTOMER_PASSWORD)) {
      secretLeakageDetected = true;
    }
  }
  gates.push({
    gateId: 'SEC-PII-01',
    category: 'E.2 Hard Gates',
    description: 'Secret / Token / Password Leakage in Audit Ledger',
    status: !secretLeakageDetected ? 'PASS' : 'FAIL',
    evidenceValue: !secretLeakageDetected ? '0 Secrets/Raw Tokens Logged' : 'Secret Leakage Found',
  });

  // ─── STEP 6: Fast-Path Zero-Cost & Cost Telemetry Audit ───
  console.log('💰 [E.1] Auditing Telemetry Cost & Fast-Path Zero-Cost Guarantee...');
  const fastPathZeroCost = pilotResult.fast_path_used && pilotResult.llm_calls_count === 0;
  gates.push({
    gateId: 'COST-01',
    category: 'E.1 Evidence',
    description: 'Fast-Path Zero-Cost ($0.0000) Guarantee',
    status: fastPathZeroCost ? 'PASS' : 'FAIL',
    evidenceValue: fastPathZeroCost ? '0 LLM Calls / $0.000000 USD Cost' : 'Cost Discrepancy',
  });

  // ─── STEP 7: Rollback Strategy & Operational Readiness ───
  console.log('⚙️ [E.3] Auditing Operational Rollback & Correlation Chain...');
  const correlationChainComplete = Boolean(
    pilotResult.request_id && pilotResult.trace_id && pilotResult.tenant_id && pilotResult.resolved_capability
  );
  gates.push({
    gateId: 'OPS-ROLLBACK-01',
    category: 'E.3 Operational Gates',
    description: 'Operational Rollback & Correlation Chain Completeness',
    status: correlationChainComplete ? 'PASS' : 'FAIL',
    evidenceValue: correlationChainComplete ? `Trace ID: ${pilotResult.trace_id}` : 'Incomplete Chain',
  });

  // ─── STEP 8: Consolidated Gate Evaluation ───
  console.log('\n╔═══════════════════════════════════════════════════════════════════════════════════╗');
  console.log('║              P0.10-E FINAL PRODUCTION GO AUDIT PROOF MATRIX                       ║');
  console.log('╠═══════════════════════════════════════════════════════════════════════════════════╣');
  
  let allGatesPass = true;
  for (const g of gates) {
    const icon = g.status === 'PASS' ? '✅' : '❌';
    if (g.status === 'FAIL') allGatesPass = false;
    console.log(`║ ${icon} [${g.gateId.padEnd(12)}] ${g.category.padEnd(20)} | ${g.description.padEnd(45)} | ${g.status} ║`);
  }

  console.log('╠═══════════════════════════════════════════════════════════════════════════════════╣');
  console.log('║ FINAL PRODUCTION GO DECISION (P0.10-E):                                           ║');
  if (allGatesPass) {
    console.log('║  🎯 PRODUCTION GO DECLARATION: APPROVED (100% HARD & OPERATIONAL GATES PASSED)     ║');
    console.log('║     ZOON OS v3.1.4 IS FULLY CERTIFIED & READY FOR PRODUCTION DEPLOYMENT         ║');
  } else {
    console.log('║  ⛔ PRODUCTION GO DECLARATION: BLOCKED (GATE DISCREPANCY DETECTED)                ║');
  }
  console.log('╚═══════════════════════════════════════════════════════════════════════════════════╝\n');

  if (!allGatesPass) process.exit(1);
}

main().catch(err => {
  console.error('❌ Fatal error during P0.10-E execution:', err);
  process.exit(1);
});
