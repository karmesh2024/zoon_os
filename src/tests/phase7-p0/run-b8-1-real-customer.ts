/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P0.10-B.8.1 REAL CUSTOMER SMOKE CASE 1
 * File Path: src/tests/phase7-p0/run-b8-1-real-customer.ts
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * PURPOSE: Prove Real Customer Field Evidence — NOT a synthetic benchmark.
 *
 * This script executes Smoke Case 1 using a REAL Supabase Auth access token
 * from a genuine logged-in customer. Authentication is verified against the
 * Supabase Auth Server via network call (supabase.auth.getUser), NOT via
 * any locally-computed HMAC signature.
 *
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  PRODUCTION BOUNDARY: NO HMAC FALLBACK                                 ║
 * ║  If Supabase Auth Server is unavailable → HARD DENY                    ║
 * ║  If token is expired/invalid → HARD DENY                               ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * B.8.1 PASS DEFINITION (all 8 must be true):
 *   ✅ B.8.1.0  Real Customer Identity Chain Proven
 *              (Supabase User → Org → Tenant → Business Role)
 *   ✅ B.8.1.1  auth_source = SUPABASE_AUTH_SERVER_VERIFIED
 *   ✅ B.8.1.2  Server-derived tenant_id (from app_metadata or user_metadata)
 *   ✅ B.8.1.3  RLS Boundary Proven (0 cross-tenant row leakage)
 *   ✅ B.8.1.4  Real Business Execution (capability resolved & handler ran)
 *   ✅ B.8.1.5  Evidence chain & trace privacy intact
 *   ✅ B.8.1.6  Durable audit read-back verified (disk + auth_source in ledger)
 *
 * AUDIT PRIVACY GUARANTEE:
 *   - Raw JWT is NEVER stored in any audit record
 *   - user_id stored as SHA-256 hash only
 *   - Only email domain stored (not full email)
 *   - token_issuer, token_audience, token_exp_utc stored as safe metadata
 *
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * HOW TO RUN:
 *
 *   Option A — Pass token directly via command line:
 *     npx tsx src/tests/phase7-p0/run-b8-1-real-customer.ts <access_token>
 *
 *   Option B — Pass token via environment variable:
 *     SMOKE_CASE_1_ACCESS_TOKEN=eyJhbG... npx tsx ...
 *
 *   (The script auto-loads .env.local and .env from the project root)
 *
 * HOW TO GET A REAL SUPABASE ACCESS TOKEN:
 *
 *   const { data } = await supabase.auth.signInWithPassword({
 *     email: 'customer@your-org.com',
 *     password: 'customer-password'
 *   });
 *   console.log(data.session.access_token);  ← paste this as <access_token>
 *
 *   NOTE: This token is RS256-signed by Supabase. It is NOT the same as
 *   an HMAC-SHA256 token produced by createSignedJwtToken(). Only a real
 *   Supabase Auth token will pass this gate.
 * ═══════════════════════════════════════════════════════════════════════════
 */

import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

import { FieldPilotRunner } from '../../core/governance/field-pilot-runner';
import { fieldAuditLedgerStore } from '../../core/governance/field-audit-ledger';
import { capabilityHandlersDispatcher } from '../../core/execution/capability-handlers';

// ═══════════════════════════════════════════════════════════════════════════
// B.8.1 Configuration
// ═══════════════════════════════════════════════════════════════════════════

const SMOKE_CASE_REQUEST_ID = `req-b8-1-real-${Date.now()}`;
const BUSINESS_PROMPT = 'اعرض الموردين المتأخرين هذا الشهر';

// ═══════════════════════════════════════════════════════════════════════════
// Token Resolution (CLI > env var)
// ═══════════════════════════════════════════════════════════════════════════

