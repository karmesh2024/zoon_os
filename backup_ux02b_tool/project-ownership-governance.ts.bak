/**
 * Zoon Enterprise AI OS — Canonical Project Ownership & Persistence Governance
 * 
 * 🔒 Phase UX-02A.1R: Project Ownership, Multi-Entity Persistence Boundaries & Access Gates
 * 
 * Mandates:
 * 1. Strict Project Scoping: Every Agent, Tool, Skill, Workflow, Swarm, and Connector
 *    definition is owned by a specific project and organization.
 * 2. Multi-Entity Canonical Integrity: Each component type maintains its specialized domain
 *    entity and storage contract; no forced monolithic database record.
 * 3. Cross-Project Isolation: Project A can never read, update, or delete Project B's components.
 * 4. Elimination of open ['*'] scopes: Explicit project scoping replaces wildcard defaults.
 * 5. Legacy Records Policy: System catalog items are protected as read-only templates;
 *    unassigned legacy records are preserved safely and require explicit administrative migration.
 *
 * File Path: src/domains/developer-platform/project-ownership-governance.ts
 */

export type ComponentKind =
  | 'AGENT'
  | 'TOOL'
  | 'SKILL'
  | 'WORKFLOW'
  | 'SWARM'
  | 'CONNECTOR'
  | 'KNOWLEDGE';

export type RecordScopeType =
  | 'PROJECT_SCOPED'
  | 'GLOBAL_SYSTEM_CATALOG'
  | 'UNASSIGNED_LEGACY';

export interface ProjectOwnershipScope {
  userId: string;
  organizationId: string;
  projectId: string;
  role?: 'OWNER' | 'ADMIN' | 'DEVELOPER' | 'VIEWER';
  environment?: string;
}

export interface ProjectScopedEntity {
  id: string;
  agent_key?: string;
  project_id?: string;
  organization_id?: string;
  tenant_id?: string;
  allowed_tenant_scopes?: string[];
  is_system?: boolean;
  scope?: RecordScopeType;
  [key: string]: any;
}

export interface ComponentOwnershipRule {
  kind: ComponentKind;
  displayNameAr: string;
  canonicalTable: string;
  metadataTable?: string;
  ownershipBoundary: 'PROJECT' | 'PROJECT_OR_GLOBAL' | 'CUSTOMER_DOMAIN';
  supportsGuidedBuilder: boolean;
  supportsAdvancedStudio: boolean;
  isolationKey: string;
  legacyPolicy: string;
}

/**
 * ── Canonical Ownership Matrix across all 6 Component Types + Knowledge Vault ──
 */
export const PROJECT_OWNERSHIP_MATRIX: Record<ComponentKind, ComponentOwnershipRule> = {
  AGENT: {
    kind: 'AGENT',
    displayNameAr: 'وكيل ذكي (Agent)',
    canonicalTable: 'zoon_agents',
    metadataTable: 'agent_metadata_catalog',
    ownershipBoundary: 'PROJECT_OR_GLOBAL',
    supportsGuidedBuilder: true,
    supportsAdvancedStudio: true,
    isolationKey: 'project_id',
    legacyPolicy: 'وكلاء النظام الأساسيون قوالب عامة للقراءة فقط؛ مسودات المطورين غير المحددة محفوظة ولا تظهر إلا بالترحيل.',
  },
  TOOL: {
    kind: 'TOOL',
    displayNameAr: 'أداة كودية تنفيذية (Tool)',
    canonicalTable: 'ai_skill_functions',
    ownershipBoundary: 'PROJECT_OR_GLOBAL',
    supportsGuidedBuilder: true,
    supportsAdvancedStudio: true,
    isolationKey: 'project_id',
    legacyPolicy: 'أدوات النظام المدمجة متاحة للاستدعاء الدستوري؛ الأدوات المخصصة تتبع مشروع مطورها حصراً.',
  },
  SKILL: {
    kind: 'SKILL',
    displayNameAr: 'مهارة إجرائية تخصصية (Skill)',
    canonicalTable: 'ai_skills',
    metadataTable: 'ai_skill_functions',
    ownershipBoundary: 'PROJECT',
    supportsGuidedBuilder: true,
    supportsAdvancedStudio: true,
    isolationKey: 'project_id',
    legacyPolicy: 'المهارات المعيارية تُعزل داخل سياق المشروع المطور لمنع تعارض سلاسل الخطوات.',
  },
  WORKFLOW: {
    kind: 'WORKFLOW',
    displayNameAr: 'مسار عمل تراتبي (Workflow DAG)',
    canonicalTable: 'function_pipelines',
    ownershipBoundary: 'PROJECT',
    supportsGuidedBuilder: true,
    supportsAdvancedStudio: true,
    isolationKey: 'project_id',
    legacyPolicy: 'سلاسل العمل ومخططات DAG تُحفظ باسم المشروع لضمان تكامل ضوابط V-11 وسياسات الاعتماد.',
  },
  SWARM: {
    kind: 'SWARM',
    displayNameAr: 'سرب عمل متعدد الوكلاء (Swarm)',
    canonicalTable: 'swarm_templates',
    ownershipBoundary: 'PROJECT_OR_GLOBAL',
    supportsGuidedBuilder: true,
    supportsAdvancedStudio: true,
    isolationKey: 'project_id',
    legacyPolicy: 'قوالب السرب التأسيسية متاحة كأمثلة معمارية؛ أسراب المطور المخصصة تخضع لمشروعه وفحص الأمان.',
  },
  CONNECTOR: {
    kind: 'CONNECTOR',
    displayNameAr: 'موصل أنظمة مؤسسية (Connector Definition)',
    canonicalTable: 'zoon_database_connections',
    metadataTable: 'REGISTERED_CONNECTORS',
    ownershipBoundary: 'PROJECT',
    supportsGuidedBuilder: true,
    supportsAdvancedStudio: true,
    isolationKey: 'project_id',
    legacyPolicy: 'تعريف الموصل يحدد العقد والساندبوكس؛ صلاحيات وبيانات العميل الفعلية معزولة دستورياً في BD-CONNECT.',
  },
  KNOWLEDGE: {
    kind: 'KNOWLEDGE',
    displayNameAr: 'مكمن المعرفة المشترك للمشروع (Knowledge Vault)',
    canonicalTable: 'agent_knowledge_sources',
    metadataTable: 'agent_memory',
    ownershipBoundary: 'PROJECT',
    supportsGuidedBuilder: true,
    supportsAdvancedStudio: true,
    isolationKey: 'project_id',
    legacyPolicy: 'المعرفة تتبع المشروع حصراً ولا يملكها الوكيل؛ ترتبط بالوكلاء كإشارة مرجعية داخل نفس المشروع.',
  },
};

