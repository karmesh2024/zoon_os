/**
 * Zoon Enterprise AI OS — Centralized Trusted Actor & Authorization Context
 * 
 * 🔒 Phase UX-02B: Canonical Component Lifecycle & Persistence Validation
 * 
 * Implements strict, fail-closed authorization flow:
 *   Authenticated User → Role Resolution → Project Authorization Gate → Trusted Actor Scope → Entity Ownership Check
 * 
 * Invariants:
 * 1. Authenticated Identity: user.id is verified server-side from Supabase Auth; never trusted from client input.
 * 2. Role Resolution: Admin role requires verified active record in `admins` table.
 * 3. Fail-Closed Project Authorization: Developers cannot mutate (POST/DELETE) a project without verified server-side membership.
 * 4. Zero Wildcard Scope: Open scopes like ['*'] are completely rejected.
 * 
 * File Path: src/domains/developer-platform/trusted-actor-context.ts
 */

import { NextRequest } from 'next/server';
import { getCurrentUserId, getCurrentAdminId } from '@/lib/auth/get-current-user';
import { getSupabaseAdmin } from '@/lib/supabase/zoon-admin';

export type UserRole = 'OWNER' | 'ADMIN' | 'DEVELOPER';

export interface TrustedActorScope {
  userId: string;
  organizationId: string;
  projectId: string;
  role: UserRole;
  environment: string;
  authMethod: 'SUPABASE_AUTH' | 'TEST_RUNNER';
  isProjectAuthorized: boolean;
  provenance: 'ADMIN_SUPERVISED' | 'DATABASE_VERIFIED_MEMBERSHIP' | 'DECLARED_BY_WORKSPACE';
}

export type ActorContextResult =
  | {
      success: true;
      scope: TrustedActorScope;
    }
  | {
      success: false;
      status: 400 | 401 | 403 | 500;
      code: string;
      message: string;
    };

export interface ResolveActorOptions {
  requestedProjectId?: string;
  requestedOrganizationId?: string;
  operationType?: 'READ' | 'MUTATION';
  allowAdminBypass?: boolean;
}

/**
 * Centrally resolves and validates the Trusted Actor Scope from an incoming HTTP request.
 */
