/**
 * Zoon Enterprise AI OS — Tool Canonical Component Lifecycle & Persistence Acceptance Suite
 * 
 * 🔒 Phase UX-02B: Tool Canonical Component Lifecycle Verification
 * 
 * Verifies real Next.js API route handlers (GET, POST, DELETE) with real NextRequest instances:
 * 1. Authentication Gate (401 on unauthenticated access)
 * 2. Fail-Closed Project Authorization Gate (403 on unverified developer mutation)
 * 3. Guided Builder Creation (POST /api/zoon/functions)
 * 4. Cross-Project Isolation & Query Leak Prevention (GET /api/zoon/functions)
 * 5. In-Place Advanced Studio Mutation & Stable ID Preservation (POST /api/zoon/functions)
 * 6. Cross-Project Overwrite / Hijack Rejection (403 CROSS_PROJECT_OVERWRITE_DENIED)
 * 7. System Catalog Immutability (403 CANNOT_MUTATE_SYSTEM_CATALOG)
 * 8. Cross-Project Delete Rejection (403 CROSS_PROJECT_OVERWRITE_DENIED)
 * 9. Authorized Deletion (DELETE /api/zoon/functions/[id])
 * 
 * File Path: src/tests/developer-workspace/tool-canonical-lifecycle-api.test.ts
 */

import { NextRequest } from 'next/server';

// ── IN-MEMORY CANONICAL DATABASE SIMULATOR FOR ISOLATED SUITE RUN ──
interface MockDbRow {
  id: string;
  name: string;
  label: string;
  description?: string;
  project_id?: string | null;
  organization_id?: string | null;
  allowed_tenant_scopes?: string[];
  is_system?: boolean;
  type?: string;
  input_schema?: any;
  created_at: string;
  updated_at?: string;
}

const mockDatabase: MockDbRow[] = [
  {
    id: 'system_tool_calc_01',
    name: 'system_calculator',
    label: 'Platform Calculator Template',
    description: 'System-wide arithmetic evaluation engine',
    project_id: null,
    organization_id: 'SYSTEM_GLOBAL',
    allowed_tenant_scopes: ['system', '*'],
    is_system: true,
    type: 'internal',
    input_schema: { type: 'object' },
    created_at: new Date('2026-01-01').toISOString(),
  },
  {
    id: 'beta_private_tool_01',
    name: 'beta_hr_private',
    label: 'Project Beta Private HR Tool',
    description: 'Private tool owned by Project Beta',
    project_id: 'proj_alamal_hospital_hr',
    organization_id: 'مستشفى الأمل التخصصي',
    allowed_tenant_scopes: ['proj_alamal_hospital_hr'],
    is_system: false,
    type: 'internal',
    input_schema: { type: 'object' },
    created_at: new Date('2026-01-02').toISOString(),
  },
];