/**
 * Validates request authentication and ownership context.
 * Prevents spoofing or cross-tenant project manipulation.
 */
export function validateProjectOwnershipContext(
  reqContext: Partial<ProjectOwnershipScope>,
  targetProjectId?: string
): { valid: boolean; scope?: ProjectOwnershipScope; error?: string; errorCode?: string } {
  if (!reqContext.userId || reqContext.userId.trim() === '') {
    return {
      valid: false,
      error: 'UNAUTHENTICATED: هوية المستخدم مطلوبة للوصول إلى مكونات المشروع.',
      errorCode: 'AUTH_REQUIRED',
    };
  }

  if (!reqContext.organizationId || reqContext.organizationId.trim() === '') {
    return {
      valid: false,
      error: 'ORGANIZATION_REQUIRED: معرف المنظمة التابع لها المشروع مطلوب.',
      errorCode: 'ORG_REQUIRED',
    };
  }

  if (!reqContext.projectId || reqContext.projectId.trim() === '') {
    return {
      valid: false,
      error: 'PROJECT_REQUIRED: معرف المشروع مطلوب لإلزام حدود العزل.',
      errorCode: 'PROJECT_REQUIRED',
    };
  }

  // Cross-project boundary guard: client cannot request a project different from their verified session scope
  if (targetProjectId && targetProjectId !== reqContext.projectId) {
    return {
      valid: false,
      error: `CROSS_PROJECT_FORBIDDEN: لا تملك صلاحية الوصول إلى المشروع (${targetProjectId}) من سياق المشروع المعتمد (${reqContext.projectId}).`,
      errorCode: 'CROSS_PROJECT_TAMPERING',
    };
  }

  return {
    valid: true,
    scope: {
      userId: reqContext.userId,
      organizationId: reqContext.organizationId,
      projectId: reqContext.projectId,
      role: reqContext.role || 'DEVELOPER',
      environment: reqContext.environment || 'DEV',
    },
  };
}

/**
 * Filters a list of entities so only those belonging to activeProjectId are returned.
 * System catalog entities (templates and baseline platform agents) are included as read-only.
 * Cross-project records (owned by a different project) are strictly excluded.
 */
