#!/usr/bin/env node
/**
 * Zoon database dependency boundary guard.
 *
 * Prevents new generic/legacy Supabase dependencies from entering trusted
 * Zoon server modules. Existing debt is narrowly allowlisted and reported.
 * Run: npm run check:zoon-boundary
 * Strict migration gate: node scripts/check-zoon-db-boundary.mjs --strict
 */
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const ROOT = process.cwd();
const EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const GUARDED_ROOTS = [
  "src/lib/auth",
  "src/lib/database",
  "src/lib/supabase/zoon-config.ts",
  "src/lib/supabase/zoon-admin.ts",
  "src/core/security",
  "src/core/phase2",
  "src/core/execution",
  "src/core/mother-core",
  "src/core/desktop",
  "src/core/evals",
  "src/core/safety",
  "src/core/smith",
  "src/services/mother-core",
];

// Debt is explicit and bounded. Each allowance is a maximum count of a
// specific violation class in one file, not a blanket exemption for the file.
const LEGACY_ALLOWLIST = {
  "src/core/phase2/supabase-agent-registry.ts": { "generic-supabase-import": 1 },
  "src/core/phase2/agent-handle-resolver.ts": { "generic-supabase-import": 1 },
  "src/core/phase2/agent-runtime-adapter.ts": { "generic-supabase-import": 1 },
  "src/core/execution/state-manager.ts": { "direct-supabase-client": 1 },
  "src/core/execution/capability-handlers.ts": {
    "generic-supabase-import": 1,
    "direct-supabase-client": 1
  },
  "src/core/safety/queue-processor.ts": { "generic-supabase-import": 1 },
  "src/core/smith/SupabaseMemory.ts": { "generic-supabase-import": 1 }
};

