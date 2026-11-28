/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Tenant Boundary Enforcement Test Suite
 * 📁 scripts/test-phase2-tenant-boundary.mjs
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 TESTS:
 * 1. Repository call without TenantContext → Throws TenantContextMissingError
 * 2. Repository call with empty tenant_id → Throws TenantContextMissingError
 * 3. Tenant A accessing Tenant B object → Throws CrossTenantViolationError
 * 4. Valid TenantContext → Passes through cleanly
 * 5. domain_id does NOT replace tenant_id → Throws TenantContextMissingError
 * 6. Ownership assertion succeeds for matching tenant_id
 */

import {
  withTenantGuard,
  assertTenantOwnership,
  TenantContextMissingError,
  CrossTenantViolationError,
} from '../src/core/phase2/tenant-guard.ts';

let passedCount = 0;
let failedCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`✅ ${message}`);
    passedCount++;
  } else {
    console.error(`❌ ${message}`);
    failedCount++;
  }
}

async function runTests() {
  console.log('═══════════════════════════════════════════════════════════════════');
  console.log(' PHASE 2 TENANT SECURITY BOUNDARY TEST SUITE');
  console.log('═══════════════════════════════════════════════════════════════════');

  const mockRepoFn = withTenantGuard(async (ctx, params) => {
    return { success: true, data: params.data, tenant: ctx.tenant_id };
  });

  // Test 1: Call without TenantContext
  try {
    await mockRepoFn(null, { data: 'test' });
    assert(false, 'Test 1: Call without TenantContext should throw error');
  } catch (err) {
    assert(
      err instanceof TenantContextMissingError,
      'Test 1: Throws TenantContextMissingError when context is null'
    );
  }

  // Test 2: Call with missing tenant_id
  try {
    await mockRepoFn({ company_id: 'c1', actor_id: 'u1', actor_role: 'HR_MANAGER' }, { data: 'test' });
    assert(false, 'Test 2: Call with missing tenant_id should throw error');
  } catch (err) {
    assert(
      err instanceof TenantContextMissingError,
      'Test 2: Throws TenantContextMissingError when tenant_id is missing'
    );
  }

  // Test 3: domain_id present but tenant_id missing
  try {
    await mockRepoFn(
      { domain_id: 'd1', company_id: 'c1', actor_id: 'u1', actor_role: 'HR_MANAGER' },
      { data: 'test' }
    );
    assert(false, 'Test 3: domain_id must not replace tenant_id');
  } catch (err) {
    assert(
      err instanceof TenantContextMissingError,
      'Test 3: domain_id is rejected as substitute for tenant_id'
    );
  }

  // Test 4: Cross-Tenant Access attempt
  try {
    const ctxA = { tenant_id: 'tenant-A', company_id: 'c1', actor_id: 'u1', actor_role: 'HR_MANAGER' };
    assertTenantOwnership('tenant-B', ctxA);
    assert(false, 'Test 4: Tenant A accessing Tenant B object should be blocked');
  } catch (err) {
    assert(
      err instanceof CrossTenantViolationError,
      'Test 4: CrossTenantViolationError thrown when Tenant A accesses Tenant B object'
    );
  }

  // Test 5: Valid Tenant Context
  try {
    const validCtx = { tenant_id: 'tenant-A', company_id: 'comp-1', actor_id: 'u1', actor_role: 'HR_MANAGER' };
    const res = await mockRepoFn(validCtx, { data: 'hello' });
    assert(res.success === true && res.tenant === 'tenant-A', 'Test 5: Valid TenantContext passes through cleanly');
  } catch (err) {
    assert(false, `Test 5: Valid context failed unexpectedly: ${err.message}`);
  }

  // Test 6: Valid Ownership assertion
  try {
    const validCtx = { tenant_id: 'tenant-A', company_id: 'comp-1', actor_id: 'u1', actor_role: 'HR_MANAGER' };
    assertTenantOwnership('tenant-A', validCtx);
    assert(true, 'Test 6: Matching tenant_id ownership assertion passed');
  } catch (err) {
    assert(false, `Test 6: Matching ownership assertion failed: ${err.message}`);
  }

  console.log('───────────────────────────────────────────────────────────────────');
  console.log(`TOTAL: ${passedCount + failedCount} | PASSED: ${passedCount} | FAILED: ${failedCount}`);

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests();