export function enforceProjectScoping<T extends ProjectScopedEntity>(
  entities: T[],
  activeProjectId: string,
  options: { allowSystemCatalog?: boolean } = { allowSystemCatalog: true }
): T[] {
  if (!activeProjectId) return entities;

  return entities.filter((entity) => {
    // 1. If entity explicitly belongs to another project, strictly isolate and exclude it
    if (entity.project_id && entity.project_id !== activeProjectId) {
      return false;
    }

    // 2. Direct project ownership match
    if (entity.project_id === activeProjectId) {
      return true;
    }

    // Normalize allowed_tenant_scopes from string or array
    let scopes: string[] = [];
    const rawScopes: any = entity.allowed_tenant_scopes;
    if (Array.isArray(rawScopes)) {
      scopes = rawScopes;
    } else if (typeof rawScopes === 'string' && rawScopes.trim() !== '') {
      try {
        const parsed = JSON.parse(rawScopes);
        scopes = Array.isArray(parsed) ? parsed : [rawScopes];
      } catch {
        scopes = rawScopes.split(',').map((s: string) => s.trim());
      }
    }

    // 3. Tenant scopes check (if entity explicitly grants activeProjectId)
    if (scopes.includes(activeProjectId)) {
      return true;
    }

    // 4. System Catalog / Baseline Platform items (available across all projects as baseline templates)
    if (options.allowSystemCatalog) {
      const isSystemCatalog =
        entity.is_system === true ||
        entity.scope === 'GLOBAL_SYSTEM_CATALOG' ||
        scopes.includes('system') ||
        scopes.includes('*') ||
        scopes.includes('default_tenant') ||
        (!entity.project_id && entity.scope !== 'UNASSIGNED_LEGACY');

      if (isSystemCatalog) {
        return true;
      }
    }

    // Reject all other records (belong to different projects or unassigned drafts when allowSystemCatalog is false)
    return false;
  });
}

/**
 * Checks whether an actor in actorScope is permitted to create, update, or delete the entity.
 */
export function verifyEntityMutationAccess<T extends ProjectScopedEntity>(
  actorScope: ProjectOwnershipScope,
  existingEntity: T | null,
  targetProjectId: string
): { permitted: boolean; error?: string; errorCode?: string } {
  // 1. Target project must match the actor's verified project scope
  if (targetProjectId !== actorScope.projectId) {
    return {
      permitted: false,
      error: `CROSS_PROJECT_MUTATION_FORBIDDEN: لا يمكن إنشاء أو تعديل مكونات في المشروع (${targetProjectId}) من سياق (${actorScope.projectId}).`,
      errorCode: 'CROSS_PROJECT_MUTATION_DENIED',
    };
  }

  // 2. If entity already exists in DB, ensure it belongs to the current project
  if (existingEntity) {
    // System catalog items cannot be mutated directly in-place
    if (existingEntity.is_system === true || existingEntity.scope === 'GLOBAL_SYSTEM_CATALOG') {
      return {
        permitted: false,
        error: 'SYSTEM_CATALOG_IMMUTABLE: لا يمكن تعديل قوالب النظام الأساسية مباشرة. قم بإنشاء نسخة مشتقة (Fork) داخل مشروعك.',
        errorCode: 'CANNOT_MUTATE_SYSTEM_CATALOG',
      };
    }

    // If existing entity is owned by another project, reject mutation
    if (existingEntity.project_id && existingEntity.project_id !== actorScope.projectId) {
      return {
        permitted: false,
        error: `CROSS_PROJECT_OVERWRITE_FORBIDDEN: المكون (${existingEntity.agent_key || existingEntity.id}) مملوك للمشروع (${existingEntity.project_id}) ولا يمكن تعديله من المشروع (${actorScope.projectId}).`,
        errorCode: 'CROSS_PROJECT_OVERWRITE_DENIED',
      };
    }

    // If existing entity belongs to another organization, reject
    if (existingEntity.organization_id && existingEntity.organization_id !== actorScope.organizationId) {
      return {
        permitted: false,
        error: 'CROSS_ORGANIZATION_FORBIDDEN: لا يمكن تعديل مكونات تابعة لمنظمة أخرى.',
        errorCode: 'CROSS_ORG_MUTATION_DENIED',
      };
    }
  }

  return { permitted: true };
}

/**
 * Replaces the open wildcard `['*']` with strict project/organization scoping.
 */
export function resolveAllowedTenantScopes(
  projectId: string,
  organizationId?: string
): string[] {
  const scopes: string[] = [];
  if (projectId && projectId.trim() !== '') {
    scopes.push(projectId.trim());
  }
  if (organizationId && organizationId.trim() !== '' && !scopes.includes(organizationId.trim())) {
    scopes.push(organizationId.trim());
  }
  // Never return an empty array that defaults to wildcard
  return scopes.length > 0 ? scopes : ['restricted-sandbox'];
}

/**
 * Classifies legacy records to protect system templates and avoid arbitrary assignment.
 */
export function classifyRecordScope<T extends ProjectScopedEntity>(entity: T): RecordScopeType {
  if (entity.is_system === true || entity.scope === 'GLOBAL_SYSTEM_CATALOG') {
    return 'GLOBAL_SYSTEM_CATALOG';
  }
  if (entity.project_id && entity.project_id.trim() !== '') {
    return 'PROJECT_SCOPED';
  }
  return 'UNASSIGNED_LEGACY';
}