const GENERIC_IMPORT = /(?:from\s*|import\s*\()\s*["'](?:@\/lib\/supabase(?:Admin)?(?:\/admin)?|(?:\.{1,2}\/)+lib\/supabase(?:Admin)?(?:\/admin)?|(?:\.{1,2}\/)+src\/lib\/supabase(?:Admin)?(?:\/admin)?)["']/;
const GENERIC_ENV_ACCESS = /\bprocess\s*\.\s*env\s*(?:\.\s*(?:SUPABASE_SERVICE_ROLE_KEY|SUPABASE_URL|NEXT_PUBLIC_SUPABASE_URL)\b|\[\s*[\"'](?:SUPABASE_SERVICE_ROLE_KEY|SUPABASE_URL|NEXT_PUBLIC_SUPABASE_URL)[\"']\s*\])/g;
const DIRECT_CLIENT = /\bcreateClient\s*\(/;
const SUPABASE_PACKAGE_IMPORT = /import\s*\{[^}]*\bcreateClient\b[^}]*\}\s*from\s*["']@supabase\/supabase-js["']/s;

function countMatches(source, regex) {
  return [...source.matchAll(new RegExp(regex.source, "g"))].length;
}

function detect(source, relativePath) {
  const found = [];
  const importCount = countMatches(source, GENERIC_IMPORT);
  if (importCount) found.push({ path: relativePath, kind: "generic-supabase-import", count: importCount });

  const isTestSource = /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(relativePath);
  const envCount = isTestSource ? 0 : countMatches(source, GENERIC_ENV_ACCESS);
  if (envCount) found.push({ path: relativePath, kind: "generic-supabase-env", count: envCount });

  const approvedZoonFactories = new Set([
    "src/lib/supabase/zoon-admin.ts",
    "src/services/mother-core/mc-supabase-client.ts",
    // Uses the ZOON-specific public config and anon key only to verify Auth tokens.
    "src/lib/auth/get-current-user.ts"
  ]);
  const isApprovedZoonFactory = approvedZoonFactories.has(relativePath);
  if (!isApprovedZoonFactory && SUPABASE_PACKAGE_IMPORT.test(source) && DIRECT_CLIENT.test(source)) {
    found.push({ path: relativePath, kind: "direct-supabase-client", count: 1 });
  }
  return found;
}

function walk(target) {
  if (!fs.existsSync(target)) return [];
  const stat = fs.statSync(target);
  if (stat.isFile()) return EXTENSIONS.has(path.extname(target)) ? [target] : [];
  return fs.readdirSync(target, { withFileTypes: true })
    .filter(entry => !["node_modules", ".next", "dist", "build", "coverage"].includes(entry.name))
    .flatMap(entry => walk(path.join(target, entry.name)));
}

function runSelfTest() {
  const clean = "import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';";
  const generic = "import { supabaseAdmin } from '@/lib/supabase';";
  const direct = "import { createClient } from '@supabase/supabase-js'; const db = createClient(url, key);";
  assert.equal(detect(clean, "src/core/security/example.ts").length, 0);
  assert.equal(detect("import { getSupabaseAdmin } from '../../lib/supabase/zoon-admin';", "src/core/security/example.ts").length, 0);
  assert.equal(detect(generic, "src/core/security/example.ts")[0].kind, "generic-supabase-import");
  assert.equal(detect(direct, "src/core/security/example.ts")[0].kind, "direct-supabase-client");
  assert.equal(detect(direct, "src/lib/supabase/zoon-admin.ts").length, 0);
  assert.equal(detect(direct, "src/services/mother-core/mc-supabase-client.ts").length, 0);
  assert.equal(detect("process.env.SUPABASE_SERVICE_ROLE_KEY", "src/lib/database/example.ts")[0].kind, "generic-supabase-env");
  assert.equal(detect("process.env.NEXT_PUBLIC_SUPABASE_URL", "src/lib/auth/example.test.ts").length, 0);
  assert.equal(detect("const pattern = \"SUPABASE_SERVICE_ROLE_KEY\";", "src/core/safety/output-guard.ts").length, 0);
  assert.equal(detect(direct, "src/lib/auth/get-current-user.ts").length, 0);
  assert.equal(detect("process.env.NEXT_PUBLIC_SUPABASE_URL", "src/lib/auth/example.ts")[0].kind, "generic-supabase-env");
  console.log("Zoon boundary guard self-test: 11/11 passed");
}

if (process.argv.includes("--self-test")) {
  runSelfTest();
  process.exit(0);
}

runSelfTest();
const files = [...new Set(GUARDED_ROOTS.flatMap(item => walk(path.join(ROOT, item))))];
const violations = files.flatMap(file => {
  const relative = path.relative(ROOT, file).split(path.sep).join("/");
  return detect(fs.readFileSync(file, "utf8"), relative);
});

const newViolations = [];
const knownDebt = [];
for (const violation of violations) {
  const allowance = LEGACY_ALLOWLIST[violation.path]?.[violation.kind] ?? 0;
  if (allowance > 0 && violation.count <= allowance) knownDebt.push(violation);
  else newViolations.push(violation);
}

console.log(`Scanned ${files.length} files in guarded Zoon authority roots.`);
if (knownDebt.length) {
  console.warn("Known legacy boundary debt (allowlisted; not considered remediated):");
  for (const item of knownDebt) console.warn(`  - ${item.path}: ${item.kind} x${item.count}`);
}
if (newViolations.length) {
  console.error("Unapproved database-boundary violations:");
  for (const item of newViolations) console.error(`  - ${item.path}: ${item.kind} x${item.count}`);
  process.exitCode = 1;
} else if (process.argv.includes("--strict") && knownDebt.length) {
  console.error(`Strict mode failed: ${knownDebt.length} known legacy violation(s) remain.`);
  process.exitCode = 1;
} else {
  console.log("No unapproved Zoon database-boundary violations found.");
  console.log("Note: allowlisted legacy debt remains blocked from B0 closure until removed.");
}
