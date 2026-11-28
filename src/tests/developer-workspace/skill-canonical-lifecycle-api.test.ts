/**
 * Zoon Enterprise AI OS — Skill Canonical Component Lifecycle API Acceptance Suite
 *
 * 🔒 Phase UX-02B: Skill (ai_skills) Canonical Component Lifecycle Verification
 *
 * Tests real Next.js API route handlers (GET, POST) with real NextRequest instances
 * against an in-memory mock DB that mirrors ai_skills + ai_skill_functions structure.
 *
 * Verification target: src/app/api/zoon/skills/route.ts (GET + POST)
 *
 * Two Authorization Tracks Verified:
 *  - Track A (Gates 1–13): Core handler lifecycle flows. Authorized gates in Track A use
 *    Test-Harness Header Override (`x-test-authorized-project`, B.2 path in resolveTrustedActorScope).
 *    CLARIFICATION ON PROVENANCE LABEL: That harness override is a TEST_HARNESS_OVERRIDE only
 *    (not real database verification), even though `trusted-actor-context.ts` currently assigns
 *    the string `'DATABASE_VERIFIED_MEMBERSHIP'` internally when `NODE_ENV === 'test'`.
 *  - Track B (Gates 14A–14D): Real DB Membership Path (`dev_projects`, B.1 path) with ZERO
 *    `x-test-authorized-project` headers, exercising `dev_projects` lookup directly.
 *
 * Gate Summary:
 *  Gate   1: Unauthenticated GET → 401
 *  Gate   2: Unauthenticated POST → 401
 *  Gate   3: Developer without membership reads GET → sees only system templates, no project skills
 *  Gate   4: Developer without membership attempts POST → 403 Fail-Closed
 *  Gate   5: Developer with Alpha Test-Harness auth reads Alpha skills → success + system templates visible
 *  Gate   6: Developer with Alpha Test-Harness auth reads GET → Beta skills NOT visible (zero leak)
 *  Gate   7: Authorized Skill creation in Alpha project → success, server-assigned project_id in DB
 *  Gate   8: Forged project Header (Alpha user sends x-project-id: Beta) → 403 on POST
 *  Gate   9: Skill creation with child functions → Skill and functions persisted consistently via Bulk insert
 *  Gate  10: Partial creation failure (function Bulk insert fails) → no orphan Skill AND no orphan Functions
 *  Gate  11: Duplicate Skill name in same project → 409 SKILL_NAME_CONFLICT
 *  Gate  12: Admin without specific project → sees only system templates (no cross-project leak)
 *  Gate  13: Compensating Delete failure simulation → PARTIAL_CREATION_CLEANUP_FAILED + logged
 *  Gate 14A: DB Membership (`dev_projects` only) — Alpha GET & POST succeed without test-harness header
 *  Gate 14B: DB Membership (`dev_projects` only) — Alpha member denied Beta GET leak & Beta POST (403)
 *  Gate 14C: DB Membership (`dev_projects` only) — Mismatched `developer_id` denied Alpha GET & POST (403)
 *  Gate 14D: DB Membership (`dev_projects` only) — Revoked membership denied even with `x-project-id` header/body
 *
 * File Path: src/tests/developer-workspace/skill-canonical-lifecycle-api.test.ts
 */

import { NextRequest } from 'next/server';
import { resolveTrustedActorScope } from '@/domains/developer-platform/trusted-actor-context';

// ── IN-MEMORY DB SIMULATOR (mirrors ai_skills + ai_skill_functions) ──────────
interface MockSkillRow {
  id: string;
  name: string;
  label?: string;
  description?: string;
  type?: string;
  category?: string;
  source?: string;
  pipeline_id?: string | null;
  is_active?: boolean;
  is_system?: boolean;
  scope?: string;
  project_id?: string | null;
  organization_id?: string | null;
  allowed_tenant_scopes?: string[];
  input_schema?: any;
  webhook_url?: string | null;
  code_content?: string | null;
  icon?: string | null;
  created_at: string;
  updated_at?: string;
}

interface MockFnRow {
  id: string;
  name: string;
  skill_id: string | null;
  project_id?: string | null;
  organization_id?: string | null;
  label?: string;
  description?: string;
  handler_id?: string;
  type?: string;
  input_schema?: any;
  is_active?: boolean;
  created_at: string;
  updated_at?: string;
}

const mockSkillsDb: MockSkillRow[] = [
  {
    id: 'system_skill_base_01',
    name: 'system_financial_analysis',
    label: 'نظام تحليل مالي أساسي',
    description: 'قالب نظام لتحليل البيانات المالية',
    category: 'financial-management',
    is_active: true,
    is_system: true,
    project_id: null,
    organization_id: 'SYSTEM_GLOBAL',
    allowed_tenant_scopes: ['system', '*'],
    created_at: new Date('2026-01-01').toISOString(),
  },
];
const mockFunctionsDb: MockFnRow[] = [];

// Track whether the cleanup (Compensating Delete) should be forced to fail
let forceCleanupFailure = false;
// Track logged compensation failures
const loggedIncidents: any[] = [];
const originalConsoleError = console.error;