// Mock Supabase Admin client used by the routes
jest.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table !== 'ai_skill_functions') {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }),
        };
      }

      return {
        select: (cols: string = '*') => {
          let filtered = [...mockDatabase];

          const queryObj: any = {
            or: (orCondition: string) => {
              // Parse simple conditions like "project_id.eq.X,is_system.eq.true,project_id.is.null"
              const conditions = orCondition.split(',').map(c => c.trim());
              filtered = filtered.filter(row => {
                return conditions.some(cond => {
                  if (cond === 'is_system.eq.true') return row.is_system === true;
                  if (cond === 'project_id.is.null') return !row.project_id;
                  if (cond.startsWith('project_id.eq.')) {
                    const target = cond.replace('project_id.eq.', '');
                    return row.project_id === target;
                  }
                  return false;
                });
              });
              return queryObj;
            },
            eq: (col: string, val: any) => {
              filtered = filtered.filter(r => (r as any)[col] === val);
              return queryObj;
            },
            order: (col: string, opts: any) => {
              return Promise.resolve({ data: filtered, error: null });
            },
            maybeSingle: async () => {
              return { data: filtered[0] || null, error: null };
            },
            single: async () => {
              if (filtered.length === 0) return { data: null, error: new Error('Not found') };
              return { data: filtered[0], error: null };
            },
          };

          return queryObj;
        },
        upsert: (record: MockDbRow) => ({
          select: () => ({
            single: async () => {
              const idx = mockDatabase.findIndex(r => r.id === record.id || r.name === record.name);
              if (idx >= 0) {
                mockDatabase[idx] = {
                  ...mockDatabase[idx],
                  ...record,
                  id: mockDatabase[idx].id, // Enforce stable ID
                  updated_at: new Date().toISOString(),
                };
                return { data: mockDatabase[idx], error: null };
              } else {
                const newRow: MockDbRow = {
                  ...record,
                  id: record.id || `fn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                  created_at: new Date().toISOString(),
                };
                mockDatabase.push(newRow);
                return { data: newRow, error: null };
              }
            },
          }),
        }),
        delete: () => {
          let deleteId: string | null = null;
          let deleteProj: string | null = null;

          const deleteChain: any = {
            eq: (col: string, val: string) => {
              if (col === 'id') deleteId = val;
              if (col === 'project_id') deleteProj = val;
              return deleteChain;
            },
            then: (resolve: any) => {
              const idx = mockDatabase.findIndex(r => {
                const idMatch = r.id === deleteId;
                const projMatch = !deleteProj || r.project_id === deleteProj;
                return idMatch && projMatch;
              });
              if (idx >= 0) {
                mockDatabase.splice(idx, 1);
              }
              resolve({ error: null });
            },
          };
          return deleteChain;
        },
      };
    },
  }),
}));

import { GET, POST } from '@/app/api/zoon/functions/route';
import { DELETE } from '@/app/api/zoon/functions/[id]/route';

describe('UX-02B: Tool Canonical Component Lifecycle API Acceptance Suite', () => {
  const PROJ_ALPHA = 'proj_ghannam_procurement';
  const PROJ_BETA = 'proj_alamal_hospital_hr';
  const ORG_ALPHA = 'شركة الغنام للمقاولات';
  const ORG_BETA = 'مستشفى الأمل التخصصي';

  const DEV_ALPHA_ID = 'user_dev_ghannam_01';
  const DEV_BETA_ID = 'user_dev_alamal_99';

  let createdAlphaToolId: string;

  // ─────────────────────────────────────────────────────────────────
  // 🟢 1. AUTHENTICATION & MEMBERSHIP ENFORCEMENT
  // ─────────────────────────────────────────────────────────────────

  it('Gate 1: Unauthenticated request to GET is rejected with 401 AUTH_REQUIRED', async () => {
    const req = new NextRequest('http://localhost:3000/api/zoon/functions?projectId=' + PROJ_ALPHA);
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(body.code).toBe('AUTH_REQUIRED');
  });

  it('Gate 2: Developer mutation on project without verified server membership is rejected with 403 (Fail-Closed)', async () => {
    // Authenticated user with NO membership authorization header or DB link
    const req = new NextRequest('http://localhost:3000/api/zoon/functions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-project-id': PROJ_ALPHA,
      },
      body: JSON.stringify({
        name: 'unauthorized_mutation_attempt',
        label: 'Unauthorized Tool',
        project_id: PROJ_ALPHA,
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe('PROJECT_MUTATION_MEMBERSHIP_REQUIRED');
  });

  // ─────────────────────────────────────────────────────────────────
  // 🟢 2. GUIDED BUILDER CREATION (POST)
  // ─────────────────────────────────────────────────────────────────

  it('Gate 3: Authorized developer successfully creates Tool in Project Alpha (Guided Builder flow)', async () => {
    const req = new NextRequest('http://localhost:3000/api/zoon/functions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-test-authorized-project': PROJ_ALPHA,
        'x-project-id': PROJ_ALPHA,
        'x-organization-id': encodeURIComponent(ORG_ALPHA),
      },
      body: JSON.stringify({
        name: 'procurement_po_validator',
        label: 'أداة تدقيق أوامر الشراء',
        description: 'تقوم بالتحقق من هيكل بنود أمر الشراء والاعتمادات المالية المعتمدة',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        type: 'internal',
        input_schema: {
          type: 'object',
          properties: {
            po_number: { type: 'string' },
            amount: { type: 'number' },
          },
        },
        is_active: true,
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.id).toBeDefined();
    expect(body.name).toBe('procurement_po_validator');
    expect(body.project_id).toBe(PROJ_ALPHA);
    expect(body.organization_id).toBe(ORG_ALPHA);
    expect(body.allowed_tenant_scopes).toEqual([PROJ_ALPHA, ORG_ALPHA]);

    createdAlphaToolId = body.id;
  });

  // ─────────────────────────────────────────────────────────────────
  // 🟢 3. CROSS-PROJECT ISOLATION & LEAK PREVENTION (GET)
  // ─────────────────────────────────────────────────────────────────

  it('Gate 4: GET /api/zoon/functions?projectId=Alpha retrieves Alpha tools and system templates', async () => {
    const req = new NextRequest(`http://localhost:3000/api/zoon/functions?projectId=${PROJ_ALPHA}&includeSystem=true`, {
      headers: {
        'x-test-user-id': DEV_ALPHA_ID,
        'x-test-authorized-project': PROJ_ALPHA,
        'x-project-id': PROJ_ALPHA,
      },
    });

    const res = await GET(req);
    const tools = await res.json();

    expect(res.status).toBe(200);
    expect(Array.isArray(tools)).toBe(true);

    const alphaTool = tools.find((t: any) => t.id === createdAlphaToolId);
    expect(alphaTool).toBeDefined();
    expect(alphaTool.name).toBe('procurement_po_validator');

    // System template is included as read-only template
    const systemTool = tools.find((t: any) => t.id === 'system_tool_calc_01');
    expect(systemTool).toBeDefined();
  });

  it('Gate 5: GET /api/zoon/functions?projectId=Beta strictly excludes Alpha tools (Zero Cross-Project Leak)', async () => {
    const req = new NextRequest(`http://localhost:3000/api/zoon/functions?projectId=${PROJ_BETA}&includeSystem=true`, {
      headers: {
        'x-test-user-id': DEV_BETA_ID,
        'x-test-authorized-project': PROJ_BETA,
        'x-project-id': PROJ_BETA,
      },
    });

    const res = await GET(req);
    const tools = await res.json();

    expect(res.status).toBe(200);

    // Alpha tool MUST NOT leak to Beta
    const leakedAlpha = tools.find((t: any) => t.id === createdAlphaToolId);
    expect(leakedAlpha).toBeUndefined();

    // Beta sees its own private tool plus system templates.
    expect(tools.some((t: MockDbRow) => t.id === 'beta_private_tool_01')).toBe(true);
    const systemTool = tools.find((t: any) => t.id === 'system_tool_calc_01');
    expect(systemTool).toBeDefined();
  });

  it('Gate 5A: Authorized Alpha member cannot override the trusted scope with a Beta query parameter', async () => {
    const req = new NextRequest(
      `http://localhost:3000/api/zoon/functions?projectId=${PROJ_BETA}&includeSystem=true`,
      {
        headers: {
          'x-test-user-id': DEV_ALPHA_ID,
          'x-test-authorized-project': PROJ_ALPHA,
          'x-project-id': PROJ_ALPHA,
        },
      }
    );

    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe('PROJECT_SCOPE_MISMATCH');
  });

  it('Gate 5B: Developer without verified membership receives system templates only', async () => {
    const req = new NextRequest(
      `http://localhost:3000/api/zoon/functions?projectId=${PROJ_BETA}&includeSystem=true`,
      {
        headers: {
          'x-test-user-id': 'user_without_project_membership',
          'x-project-id': PROJ_BETA,
        },
      }
    );

    const res = await GET(req);
    const tools = await res.json();

    expect(res.status).toBe(200);
    expect(tools.some((t: MockDbRow) => t.id === 'system_tool_calc_01')).toBe(true);
    expect(tools.some((t: MockDbRow) => t.id === 'beta_private_tool_01')).toBe(false);
    expect(tools.every((t: MockDbRow) => t.is_system === true)).toBe(true);
  });

  // ─────────────────────────────────────────────────────────────────
  // 🟢 4. ADVANCED STUDIO MUTATION & STABLE IDENTITY (POST)
  // ─────────────────────────────────────────────────────────────────

  it('Gate 6: Advanced Studio edit preserves Canonical Stable ID (No duplicate row spawned)', async () => {
    const req = new NextRequest('http://localhost:3000/api/zoon/functions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-test-authorized-project': PROJ_ALPHA,
        'x-project-id': PROJ_ALPHA,
        'x-organization-id': encodeURIComponent(ORG_ALPHA),
      },
      body: JSON.stringify({
        id: createdAlphaToolId,
        name: 'procurement_po_validator',
        label: 'أداة تدقيق أوامر الشراء (المحدثة - v1.1)',
        description: 'إضافة قواعد فحص بنود الضرائب وسقف الصرف المعتمد',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
      }),
    });

    const res = await POST(req);
    const updated = await res.json();

    expect(res.status).toBe(200);
    expect(updated.id).toBe(createdAlphaToolId); // ID IS PRESERVED
    expect(updated.label).toBe('أداة تدقيق أوامر الشراء (المحدثة - v1.1)');
  });

  // ─────────────────────────────────────────────────────────────────
  // 🟢 5. CROSS-PROJECT HIJACK & OVERWRITE PROTECTION (POST)
  // ─────────────────────────────────────────────────────────────────

  it('Gate 7: Project Beta actor attempting to overwrite Alpha Tool is rejected (403 CROSS_PROJECT_OVERWRITE_DENIED)', async () => {
    const req = new NextRequest('http://localhost:3000/api/zoon/functions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_BETA_ID,
        'x-test-authorized-project': PROJ_BETA,
        'x-project-id': PROJ_BETA,
      },
      body: JSON.stringify({
        id: createdAlphaToolId, // Hijack attempt: Beta tries to overwrite Alpha's tool ID
        name: 'hijacked_by_beta',
        label: 'Hijacked Tool',
        project_id: PROJ_BETA,
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe('CROSS_PROJECT_OVERWRITE_DENIED');
  });

  it('Gate 8: Attempt to overwrite System Catalog tool is rejected (403 CANNOT_MUTATE_SYSTEM_CATALOG)', async () => {
    const req = new NextRequest('http://localhost:3000/api/zoon/functions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-user-id': DEV_ALPHA_ID,
        'x-test-authorized-project': PROJ_ALPHA,
        'x-project-id': PROJ_ALPHA,
      },
      body: JSON.stringify({
        id: 'system_tool_calc_01',
        name: 'system_calculator',
        label: 'Modified System Tool',
        project_id: PROJ_ALPHA,
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe('CANNOT_MUTATE_SYSTEM_CATALOG');
  });

  // ─────────────────────────────────────────────────────────────────
  // 🟢 6. CROSS-PROJECT & AUTHORIZED DELETION (DELETE)
  // ─────────────────────────────────────────────────────────────────

  it('Gate 9: Project Beta actor attempting to delete Alpha Tool is rejected (403 CROSS_PROJECT_OVERWRITE_DENIED)', async () => {
    const req = new NextRequest(`http://localhost:3000/api/zoon/functions/${createdAlphaToolId}`, {
      method: 'DELETE',
      headers: {
        'x-test-user-id': DEV_BETA_ID,
        'x-test-authorized-project': PROJ_BETA,
        'x-project-id': PROJ_BETA,
      },
    });

    const res = await DELETE(req, { params: Promise.resolve({ id: createdAlphaToolId }) });
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body.code).toBe('CROSS_PROJECT_OVERWRITE_DENIED');
  });

  it('Gate 10: Authorized Project Alpha actor successfully deletes Alpha Tool', async () => {
    const req = new NextRequest(`http://localhost:3000/api/zoon/functions/${createdAlphaToolId}`, {
      method: 'DELETE',
      headers: {
        'x-test-user-id': DEV_ALPHA_ID,
        'x-test-authorized-project': PROJ_ALPHA,
        'x-project-id': PROJ_ALPHA,
        'x-organization-id': encodeURIComponent(ORG_ALPHA),
      },
    });

    const res = await DELETE(req, { params: Promise.resolve({ id: createdAlphaToolId }) });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.deletedId).toBe(createdAlphaToolId);

    // Verify subsequent GET no longer returns the deleted tool
    const getReq = new NextRequest(`http://localhost:3000/api/zoon/functions?projectId=${PROJ_ALPHA}&includeSystem=false`, {
      headers: {
        'x-test-user-id': DEV_ALPHA_ID,
        'x-project-id': PROJ_ALPHA,
      },
    });
    const getRes = await GET(getReq);
    const tools = await getRes.json();
    const deletedFound = tools.find((t: any) => t.id === createdAlphaToolId);
    expect(deletedFound).toBeUndefined();
  });
});