function resolveAccessToken(): string | null {
  const cliToken = process.argv[2];
  if (cliToken && cliToken.startsWith('eyJ')) return cliToken.trim();
  const envToken = process.env.SMOKE_CASE_1_ACCESS_TOKEN;
  if (envToken && envToken.startsWith('eyJ')) return envToken.trim();
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════
// Main Execution
// ═══════════════════════════════════════════════════════════════════════════

async function runB81RealCustomer() {
  console.log('\n╔══════════════════════════════════════════════════════════════════════╗');
  console.log('║     ZOON OS v3.1.4 — PHASE P0.10-B.8.1 REAL CUSTOMER SMOKE CASE 1  ║');
  console.log('║     Auth Gate: SUPABASE_AUTH_SERVER_VERIFIED (network round-trip)   ║');
  console.log('║     No HMAC Fallback. Hard Deny if auth server rejects.             ║');
  console.log('╚══════════════════════════════════════════════════════════════════════╝\n');

  const accessToken = resolveAccessToken();

  if (!accessToken) {
    console.error('❌ ERROR: No Supabase Access Token provided.\n');
    console.error('  Option A: npx tsx src/tests/phase7-p0/run-b8-1-real-customer.ts <access_token>');
    console.error('  Option B: SMOKE_CASE_1_ACCESS_TOKEN=eyJhbG... npx tsx ...');
    console.error('\n  How to get an access token:');
    console.error('    const { data } = await supabase.auth.signInWithPassword({ email, password })');
    console.error('    console.log(data.session.access_token)');
    process.exit(1);
  }

  // Safe display: show prefix + suffix only
  const tokenPreview = `${accessToken.substring(0, 20)}...${accessToken.substring(accessToken.length - 10)}`;

  console.log('📋 Pre-flight Configuration');
  console.log('   Request ID       :', SMOKE_CASE_REQUEST_ID);
  console.log('   Business Prompt  :', BUSINESS_PROMPT);
  console.log('   Access Token     :', tokenPreview, '(redacted — never logged)');
  console.log('   Token Length     :', accessToken.length, 'chars');
  console.log('   Supabase URL     :', process.env.NEXT_PUBLIC_SUPABASE_URL || '❌ NOT SET');
  console.log();

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    console.error('❌ FATAL: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set.');
    console.error('   Required for supabase.auth.getUser() server verification call.');
    process.exit(1);
  }

  // ─── Step 1: Pre-flight Supabase Auth Server Verification ─────────────────
  console.log('──────────────────────────────────────────────────────────────────────');
  console.log('STEP 1 — Supabase Auth Server Verification (network call)...');
  const verificationResult = await FieldPilotRunner.verifyWithSupabaseAuthServer(accessToken);

  if (!verificationResult.valid) {
    console.error('\n❌ SUPABASE AUTH SERVER REJECTED THE TOKEN');
    console.error('   Error           :', verificationResult.error);
    console.error('   Auth Source     :', verificationResult.authSource);
    console.error('   Token Issuer    :', verificationResult.tokenIssuer || 'unknown');
    console.error('   Token Audience  :', verificationResult.tokenAudience || 'unknown');
    console.error('\n   B.8.1 requires a valid access_token from supabase.auth.signInWithPassword().');
    console.error('   Synthetic HMAC tokens are NOT accepted in this path.');
    process.exit(1);
  }

  // ─── Step 2: Print B.8.1.0 Identity Chain ─────────────────────────────────
  console.log('\n──────────────────────────────────────────────────────────────────────');
  console.log('STEP 2 — B.8.1.0 Identity Chain Verification...');
  console.log();

  const identityChainProven =
    verificationResult.metadataSource === 'APP_METADATA' ||
    verificationResult.metadataSource === 'USER_METADATA';

  const metadataTrustLabel = {
    'APP_METADATA': '🟢 APP_METADATA (admin-set via service role — highest trust)',
    'USER_METADATA': '🟡 USER_METADATA (set at signup — medium trust)',
    'FALLBACK':      '🔴 FALLBACK (derived from user.id — low trust, tenant not explicitly set)',
  }[verificationResult.metadataSource || 'FALLBACK'];

  console.log('   Identity Chain:');
  console.log('   ┌─────────────────────────────────────────────────────────┐');
  console.log('   │ Supabase User (Auth Server Confirmed)                   │');
  console.log('   │   └─ User ID (hash) :', verificationResult.userId
    ? `${verificationResult.userId.substring(0, 8)}... (hashed in audit)` : 'N/A');
  console.log('   │   └─ Email Domain   :', verificationResult.emailDomain || '(not available)');
  console.log('   │                                                         │');
  console.log('   │ Customer Organization                                   │');
  console.log('   │   └─ Tenant ID     :', verificationResult.tenantId || `derived-from-user-id`);
  console.log('   │   └─ Org ID        :', verificationResult.orgId || '(same as tenant)');
  console.log('   │                                                         │');
  console.log('   │ Business Role                                           │');
  console.log('   │   └─ Role          :', verificationResult.userRole || '(fallback: business_admin)');
  console.log('   │   └─ Claim Source  :', metadataTrustLabel);
  console.log('   └─────────────────────────────────────────────────────────┘');
  console.log();
  console.log('   Auth Source      :', verificationResult.authSource);
  console.log('   Token Issuer     :', verificationResult.tokenIssuer || 'N/A');
  console.log('   Token Audience   :', verificationResult.tokenAudience || 'N/A');
  console.log('   Token Exp (UTC)  :', verificationResult.tokenExpUtc || 'N/A');
  console.log('   Identity Chain   :', identityChainProven ? '✅ PROVEN' : '⚠️  PARTIAL (tenant not in metadata)');

  // ─── Step 3: RLS Cross-Tenant Isolation Pre-check ─────────────────────────
  const derivedTenantId = verificationResult.tenantId ||
    `tenant-${verificationResult.userId!.substring(0, 8)}`;

  console.log('\n──────────────────────────────────────────────────────────────────────');
  console.log('STEP 3 — RLS Cross-Tenant Isolation Pre-check...');
  const crossTenantIsolated = capabilityHandlersDispatcher.verifyCrossTenantIsolation(
    derivedTenantId,
    `tenant-other-intruder-${Date.now()}`
  );
  console.log('   RLS Cross-Tenant Deny  :', crossTenantIsolated
    ? '✅ PASSED (0 row leakage)'
    : '❌ FAILED');

  // ─── Step 4: Execute Field Request via B.8.1 Production Entry Point ────────
  console.log('\n──────────────────────────────────────────────────────────────────────');
  console.log('STEP 4 — Executing via executeFieldRequestWithRealAuth (production gate)...');
  console.log('   NOTE: Raw JWT does NOT enter the pipeline from this point forward.');

  const result = await FieldPilotRunner.executeFieldRequestWithRealAuth({
    supabaseAccessToken: accessToken,
    prompt: BUSINESS_PROMPT,
    requestId: SMOKE_CASE_REQUEST_ID,
    fallbackRole: 'business_admin',
  });

  // ─── Step 5: Runtime Metrics ───────────────────────────────────────────────
  console.log('\n──────────────────────────────────────────────────────────────────────');
  console.log('                        RUNTIME METRICS');
  console.log('──────────────────────────────────────────────────────────────────────');
  console.log('Success                            :', result.success);
  console.log('Request ID                         :', result.request_id);
  console.log('Trace ID                           :', result.trace_id);
  console.log('Derived Tenant ID                  :', result.tenant_id);
  console.log('Resolved Capability                :', result.resolved_capability);
  console.log('Resolution Status                  :', result.status);
  console.log('Fast Path Used (0 LLM)             :', result.fast_path_used);
  console.log('LLM Calls Count                    :', result.llm_calls_count);
  console.log('LLM Purpose                        :', result.llm_purpose);
  console.log('Evidence Chain Validated           :', result.evidence_valid);
  console.log('Auth Source                        :', result.auth_source);
  console.log('Supabase Auth Verified             :', result.supabase_auth_verified);
  console.log('Identity Chain Verified            :', result.identity_chain_verified);
  console.log('JWT Claims Verified (in audit)     :', result.field_audit_record.jwt_claims_verified);
  console.log('User ID Hash (in audit)            :', result.field_audit_record.user_id_hash?.substring(0, 16) + '...');
  console.log('Token Issuer (in audit)            :', result.field_audit_record.token_issuer);
  console.log('Token Audience (in audit)          :', result.field_audit_record.token_audience);
  console.log('Token Exp UTC (in audit)           :', result.field_audit_record.token_exp_utc);
  console.log('Identity Chain Source              :', result.field_audit_record.identity_chain?.metadata_source);
  console.log('Local Resolution Latency           :', result.local_resolution_latency_ms, 'ms');
  console.log('End-to-End Execution Latency       :', result.end_to_end_latency_ms, 'ms');
  console.log('Execution Source                   :', result.business_result?.executionSource);
  console.log('RLS Enforcement Mode               :', result.business_result?.rlsEnforcementMode);

  console.log('\n--- BUSINESS RESULT PAYLOAD ---');
  console.log(JSON.stringify(result.business_result, null, 2));

  console.log('\n--- TRACE PRIVACY SHIELDED AUDIT VIEW ---');
  console.log(JSON.stringify(result.view_role_trace, null, 2));

  console.log('\n--- IDENTITY CHAIN IN AUDIT RECORD ---');
  console.log(JSON.stringify(result.field_audit_record.identity_chain, null, 2));

  // ─── Step 6: Independent Durable Audit Ledger Read-back ───────────────────
  console.log('\n──────────────────────────────────────────────────────────────────────');
  console.log('      INDEPENDENT DURABLE AUDIT LEDGER READ-BACK VERIFICATION');
  console.log('──────────────────────────────────────────────────────────────────────');

  const durableRecord = fieldAuditLedgerStore.verifyDurableReadback(SMOKE_CASE_REQUEST_ID);

  if (durableRecord) {
    console.log('Durable Disk File Read-back (.jsonl) : ✅ PASS');
    console.log('  Persisted Case ID                  :', durableRecord.pilot_case_id);
    console.log('  Persisted Timestamp                :', durableRecord.timestamp);
    console.log('  Persisted Auth Source              :', durableRecord.auth_source);
    console.log('  Persisted JWT Verified             :', durableRecord.jwt_claims_verified);
    console.log('  Persisted User ID Hash             :', durableRecord.user_id_hash?.substring(0, 16) + '...');
    console.log('  Persisted Identity Chain Verified  :', durableRecord.identity_chain_verified);
    console.log('  Persisted Token Issuer             :', durableRecord.token_issuer);
    // Confirm: raw JWT NOT in the record
    const rawRecord = JSON.stringify(durableRecord);
    const jwtLeaked = rawRecord.includes(accessToken.substring(20, 50));
    console.log('  Raw JWT NOT in ledger              :', jwtLeaked ? '❌ JWT LEAKED' : '✅ CONFIRMED');
  } else {
    console.log('Durable Disk File Read-back (.jsonl) : ❌ FAILED — record not found');
  }

  // ─── Step 7: B.8.1 Master Verification Checklist ─────────────────────────
  console.log('\n╔══════════════════════════════════════════════════════════════════════╗');
  console.log('║     P0.10-B.8.1 REAL CUSTOMER SMOKE CASE — MASTER CHECKLIST         ║');
  console.log('╠══════════════════════════════════════════════════════════════════════╣');

  const rawRecord = durableRecord ? JSON.stringify(durableRecord) : '';
  const jwtLeakedInLedger = durableRecord
    ? rawRecord.includes(accessToken.substring(20, 50))
    : false;

  const checks: [string, boolean, string][] = [
    [
      'B.8.1.0  Identity Chain: Supabase User→Org→Tenant→Role',
      result.identity_chain_verified,
      result.field_audit_record.identity_chain?.metadata_source || 'FALLBACK',
    ],
    [
      'B.8.1.1  auth_source = SUPABASE_AUTH_SERVER_VERIFIED',
      result.auth_source === 'SUPABASE_AUTH_SERVER_VERIFIED',
      result.auth_source,
    ],
    [
      'B.8.1.2  Server-derived tenant_id (not from client)',
      result.tenant_id !== 'UNVERIFIED' && result.tenant_id !== 'UNBOUND',
      result.tenant_id,
    ],
    [
      'B.8.1.3  RLS Cross-Tenant Deny Proven (0 row leakage)',
      crossTenantIsolated,
      crossTenantIsolated ? 'PASSED' : 'FAILED',
    ],
    [
      'B.8.1.4  Capability resolved & handler executed',
      result.status === 'RESOLVED' && result.success,
      result.resolved_capability,
    ],
    [
      'B.8.1.5  Evidence chain & trace privacy intact',
      result.evidence_valid,
      result.trace_id,
    ],
    [
      'B.8.1.6  Durable audit ledger read-back verified',
      durableRecord !== null,
      durableRecord ? durableRecord.pilot_case_id : 'NOT FOUND',
    ],
    [
      'B.8.1.6+ Audit privacy: Raw JWT NOT stored in ledger',
      durableRecord !== null && !jwtLeakedInLedger,
      !jwtLeakedInLedger ? 'JWT_EXCLUDED_CONFIRMED' : 'JWT_LEAKED',
    ],
  ];

  let allPassed = true;
  for (const [label, passed, detail] of checks) {
    const icon = passed ? '✅' : '❌';
    const labelTrunc = label.substring(0, 54).padEnd(54);
    console.log(`║ ${icon} ${labelTrunc} ║`);
    if (!passed) {
      allPassed = false;
      console.log(`║     Detail: ${String(detail).substring(0, 64).padEnd(64)} ║`);
    }
  }

  console.log('╠══════════════════════════════════════════════════════════════════════╣');

  if (allPassed) {
    console.log('║  🎯 B.8.1 STATUS: ALL CHECKS PASSED                                  ║');
    console.log('║     REAL CUSTOMER EVIDENCE PROVEN — READY FOR B.8.2                 ║');
  } else {
    console.log('║  ⚠️  B.8.1 STATUS: SOME CHECKS FAILED — review output above          ║');
    console.log('║     DO NOT mark B.8.1 as [x] until all checks are green              ║');
  }

  console.log('╚══════════════════════════════════════════════════════════════════════╝\n');

  if (!allPassed) process.exit(1);
}

runB81RealCustomer().catch(err => {
  console.error('\n❌ Fatal Error in B.8.1 Real Customer Runner:', err);
  process.exit(1);
});