// ── MOCK CONTROL: dev_projects membership & call telemetry ────────────────────
// Default: null (no DB membership). Tests in Track B (Gate 14A–14D) set this
// to a real row to exercise the B.1 path in resolveTrustedActorScope,
// bypassing the x-test-authorized-project (B.2) test harness entirely.
//
// PROVENANCE NAMING NOTICE (Track A vs Track B):
// - Track A uses `x-test-authorized-project` (Test-Harness Authorization Override).
//   In production files (untouched per freeze directive), `trusted-actor-context.ts`
//   assigns the literal string `'DATABASE_VERIFIED_MEMBERSHIP'` in `NODE_ENV === 'test'`,
//   and `skills/route.ts` checks that literal. In this test suite, Track A headers are
//   explicitly labeled `TEST_HARNESS_OVERRIDE` — NOT database verification.
// - Track B verifies genuine DB membership lookup (`dev_projects` query path B.1)
//   without `x-test-authorized-project`.
let mockDevProjectsRow: { project_id: string; developer_id: string } | null = null;

// Telemetry logs to verify handler SQL invocation behavior (no assumptions)
const functionInsertCallArgs: MockFnRow[][] = [];
const devProjectsQueryLog: Array<{
  projectId: string | null;
  developerId: string | null;
  matched: boolean;
}> = [];

// ── MOCK: @/lib/supabase/admin ────────────────────────────────────────────────
jest.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'ai_skills') {
        return buildSkillsMockClient();
      }
      if (table === 'ai_skill_functions') {
        return buildFunctionsMockClient();
      }
      if (table === 'dev_projects') {
        // B.1 path: controlled per-test to simulate real DB membership lookups.
        // Matches the query in trusted-actor-context.ts:
        //   .from('dev_projects').select('project_id, developer_id')
        //   .eq('project_id', projectId).eq('developer_id', userId).maybeSingle()
        return buildDevProjectsMockClient();
      }
      // Any other table: empty / no-op
      return {
        select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
      };
    },
  }),
}));