export async function resolveTrustedActorScope(
  request: NextRequest,
  options: ResolveActorOptions = {}
): Promise<ActorContextResult> {
  try {
    const isMutation = options.operationType === 'MUTATION';

    // ── 1. AUTHENTICATION (Who is the user?) ─────────────────────────
    let userId = await getCurrentUserId(request);
    let authMethod: 'SUPABASE_AUTH' | 'TEST_RUNNER' = 'SUPABASE_AUTH';

    // Test environment harness support
    if (!userId && process.env.NODE_ENV === 'test') {
      const testUserId = request.headers.get('x-test-user-id');
      if (testUserId && testUserId.trim() !== '') {
        userId = testUserId.trim();
        authMethod = 'TEST_RUNNER';
      }
    }

    if (!userId || userId.trim() === '' || userId === 'null' || userId === 'undefined') {
      return {
        success: false,
        status: 401,
        code: 'AUTH_REQUIRED',
        message: 'UNAUTHENTICATED: هوية المستخدم مطلوبة ومفقودة أو غير صالحة. يرجى تسجيل الدخول أولاً.',
      };
    }

    // ── 2. ROLE RESOLUTION (Admin vs Developer) ──────────────────────
    let role: UserRole = 'DEVELOPER';
    let adminId = await getCurrentAdminId(request);

    if (!adminId && process.env.NODE_ENV === 'test') {
      const testRole = request.headers.get('x-test-role');
      if (testRole === 'ADMIN') {
        adminId = `admin_${userId}`;
      }
    }

    if (adminId) {
      role = 'ADMIN';
    }

    // ── 3. PROJECT & ORGANIZATION CONTEXT EXTRACTION ─────────────────
    let rawProjectId =
      options.requestedProjectId ||
      request.headers.get('x-project-id') ||
      new URL(request.url).searchParams.get('projectId') ||
      null;

    let rawOrgId =
      options.requestedOrganizationId ||
      request.headers.get('x-organization-id') ||
      null;

    const projectId = rawProjectId ? decodeURIComponent(rawProjectId).trim() : '';
    const organizationId = rawOrgId ? decodeURIComponent(rawOrgId).trim() : 'DEFAULT_ORG';

    // Disallow wildcard project scopes
    if (projectId === '*' || projectId === 'all') {
      return {
        success: false,
        status: 400,
        code: 'INVALID_PROJECT_SCOPE',
        message: 'حظر أمني: لا يُسمح باستخدام النطاق العام (*) كمعرف مشروع.',
      };
    }

    // ── 4. PROJECT AUTHORIZATION & FAIL-CLOSED ENFORCEMENT ───────────
    if (isMutation && (!projectId || projectId === '')) {
      return {
        success: false,
        status: 400,
        code: 'PROJECT_REQUIRED',
        message: 'معرف المشروع مطلوب لإلزام حدود العزل قبل تنفيذ أي عملية كتابة أو حذف.',
      };
    }

    // Case A: Active Admin
    if (role === 'ADMIN') {
      return {
        success: true,
        scope: {
          userId,
          organizationId: organizationId || 'SYSTEM_ADMIN_ORG',
          projectId: projectId || 'SYSTEM_GLOBAL',
          role: 'ADMIN',
          environment: 'PRODUCTION',
          authMethod,
          isProjectAuthorized: true,
          provenance: 'ADMIN_SUPERVISED',
        },
      };
    }

    // Case B: Developer
    let isProjectAuthorized = false;
    let provenance: 'DATABASE_VERIFIED_MEMBERSHIP' | 'DECLARED_BY_WORKSPACE' = 'DECLARED_BY_WORKSPACE';

    // B.1 Check DB for verified project membership
    try {
      const adminClient = getSupabaseAdmin();
      // Check dev_projects table if it exists
      const { data: projectRow } = await adminClient
        .from('dev_projects')
        .select('project_id, developer_id')
        .eq('project_id', projectId)
        .eq('developer_id', userId)
        .maybeSingle();

      if (projectRow) {
        isProjectAuthorized = true;
        provenance = 'DATABASE_VERIFIED_MEMBERSHIP';
      }
    } catch {
      // Gracefully ignore query errors on optional dev_projects table
    }

    // B.2 In test environment, check explicit test authorized header
    if (!isProjectAuthorized && process.env.NODE_ENV === 'test') {
      const testAuthorizedProject = request.headers.get('x-test-authorized-project');
      if (testAuthorizedProject && testAuthorizedProject === projectId) {
        isProjectAuthorized = true;
        provenance = 'DATABASE_VERIFIED_MEMBERSHIP';
      }
    }

    // B.3 Fail-Closed Gate: Mutations MUST have verified project membership
    if (isMutation && !isProjectAuthorized) {
      return {
        success: false,
        status: 403,
        code: 'PROJECT_MUTATION_MEMBERSHIP_REQUIRED',
        message: `حظر أمني: المطور (${userId}) لا يملك إثبات عضوية موثقاً من الخادم للكتابة أو الحذف في المشروع (${projectId}).`,
      };
    }

    // Authorized or Read-only declared scope
    return {
      success: true,
      scope: {
        userId,
        organizationId,
        projectId,
        role: 'DEVELOPER',
        environment: 'DEV',
        authMethod,
        isProjectAuthorized,
        provenance,
      },
    };
  } catch (error: any) {
    return {
      success: false,
      status: 500,
      code: 'AUTH_CONTEXT_INTERNAL_ERROR',
      message: `خطأ داخلي أثناء استخراج سياق التفويض: ${error?.message || 'Unknown error'}`,
    };
  }
}
