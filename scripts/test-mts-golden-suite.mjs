import { runMTS01FullSuite } from '../src/core/mts/golden-tests/golden-suite.ts';

console.log('🚀 Executing Full MTS-01 Acceptance & Hardening Test Suite (30 Tests)...\n');
const suiteResult = runMTS01FullSuite();

console.log(`📊 Total Tests Executed: ${suiteResult.totalTests}`);
console.log(`- Passed: ${suiteResult.passCount}`);
console.log(`- Failed: ${suiteResult.failCount}`);
console.log(`- Status: ${suiteResult.allPassed ? '✅ ALL 30 TESTS PASSED (100% Verified)' : '❌ SUITE FAILED'}\n`);

console.log('════════════════════════════════════════════════════════════════════════════');
console.log('Detailed Execution Results:');
console.log('════════════════════════════════════════════════════════════════════════════');

suiteResult.results.forEach((r, idx) => {
  const icon = r.passed ? '✅' : '❌';
  console.log(`${idx + 1}. ${icon} [${r.id}] Category: [${r.category}]`);
  console.log(`   Query: "${r.query}"`);
  console.log(`   Expected: ${r.expectedOutcome} | Actual: ${r.actualOutcome}`);
  console.log(`   Rationale: ${r.notes}\n`);
});