function buildSkillsMockClient() {
  return {
    select: (cols: string = '*') => {
      let filtered = [...mockSkillsDb];
      const chain: any = {
        or: (condition: string) => {
          const parts = condition.split(',').map((p: string) => p.trim());
          filtered = filtered.filter((row) =>
            parts.some((part) => {
              if (part === 'is_system.eq.true') return row.is_system === true;
              if (part.startsWith('project_id.eq.')) {
                const val = part.replace('project_id.eq.', '');
                return row.project_id === val;
              }
              return false;
            })
          );
          return chain;
        },
        eq: (col: string, val: any) => {
          filtered = filtered.filter((r: any) => r[col] === val);
          return chain;
        },
        order: (_col: string, _opts?: any) =>
          Promise.resolve({
            data: filtered.map((s) => ({
              ...s,
              ai_skill_functions: mockFunctionsDb.filter((f) => f.skill_id === s.id),
            })),
            error: null,
          }),
        maybeSingle: async () => {
          const row = filtered[0] || null;
          if (!row) return { data: null, error: null };
          return {
            data: { ...row, ai_skill_functions: mockFunctionsDb.filter((f) => f.skill_id === row.id) },
            error: null,
          };
        },
        single: async () => {
          if (filtered.length === 0) return { data: null, error: new Error('Not found') };
          const row = filtered[0];
          return {
            data: { ...row, ai_skill_functions: mockFunctionsDb.filter((f) => f.skill_id === row.id) },
            error: null,
          };
        },
      };
      return chain;
    },
    insert: (payload: MockSkillRow) => ({
      select: (_cols?: string) => ({
        single: async () => {
          // Check name uniqueness
          const conflict = mockSkillsDb.find((r) => r.name === payload.name);
          if (conflict) {
            return { data: null, error: { message: `duplicate key value violates unique constraint: name=${payload.name}` } };
          }
          const newRow: MockSkillRow = {
            ...payload,
            id: payload.id || `skill_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            created_at: new Date().toISOString(),
          };
          mockSkillsDb.push(newRow);
          return { data: { id: newRow.id, name: newRow.name, project_id: newRow.project_id, organization_id: newRow.organization_id }, error: null };
        },
      }),
    }),
    delete: () => {
      let deleteId: string | null = null;
      let deleteProj: string | null = null;
      const chain: any = {
        eq: (col: string, val: string) => {
          if (col === 'id') deleteId = val;
          if (col === 'project_id') deleteProj = val;
          return chain;
        },
        // Supabase delete chain resolves when awaited
        then: (resolve: any) => {
          if (forceCleanupFailure) {
            forceCleanupFailure = false; // reset for next test
            return resolve({ data: null, error: { message: 'DB_SIMULATED_CLEANUP_FAILURE' } });
          }
          const idx = mockSkillsDb.findIndex((r) => {
            const idMatch = r.id === deleteId;
            const projMatch = !deleteProj || r.project_id === deleteProj;
            return idMatch && projMatch;
          });
          if (idx >= 0) mockSkillsDb.splice(idx, 1);
          return resolve({ data: null, error: null });
        },
      };
      return chain;
    },
  };
}

function buildFunctionsMockClient() {
  return {
    insert: (payload: MockFnRow | MockFnRow[]) => {
      const rows = Array.isArray(payload) ? payload : [payload];
      // Record every call made by the handler so tests can verify single Bulk insert
      // vs multi-call loops.
      functionInsertCallArgs.push(rows);

      // Simulate atomic multi-row INSERT failure if any row has name starting with '__FAIL__'.
      // The failure is returned BEFORE any row is pushed to mockFunctionsDb,
      // mirroring PostgreSQL statement-level atomicity for a single bulk INSERT.
      const hasFailure = rows.some((r) => r.name?.startsWith('__FAIL__'));
      if (hasFailure) {
        return Promise.resolve({ data: null, error: { message: 'SIMULATED_FUNCTION_INSERT_FAILURE' } });
      }
      rows.forEach((row) => {
        const newRow: MockFnRow = {
          ...row,
          id: row.id || `fn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          created_at: new Date().toISOString(),
        };
        mockFunctionsDb.push(newRow);
      });
      return Promise.resolve({ data: null, error: null });
    },
  };
}

function buildDevProjectsMockClient() {
  // Mirrors the query in trusted-actor-context.ts B.1:
  //   .from('dev_projects')
  //   .select('project_id, developer_id')
  //   .eq('project_id', projectId)
  //   .eq('developer_id', userId)
  //   .maybeSingle()
  let filterProjectId: string | null = null;
  let filterDeveloperId: string | null = null;

  const chain: any = {
    select: (_cols: string) => chain,
    eq: (col: string, val: string) => {
      if (col === 'project_id') filterProjectId = val;
      if (col === 'developer_id') filterDeveloperId = val;
      return chain;
    },
    maybeSingle: async () => {
      const matched = Boolean(
        mockDevProjectsRow &&
        mockDevProjectsRow.project_id === filterProjectId &&
        mockDevProjectsRow.developer_id === filterDeveloperId
      );
      devProjectsQueryLog.push({
        projectId: filterProjectId,
        developerId: filterDeveloperId,
        matched,
      });
      if (matched) {
        return { data: mockDevProjectsRow, error: null };
      }
      return { data: null, error: null };
    },
  };
  return chain;
}

// ── Import handlers AFTER mocks are set up ───────────────────────────────────
import { GET, POST } from '@/app/api/zoon/skills/route';

// ── Test constants ────────────────────────────────────────────────────────────
const PROJ_ALPHA = 'proj_alpha_procurement_001';
const PROJ_BETA = 'proj_beta_hospital_hr_002';
const ORG_ALPHA = 'شركة ألفا للمقاولات';
const ORG_BETA = 'مستشفى بيتا التخصصي';
const DEV_ALPHA_ID = 'user_dev_alpha_01';
const DEV_BETA_ID = 'user_dev_beta_99';
const DEV_NO_MEMBER_ID = 'user_dev_no_membership_55';

jest.setTimeout(15000);

// ─────────────────────────────────────────────────────────────────────────────
describe('UX-02B: Track A — Skill Canonical Lifecycle API Acceptance Suite (Gates 1–13, Test-Harness Auth)', () => {

  let createdAlphaSkillId: string;

  beforeAll(() => {
    // Intercept console.error to capture operational incident logs
    console.error = (...args: any[]) => {
      loggedIncidents.push(args);
      originalConsoleError(...args);
    };
  });

  afterAll(() => {
    console.error = originalConsoleError;
  });

  // ── AUTHENTICATION GATES ───────────────────────────────────────────────────

  it('Gate 1: Unauthenticated GET is rejected with 401 AUTH_REQUIRED', async () => {
    const req = new NextRequest(
      `http://localhost:3000/api/zoon/skills?projectId=${PROJ_ALPHA}`
      // No x-test-user-id or Supabase session header
    );
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(body.code).toBe('AUTH_REQUIRED');
  });

  it('Gate 2: Unauthenticated POST is rejected with 401 AUTH_REQUIRED', async () => {
    const req = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-project-id': PROJ_ALPHA },
      body: JSON.stringify({ name: 'unauthenticated_skill_attempt', category: 'test' }),
    });
    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(body.code).toBe('AUTH_REQUIRED');
  });

  // ── UNAUTHENTICATED PROJECT SCOPING ───────────────────────────────────────

  it('Gate 3: Developer without project membership doing GET sees only system templates — no project skills', async () => {
    // First ensure there IS a project skill in Alpha (pre-seeded in mock)
    // The user is authenticated (has test-user-id) but has NO x-test-authorized-project
    const req = new NextRequest(
      `http://localhost:3000/api/zoon/skills?projectId=${PROJ_ALPHA}`,
      {
        headers: {
          'x-test-user-id': DEV_NO_MEMBER_ID,
          'x-project-id': PROJ_ALPHA,
          // No x-test-authorized-project → provenance = DECLARED_BY_WORKSPACE
        },
      }
    );
    const res = await GET(req);
    const skills = await res.json();

    expect(res.status).toBe(200);
    expect(Array.isArray(skills)).toBe(true);

    // Must see system templates
    const systemSkill = skills.find((s: any) => s.id === 'system_skill_base_01');
    expect(systemSkill).toBeDefined();

    // Must NOT see any project-scoped skill (project_id !== null)
    const projectSkills = skills.filter((s: any) => s.project_id !== null && !s.is_system);
    expect(projectSkills.length).toBe(0);
  });

  it('Gate 4: Developer without project membership attempting POST is rejected (403 Fail-Closed)', async () => {
    const req = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_NO_MEMBER_ID,
        'x-project-id': PROJ_ALPHA,
        // No x-test-authorized-project → will fail membership check → 403
      },
      body: JSON.stringify({
        name: 'unauthorized_skill_attempt',
        category: 'financial-management',
      }),
    });
    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe('PROJECT_MUTATION_MEMBERSHIP_REQUIRED');
  });

  // ── AUTHORIZED READ SCOPING ───────────────────────────────────────────────

  it('Gate 5: Developer with Alpha Test-Harness override reads GET — sees Alpha skills + system templates', async () => {
    // Add a skill to Alpha in the mock DB first
    mockSkillsDb.push({
      id: 'skill_alpha_preexisting_01',
      name: 'alpha_inventory_skill_seed',
      label: 'مهارة جرد المخزن — Alpha Seed',
      is_active: true,
      is_system: false,
      project_id: PROJ_ALPHA,
      organization_id: ORG_ALPHA,
      created_at: new Date().toISOString(),
    });

    const req = new NextRequest(
      `http://localhost:3000/api/zoon/skills?projectId=${PROJ_ALPHA}`,
      {
        headers: {
          'x-test-user-id': DEV_ALPHA_ID,
          'x-project-id': PROJ_ALPHA,
          // TEST_HARNESS_OVERRIDE (B.2 path): NOT real DB verification (see Track B Gate 14 for DB path)
          'x-test-authorized-project': PROJ_ALPHA,
        },
      }
    );
    const res = await GET(req);
    const skills = await res.json();

    expect(res.status).toBe(200);
    expect(Array.isArray(skills)).toBe(true);

    // Alpha project skill must appear
    const alphaSkill = skills.find((s: any) => s.id === 'skill_alpha_preexisting_01');
    expect(alphaSkill).toBeDefined();
    expect(alphaSkill.project_id).toBe(PROJ_ALPHA);

    // System template must appear
    const systemSkill = skills.find((s: any) => s.id === 'system_skill_base_01');
    expect(systemSkill).toBeDefined();
  });

  it('Gate 6: Developer with Alpha Test-Harness override doing GET — Beta skills are NOT visible (zero cross-project leak)', async () => {
    // Add a Beta skill to mock DB
    mockSkillsDb.push({
      id: 'skill_beta_private_01',
      name: 'beta_hr_onboarding_skill',
      label: 'مهارة استقبال الموظفين — Beta',
      is_active: true,
      is_system: false,
      project_id: PROJ_BETA,
      organization_id: ORG_BETA,
      created_at: new Date().toISOString(),
    });

    // Alpha user reads with Alpha membership
    const req = new NextRequest(
      `http://localhost:3000/api/zoon/skills?projectId=${PROJ_ALPHA}`,
      {
        headers: {
          'x-test-user-id': DEV_ALPHA_ID,
          'x-project-id': PROJ_ALPHA,
          'x-test-authorized-project': PROJ_ALPHA,
        },
      }
    );
    const res = await GET(req);
    const skills = await res.json();

    expect(res.status).toBe(200);

    // Beta skill MUST NOT leak
    const betaLeak = skills.find((s: any) => s.id === 'skill_beta_private_01');
    expect(betaLeak).toBeUndefined();

    // Alpha skill must still be visible
    const alphaSkill = skills.find((s: any) => s.id === 'skill_alpha_preexisting_01');
    expect(alphaSkill).toBeDefined();
  });

  // ── AUTHORIZED CREATION ───────────────────────────────────────────────────

  it('Gate 7: Authorized developer creates Skill in Alpha — server-assigned project_id, not client', async () => {
    const req = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-test-authorized-project': PROJ_ALPHA,
        'x-project-id': PROJ_ALPHA,
        'x-organization-id': encodeURIComponent(ORG_ALPHA),
      },
      body: JSON.stringify({
        name: 'alpha_procurement_audit_skill',
        label: 'مهارة تدقيق المشتريات',
        description: 'تدقيق وتحقق من دورة أوامر الشراء الكاملة',
        category: 'financial-management',
        is_active: true,
        // Client attempts to inject a different project — must be ignored by server
        project_id: PROJ_BETA,
        organization_id: 'CLIENT_INJECTED_ORG',
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.id).toBeDefined();
    expect(body.name).toBe('alpha_procurement_audit_skill');

    // Server must override client-supplied project_id with scope.projectId
    expect(body.project_id).toBe(PROJ_ALPHA);
    expect(body.organization_id).toBe(ORG_ALPHA);
    expect(body.allowed_tenant_scopes).toContain(PROJ_ALPHA);

    createdAlphaSkillId = body.id;
  });

  // ── CROSS-PROJECT HEADER FORGERY ──────────────────────────────────────────

  it('Gate 8: Alpha developer forges x-project-id: Beta in POST Header — rejected 403', async () => {
    // User is authenticated as Alpha member (x-test-authorized-project = PROJ_ALPHA)
    // But sends x-project-id: PROJ_BETA — simulating header forgery
    // The mismatch: x-test-authorized-project = PROJ_ALPHA, x-project-id = PROJ_BETA
    // resolveTrustedActorScope uses x-project-id to build scope.projectId = PROJ_BETA
    // Then membership check for PROJ_BETA fails (x-test-authorized-project = PROJ_ALPHA ≠ PROJ_BETA)
    const req = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-test-authorized-project': PROJ_ALPHA,  // Membership only for Alpha
        'x-project-id': PROJ_BETA,                 // Forged: trying to create in Beta's namespace
        'x-organization-id': encodeURIComponent(ORG_BETA),
      },
      body: JSON.stringify({
        name: 'forged_beta_skill_attempt',
        category: 'financial-management',
        is_active: true,
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe('PROJECT_MUTATION_MEMBERSHIP_REQUIRED');
  });

  // ── CHILD FUNCTION CONSISTENCY ────────────────────────────────────────────

  it('Gate 9: Skill creation with child functions — all functions persisted via single Bulk insert with server-assigned context', async () => {
    functionInsertCallArgs.length = 0;

    const req = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-test-authorized-project': PROJ_ALPHA,
        'x-project-id': PROJ_ALPHA,
        'x-organization-id': encodeURIComponent(ORG_ALPHA),
      },
      body: JSON.stringify({
        name: 'alpha_supplier_validation_skill',
        label: 'مهارة التحقق من الموردين',
        category: 'financial-management',
        is_active: true,
        functions: [
          {
            name: 'validate_supplier_license',
            label: 'تحقق من ترخيص المورد',
            type: 'internal',
            handler_id: 'supplier-validator',
            input_schema: { type: 'object', properties: { supplier_id: { type: 'string' } } },
            is_active: true,
            // Client tries to inject its own project context — must be ignored
            project_id: PROJ_BETA,
            skill_id: 'fake_skill_id_client',
          },
          {
            name: 'check_supplier_blacklist',
            label: 'فحص القائمة السوداء للموردين',
            type: 'internal',
            handler_id: 'blacklist-checker',
            input_schema: { type: 'object', properties: { supplier_name: { type: 'string' } } },
            is_active: true,
          },
        ],
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.id).toBeDefined();
    expect(body.project_id).toBe(PROJ_ALPHA);

    // Verify handler executed ONE single bulk insert call (never per-row loop)
    expect(functionInsertCallArgs.length).toBe(1);
    expect(functionInsertCallArgs[0].length).toBe(2);

    // Verify functions were saved with server-assigned skill_id and project_id
    const savedFunctions = mockFunctionsDb.filter((f) => f.skill_id === body.id);
    expect(savedFunctions.length).toBe(2);

    for (const fn of savedFunctions) {
      // Server must override client-injected project/skill context
      expect(fn.project_id).toBe(PROJ_ALPHA);
      expect(fn.skill_id).toBe(body.id); // Correct parent, not 'fake_skill_id_client'
    }
  });

  // ── PARTIAL CREATION FAILURE ──────────────────────────────────────────────

  it('Gate 10: Function bulk insert failure triggers Compensating Delete — no orphan Skill AND no orphan Functions remain', async () => {
    const skillsCountBefore = mockSkillsDb.length;
    const functionsCountBefore = mockFunctionsDb.length;
    functionInsertCallArgs.length = 0;

    const req = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-test-authorized-project': PROJ_ALPHA,
        'x-project-id': PROJ_ALPHA,
        'x-organization-id': encodeURIComponent(ORG_ALPHA),
      },
      body: JSON.stringify({
        name: 'alpha_partial_failure_skill',
        category: 'financial-management',
        is_active: true,
        functions: [
          {
            // Valid leading function: proves bulk insert does NOT leave partial leading rows behind
            name: 'alpha_orphan_candidate_tool_1',
            type: 'internal',
            handler_id: 'valid-handler',
            input_schema: { type: 'object' },
          },
          {
            name: '__FAIL__trigger_insert_error', // Sentinel: mock will fail the bulk insert
            type: 'internal',
            handler_id: 'any-handler',
            input_schema: { type: 'object' },
          },
        ],
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    // 1. Must report clean failure — not 200
    expect(res.status).toBe(422);
    expect(body.code).toBe('PARTIAL_CREATION_FAILED');

    // 2. Verify handler sent a SINGLE bulk insert containing both functions (no loop)
    expect(functionInsertCallArgs.length).toBe(1);
    expect(functionInsertCallArgs[0].length).toBe(2);

    // 3. No orphan Skill: count unchanged AND skill name absent
    expect(mockSkillsDb.length).toBe(skillsCountBefore);
    const orphanSkill = mockSkillsDb.find((s) => s.name === 'alpha_partial_failure_skill');
    expect(orphanSkill).toBeUndefined();

    // 4. No orphan Functions in mockFunctionsDb: count unchanged, neither tool persisted, no dangling skill_id
    expect(mockFunctionsDb.length).toBe(functionsCountBefore);
    expect(mockFunctionsDb.find((f) => f.name === 'alpha_orphan_candidate_tool_1')).toBeUndefined();
    expect(mockFunctionsDb.find((f) => f.name === '__FAIL__trigger_insert_error')).toBeUndefined();

    const validSkillIds = new Set(mockSkillsDb.map((s) => s.id));
    const danglingFunctions = mockFunctionsDb.filter((f) => f.skill_id && !validSkillIds.has(f.skill_id));
    expect(danglingFunctions).toEqual([]);
  });

  // ── DUPLICATE NAME CONFLICT ───────────────────────────────────────────────

  it('Gate 11: Creating Skill with duplicate name in same project → 409 SKILL_NAME_CONFLICT', async () => {
    // Gate 7 already created 'alpha_procurement_audit_skill' in PROJ_ALPHA
    const req = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-test-authorized-project': PROJ_ALPHA,
        'x-project-id': PROJ_ALPHA,
        'x-organization-id': encodeURIComponent(ORG_ALPHA),
      },
      body: JSON.stringify({
        name: 'alpha_procurement_audit_skill', // Same name as Gate 7 skill
        category: 'financial-management',
        is_active: true,
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body.code).toBe('SKILL_NAME_CONFLICT');
    expect(body.existingId).toBeDefined();
    expect(body.existingId).toBe(createdAlphaSkillId);
  });

  // ── ADMIN SCOPE RESTRICTION ───────────────────────────────────────────────

  it('Gate 12: Admin without specific project declared sees only system templates — no cross-project data', async () => {
    // Admin user, no x-project-id supplied → scope.projectId = '' → 'SYSTEM_GLOBAL' path
    const req = new NextRequest('http://localhost:3000/api/zoon/skills', {
      headers: {
        'x-test-user-id': 'admin_user_global_01',
        'x-test-role': 'ADMIN',
        // No x-project-id: intentionally omitted
      },
    });

    const res = await GET(req);
    const skills = await res.json();

    expect(res.status).toBe(200);
    expect(Array.isArray(skills)).toBe(true);

    // Must see system templates
    const systemSkill = skills.find((s: any) => s.is_system === true);
    expect(systemSkill).toBeDefined();

    // Must NOT see project-scoped skills (no declared project → system only)
    const projectScopedSkills = skills.filter(
      (s: any) => s.project_id !== null && s.project_id !== undefined && !s.is_system
    );
    expect(projectScopedSkills.length).toBe(0);
  });

  // ── COMPENSATION FAILURE LOGGING ──────────────────────────────────────────

  it('Gate 13: Compensating Delete failure returns PARTIAL_CREATION_CLEANUP_FAILED and logs the incident', async () => {
    // Reset incident log
    loggedIncidents.length = 0;

    // Set flag so the mock Compensating Delete will also fail
    forceCleanupFailure = true;

    const req = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-test-authorized-project': PROJ_ALPHA,
        'x-project-id': PROJ_ALPHA,
        'x-organization-id': encodeURIComponent(ORG_ALPHA),
      },
      body: JSON.stringify({
        name: 'alpha_compensation_failure_skill',
        category: 'financial-management',
        is_active: true,
        functions: [
          {
            name: '__FAIL__trigger_and_then_cleanup_also_fails',
            type: 'internal',
            handler_id: 'any-handler',
            input_schema: { type: 'object' },
          },
        ],
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    // Must return 500 indicating cleanup also failed
    expect(res.status).toBe(500);
    expect(body.code).toBe('PARTIAL_CREATION_CLEANUP_FAILED');
    expect(body.skillId).toBeDefined();

    // Must have logged the operational incident via console.error
    const incident = loggedIncidents.find((args) =>
      args[0]?.includes('SKILL_COMPENSATION_FAILED')
    );
    expect(incident).toBeDefined();
    // Incident log must contain structured info
    expect(incident[1]).toMatchObject({
      skillId: body.skillId,
      projectId: PROJ_ALPHA,
    });

    // Failed child functions must NOT be left in mockFunctionsDb even when cleanup fails
    expect(mockFunctionsDb.find((f) => f.skill_id === body.skillId)).toBeUndefined();
    expect(mockFunctionsDb.find((f) => f.name === '__FAIL__trigger_and_then_cleanup_also_fails')).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// TRACK B: REAL DATABASE MEMBERSHIP PATH (dev_projects — NO x-test-authorized-project)
// Exercises Path B.1 in resolveTrustedActorScope without any test-harness header.
// ─────────────────────────────────────────────────────────────────────────────
describe('UX-02B: Track B — Real DB Membership Path (dev_projects — NO test-harness header)', () => {
  beforeAll(() => {
    // Idempotent seed in case Track B is executed in isolation
    if (!mockSkillsDb.some((s) => s.id === 'skill_alpha_preexisting_01')) {
      mockSkillsDb.push({
        id: 'skill_alpha_preexisting_01',
        name: 'alpha_inventory_skill_seed',
        label: 'مهارة جرد المخزن — Alpha Seed',
        is_active: true,
        is_system: false,
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        created_at: new Date().toISOString(),
      });
    }
    if (!mockSkillsDb.some((s) => s.id === 'skill_beta_private_01')) {
      mockSkillsDb.push({
        id: 'skill_beta_private_01',
        name: 'beta_hr_onboarding_skill',
        label: 'مهارة استقبال الموظفين — Beta',
        is_active: true,
        is_system: false,
        project_id: PROJ_BETA,
        organization_id: ORG_BETA,
        created_at: new Date().toISOString(),
      });
    }
  });

  beforeEach(() => {
    mockDevProjectsRow = null;
    devProjectsQueryLog.length = 0;
  });

  afterEach(() => {
    mockDevProjectsRow = null;
    devProjectsQueryLog.length = 0;
  });

  it('Gate 14A: DB Membership (dev_projects) — Alpha GET & POST succeed for matching (project_id, developer_id) without x-test-authorized-project', async () => {
    mockDevProjectsRow = { project_id: PROJ_ALPHA, developer_id: DEV_ALPHA_ID };

    // 1. Direct verification of resolveTrustedActorScope B.1 path
    const scopeProbeReq = new NextRequest(
      `http://localhost:3000/api/zoon/skills?projectId=${PROJ_ALPHA}`,
      {
        headers: {
          'x-test-user-id': DEV_ALPHA_ID,
          'x-project-id': PROJ_ALPHA,
          // NO x-test-authorized-project header
        },
      }
    );
    const actorScope = await resolveTrustedActorScope(scopeProbeReq, { operationType: 'READ' });
    expect(actorScope.success).toBe(true);
    if (actorScope.success) {
      expect(actorScope.scope.isProjectAuthorized).toBe(true);
      expect(actorScope.scope.provenance).toBe('DATABASE_VERIFIED_MEMBERSHIP');
    }

    // Confirm dev_projects was actually queried and matched
    expect(
      devProjectsQueryLog.some(
        (q) => q.projectId === PROJ_ALPHA && q.developerId === DEV_ALPHA_ID && q.matched === true
      )
    ).toBe(true);

    // 2. GET /api/zoon/skills returns Alpha skills + system templates (no Beta)
    const getRes = await GET(scopeProbeReq);
    const skills = await getRes.json();
    expect(getRes.status).toBe(200);
    expect(skills.find((s: any) => s.id === 'skill_alpha_preexisting_01')).toBeDefined();
    expect(skills.find((s: any) => s.id === 'system_skill_base_01')).toBeDefined();
    expect(skills.find((s: any) => s.id === 'skill_beta_private_01')).toBeUndefined();

    // 3. POST /api/zoon/skills succeeds and persists server-assigned project_id in mockSkillsDb
    const postReq = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-project-id': PROJ_ALPHA,
        'x-organization-id': encodeURIComponent(ORG_ALPHA),
        // NO x-test-authorized-project header
      },
      body: JSON.stringify({
        name: 'alpha_db_verified_skill_14a',
        label: 'مهارة مثبتة عبر قاعدة البيانات',
        category: 'financial-management',
        is_active: true,
        project_id: PROJ_BETA, // Spoof attempt in body must be ignored
      }),
    });

    const postRes = await POST(postReq);
    const created = await postRes.json();
    expect(postRes.status).toBe(200);
    expect(created.project_id).toBe(PROJ_ALPHA);

    const persistedRow = mockSkillsDb.find((s) => s.id === created.id);
    expect(persistedRow).toBeDefined();
    expect(persistedRow?.project_id).toBe(PROJ_ALPHA);
  });

  it('Gate 14B: DB Membership (dev_projects) — Alpha member cannot read or mutate Beta without Beta DB membership', async () => {
    // Same user DEV_ALPHA_ID has DB membership ONLY for PROJ_ALPHA
    mockDevProjectsRow = { project_id: PROJ_ALPHA, developer_id: DEV_ALPHA_ID };

    // 1. GET targeting PROJ_BETA → only system templates returned; Beta and Alpha project skills excluded
    const getReq = new NextRequest(
      `http://localhost:3000/api/zoon/skills?projectId=${PROJ_BETA}`,
      {
        headers: {
          'x-test-user-id': DEV_ALPHA_ID,
          'x-project-id': PROJ_BETA,
          // NO x-test-authorized-project
        },
      }
    );
    const getRes = await GET(getReq);
    const skills = await getRes.json();
    expect(getRes.status).toBe(200);
    expect(skills.find((s: any) => s.id === 'skill_beta_private_01')).toBeUndefined();
    expect(skills.find((s: any) => s.id === 'skill_alpha_preexisting_01')).toBeUndefined();
    expect(skills.every((s: any) => s.is_system === true)).toBe(true);

    // 2. POST targeting PROJ_BETA → rejected 403 PROJECT_MUTATION_MEMBERSHIP_REQUIRED
    const skillsBefore = mockSkillsDb.length;
    const postReq = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-project-id': PROJ_BETA,
        'x-organization-id': encodeURIComponent(ORG_BETA),
      },
      body: JSON.stringify({
        name: 'beta_unauthorized_attempt_14b',
        category: 'financial-management',
        is_active: true,
      }),
    });

    const postRes = await POST(postReq);
    const postBody = await postRes.json();
    expect(postRes.status).toBe(403);
    expect(postBody.code).toBe('PROJECT_MUTATION_MEMBERSHIP_REQUIRED');
    expect(mockSkillsDb.length).toBe(skillsBefore);
    expect(mockSkillsDb.find((s) => s.name === 'beta_unauthorized_attempt_14b')).toBeUndefined();
    expect(
      devProjectsQueryLog.some(
        (q) => q.projectId === PROJ_BETA && q.developerId === DEV_ALPHA_ID && q.matched === false
      )
    ).toBe(true);
  });

  it('Gate 14C: DB Membership (dev_projects) — Mismatched developer_id prevents access to Alpha project', async () => {
    // DB grants PROJ_ALPHA exclusively to DEV_ALPHA_ID
    mockDevProjectsRow = { project_id: PROJ_ALPHA, developer_id: DEV_ALPHA_ID };

    // Another developer (DEV_BETA_ID) tries to access PROJ_ALPHA
    const getReq = new NextRequest(
      `http://localhost:3000/api/zoon/skills?projectId=${PROJ_ALPHA}`,
      {
        headers: {
          'x-test-user-id': DEV_BETA_ID,
          'x-project-id': PROJ_ALPHA,
        },
      }
    );
    const getRes = await GET(getReq);
    const skills = await getRes.json();
    expect(getRes.status).toBe(200);
    expect(skills.find((s: any) => s.id === 'skill_alpha_preexisting_01')).toBeUndefined();
    expect(skills.every((s: any) => s.is_system === true)).toBe(true);

    const skillsBefore = mockSkillsDb.length;
    const postReq = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_BETA_ID,
        'x-project-id': PROJ_ALPHA,
        'x-organization-id': encodeURIComponent(ORG_ALPHA),
      },
      body: JSON.stringify({
        name: 'hijacked_alpha_wrong_dev_14c',
        category: 'financial-management',
        is_active: true,
      }),
    });

    const postRes = await POST(postReq);
    const postBody = await postRes.json();
    expect(postRes.status).toBe(403);
    expect(postBody.code).toBe('PROJECT_MUTATION_MEMBERSHIP_REQUIRED');
    expect(mockSkillsDb.length).toBe(skillsBefore);
    expect(mockSkillsDb.find((s) => s.name === 'hijacked_alpha_wrong_dev_14c')).toBeUndefined();
    expect(
      devProjectsQueryLog.some(
        (q) => q.projectId === PROJ_ALPHA && q.developerId === DEV_BETA_ID && q.matched === false
      )
    ).toBe(true);
  });

  it('Gate 14D: DB Membership (dev_projects) — Removing DB membership revokes access even when client sends x-project-id', async () => {
    // Step 1: Membership active
    mockDevProjectsRow = { project_id: PROJ_ALPHA, developer_id: DEV_ALPHA_ID };
    const activeScope = await resolveTrustedActorScope(
      new NextRequest(`http://localhost:3000/api/zoon/skills?projectId=${PROJ_ALPHA}`, {
        headers: { 'x-test-user-id': DEV_ALPHA_ID, 'x-project-id': PROJ_ALPHA },
      }),
      { operationType: 'READ' }
    );
    expect(activeScope.success).toBe(true);
    if (activeScope.success) expect(activeScope.scope.isProjectAuthorized).toBe(true);

    // Step 2: Membership revoked/removed from DB
    mockDevProjectsRow = null;

    // Client still passes x-project-id header AND project_id in body
    const revokedReadReq = new NextRequest(
      `http://localhost:3000/api/zoon/skills?projectId=${PROJ_ALPHA}`,
      {
        headers: {
          'x-test-user-id': DEV_ALPHA_ID,
          'x-project-id': PROJ_ALPHA,
        },
      }
    );
    const revokedScope = await resolveTrustedActorScope(revokedReadReq, { operationType: 'READ' });
    expect(revokedScope.success).toBe(true);
    if (revokedScope.success) {
      expect(revokedScope.scope.isProjectAuthorized).toBe(false);
      expect(revokedScope.scope.provenance).toBe('DECLARED_BY_WORKSPACE');
    }

    const getRes = await GET(revokedReadReq);
    const skills = await getRes.json();
    expect(getRes.status).toBe(200);
    expect(skills.find((s: any) => s.id === 'skill_alpha_preexisting_01')).toBeUndefined();
    expect(skills.every((s: any) => s.is_system === true)).toBe(true);

    const skillsBefore = mockSkillsDb.length;
    const postReq = new NextRequest('http://localhost:3000/api/zoon/skills', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-project-id': PROJ_ALPHA,
        'x-organization-id': encodeURIComponent(ORG_ALPHA),
      },
      body: JSON.stringify({
        name: 'revoked_alpha_member_skill_14d',
        project_id: PROJ_ALPHA,
        category: 'financial-management',
        is_active: true,
      }),
    });

    const postRes = await POST(postReq);
    const postBody = await postRes.json();
    expect(postRes.status).toBe(403);
    expect(postBody.code).toBe('PROJECT_MUTATION_MEMBERSHIP_REQUIRED');
    expect(mockSkillsDb.length).toBe(skillsBefore);
    expect(mockSkillsDb.find((s) => s.name === 'revoked_alpha_member_skill_14d')).toBeUndefined();
  });
});
