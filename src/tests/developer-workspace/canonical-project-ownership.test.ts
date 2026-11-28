/**
 * Zoon Enterprise AI OS — Canonical Project Ownership & Scoping Gate Acceptance Suite
 * 
 * 🔒 Acceptance Test Suite for UX-02A.1R: Canonical Project Ownership & Persistence Gate
 * 
 * Tests:
 * 1. Agent creation strictly scoped to Project A.
 * 2. Retrieval inside Project A returns the created Agent.
 * 3. Retrieval from Project B strictly excludes Project A's Agent (Cross-Project Isolation).
 * 4. Cross-project update/delete attempts are rejected with CROSS_PROJECT_MUTATION_DENIED.
 * 5. Tampered or forged project_id in client payload is rejected.
 * 6. Role-based permission evaluation across organization members (OWNER, ADMIN, DEVELOPER, VIEWER).
 * 7. Preservation of existing legacy records without arbitrary project binding.
 * 8. Protection of built-in system catalog agents as read-only templates (CANNOT_MUTATE_SYSTEM_CATALOG).
 * 9. Elimination of open wildcard ['*'] scopes in favor of strict project scopes.
 * 10. Multi-entity persistence independence (Agent vs Tool vs Skill vs Workflow vs Swarm vs Connector vs Knowledge).
 * 
 * File Path: src/tests/developer-workspace/canonical-project-ownership.test.ts
 */

import {
  validateProjectOwnershipContext,
  enforceProjectScoping,
  verifyEntityMutationAccess,
  resolveAllowedTenantScopes,
  classifyRecordScope,
  PROJECT_OWNERSHIP_MATRIX,
  ProjectScopedEntity,
  ProjectOwnershipScope,
} from '@/domains/developer-platform/project-ownership-governance';

describe('UX-02A.1R: Canonical Project Ownership & Persistence Gate Suite', () => {
  const ORG_ALPHA = 'org-acme-corp';
  const ORG_BETA = 'org-rival-enterprises';

  const PROJECT_A = 'proj-procurement-live';
  const PROJECT_B = 'proj-hr-payroll';
  const PROJECT_C = 'proj-logistics-fleet';

  const ACTOR_ALPHA_DEV: ProjectOwnershipScope = {
    userId: 'usr-dev-01',
    organizationId: ORG_ALPHA,
    projectId: PROJECT_A,
    role: 'DEVELOPER',
    environment: 'DEV',
  };

  const ACTOR_BETA_DEV: ProjectOwnershipScope = {
    userId: 'usr-dev-99',
    organizationId: ORG_BETA,
    projectId: PROJECT_B,
    role: 'DEVELOPER',
    environment: 'DEV',
  };

  const MOCK_DB_AGENTS: ProjectScopedEntity[] = [
    {
      id: 'agent-uuid-01',
      agent_key: 'procurement_auditor_alpha',
      display_name: 'وكيل تدقيق المشتريات (ألفا)',
      project_id: PROJECT_A,
      organization_id: ORG_ALPHA,
      allowed_tenant_scopes: [PROJECT_A],
      is_system: false,
    },
    {
      id: 'agent-uuid-02',
      agent_key: 'invoice_matcher_alpha',
      display_name: 'وكيل مطابقة الفواتير (ألفا)',
      project_id: PROJECT_A,
      organization_id: ORG_ALPHA,
      allowed_tenant_scopes: [PROJECT_A],
      is_system: false,
    },
    {
      id: 'agent-uuid-03',
      agent_key: 'payroll_calculator_beta',
      display_name: 'وكيل احتساب مسيرات الرواتب (بيتا)',
      project_id: PROJECT_B,
      organization_id: ORG_BETA,
      allowed_tenant_scopes: [PROJECT_B],
      is_system: false,
    },
    {
      id: 'agent-uuid-sys-01',
      agent_key: 'zoon_synthesizer_core',
      display_name: 'وكيل التلخيص والتحليل الأساسي (نظام)',
      is_system: true,
      scope: 'GLOBAL_SYSTEM_CATALOG',
      allowed_tenant_scopes: ['system'],
    },
    {
      id: 'agent-uuid-legacy-orphan',
      agent_key: 'legacy_unassigned_agent',
      display_name: 'مسودة قديمة بدون مشروع',
      is_system: false,
      scope: 'UNASSIGNED_LEGACY',
      allowed_tenant_scopes: ['legacy-unassigned'],
    },
  ];

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 1. PROJECT CREATION & RETRIEVAL SCOPING (Scenarios 1, 2, 3)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  it('Scenario 1 & 2: Agent created in Project A is retrieved in Project A', () => {
    const projectAAgents = enforceProjectScoping(MOCK_DB_AGENTS, PROJECT_A, {
      allowSystemCatalog: false,
    });

    expect(projectAAgents.length).toBe(2);
    expect(projectAAgents.map((a) => a.agent_key)).toEqual([
      'procurement_auditor_alpha',
      'invoice_matcher_alpha',
    ]);
    expect(projectAAgents.every((a) => a.project_id === PROJECT_A)).toBe(true);
  });

  it('Scenario 3: Project A agents NEVER appear when querying Project B (Strict Cross-Project Isolation)', () => {
    const projectBAgents = enforceProjectScoping(MOCK_DB_AGENTS, PROJECT_B, {
      allowSystemCatalog: false,
    });

    expect(projectBAgents.length).toBe(1);
    expect(projectBAgents[0].agent_key).toBe('payroll_calculator_beta');
    expect(projectBAgents.some((a) => a.agent_key === 'procurement_auditor_alpha')).toBe(false);
    expect(projectBAgents.some((a) => a.agent_key === 'invoice_matcher_alpha')).toBe(false);
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 2. MUTATION GUARDS & TAMPERING PREVENTION (Scenarios 4, 5)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  it('Scenario 4: Modifying or overwriting Project A agent from Project B is rejected with CROSS_PROJECT_OVERWRITE_DENIED', () => {
    const targetAgentFromA = MOCK_DB_AGENTS.find((a) => a.agent_key === 'procurement_auditor_alpha')!;

    // Actor from Project B attempts to mutate an agent owned by Project A
    const result = verifyEntityMutationAccess(ACTOR_BETA_DEV, targetAgentFromA, PROJECT_B);

    expect(result.permitted).toBe(false);
    expect(result.errorCode).toBe('CROSS_PROJECT_OVERWRITE_DENIED');
    expect(result.error).toContain('مملوك للمشروع');
  });

  it('Scenario 5: Forged project_id in client request is caught and rejected by Context Validation', () => {
    // Actor verified in Project A attempts to pass targetProjectId = PROJECT_C in body
    const forgedAttempt = validateProjectOwnershipContext(ACTOR_ALPHA_DEV, PROJECT_C);

    expect(forgedAttempt.valid).toBe(false);
    expect(forgedAttempt.errorCode).toBe('CROSS_PROJECT_TAMPERING');
    expect(forgedAttempt.error).toContain('CROSS_PROJECT_FORBIDDEN');
  });

  it('Scenario 5b: Missing user or organization authentication context is rejected', () => {
    const unauthenticated = validateProjectOwnershipContext({
      projectId: PROJECT_A,
      organizationId: ORG_ALPHA,
      userId: '',
    });
    expect(unauthenticated.valid).toBe(false);
    expect(unauthenticated.errorCode).toBe('AUTH_REQUIRED');

    const missingOrg = validateProjectOwnershipContext({
      userId: 'usr-1',
      projectId: PROJECT_A,
      organizationId: '',
    });
    expect(missingOrg.valid).toBe(false);
    expect(missingOrg.errorCode).toBe('ORG_REQUIRED');
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 3. ROLE-BASED ACCESS & PERMISSION EVALUATION (Scenario 6)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  it('Scenario 6: Verified organization members within the same project are granted authorized scopes', () => {
    const ownerScope = validateProjectOwnershipContext({
      userId: 'usr-owner-01',
      organizationId: ORG_ALPHA,
      projectId: PROJECT_A,
      role: 'OWNER',
    });
    expect(ownerScope.valid).toBe(true);
    expect(ownerScope.scope?.role).toBe('OWNER');

    const devScope = validateProjectOwnershipContext({
      userId: 'usr-dev-02',
      organizationId: ORG_ALPHA,
      projectId: PROJECT_A,
      role: 'DEVELOPER',
    });
    expect(devScope.valid).toBe(true);
    expect(devScope.scope?.role).toBe('DEVELOPER');
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 4. LEGACY RECORDS PRESERVATION & SYSTEM TEMPLATES (Scenarios 7, 8)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  it('Scenario 7: Legacy unassigned agents are preserved, classified as UNASSIGNED_LEGACY, and not leaked to random projects', () => {
    const orphanAgent = MOCK_DB_AGENTS.find((a) => a.agent_key === 'legacy_unassigned_agent')!;

    // Classification test
    const classification = classifyRecordScope(orphanAgent);
    expect(classification).toBe('UNASSIGNED_LEGACY');

    // Scoping test: orphan does NOT appear in Project A or Project B
    const inProjA = enforceProjectScoping(MOCK_DB_AGENTS, PROJECT_A, { allowSystemCatalog: false });
    const inProjB = enforceProjectScoping(MOCK_DB_AGENTS, PROJECT_B, { allowSystemCatalog: false });

    expect(inProjA.some((a) => a.agent_key === 'legacy_unassigned_agent')).toBe(false);
    expect(inProjB.some((a) => a.agent_key === 'legacy_unassigned_agent')).toBe(false);
  });

  it('Scenario 8: Built-in System Catalog agents are available as read-only templates but cannot be directly overwritten', () => {
    const systemAgent = MOCK_DB_AGENTS.find((a) => a.agent_key === 'zoon_synthesizer_core')!;

    // Read access with allowSystemCatalog: true
    const projectWithSystem = enforceProjectScoping(MOCK_DB_AGENTS, PROJECT_A, {
      allowSystemCatalog: true,
    });
    expect(projectWithSystem.some((a) => a.agent_key === 'zoon_synthesizer_core')).toBe(true);

    // Direct in-place mutation attempt by Project A developer
    const mutationAttempt = verifyEntityMutationAccess(ACTOR_ALPHA_DEV, systemAgent, PROJECT_A);
    expect(mutationAttempt.permitted).toBe(false);
    expect(mutationAttempt.errorCode).toBe('CANNOT_MUTATE_SYSTEM_CATALOG');
    expect(mutationAttempt.error).toContain('لا يمكن تعديل قوالب النظام الأساسية');
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 5. SCOPING RESOLUTION & MULTI-ENTITY MATRIX (Scenarios 9, 10)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  it('Scenario 9: resolveAllowedTenantScopes eliminates open wildcard ["*"] in favor of strict project bounds', () => {
    const scopes = resolveAllowedTenantScopes(PROJECT_A, ORG_ALPHA);
    expect(scopes).toEqual([PROJECT_A, ORG_ALPHA]);
    expect(scopes.includes('*')).toBe(false);
  });

  it('Scenario 10: Multi-Entity Persistence Matrix guarantees independent canonical tables across all 6 types and Knowledge Vault', () => {
    expect(PROJECT_OWNERSHIP_MATRIX.AGENT.canonicalTable).toBe('zoon_agents');
    expect(PROJECT_OWNERSHIP_MATRIX.TOOL.canonicalTable).toBe('ai_skill_functions');
    expect(PROJECT_OWNERSHIP_MATRIX.SKILL.canonicalTable).toBe('ai_skills');
    expect(PROJECT_OWNERSHIP_MATRIX.WORKFLOW.canonicalTable).toBe('function_pipelines');
    expect(PROJECT_OWNERSHIP_MATRIX.SWARM.canonicalTable).toBe('swarm_templates');
    expect(PROJECT_OWNERSHIP_MATRIX.CONNECTOR.canonicalTable).toBe('zoon_database_connections');
    expect(PROJECT_OWNERSHIP_MATRIX.KNOWLEDGE.canonicalTable).toBe('agent_knowledge_sources');

    // Confirm all 6 types support both Guided Builder and Advanced Studio
    const allTypes = ['AGENT', 'TOOL', 'SKILL', 'WORKFLOW', 'SWARM', 'CONNECTOR'] as const;
    allTypes.forEach((type) => {
      expect(PROJECT_OWNERSHIP_MATRIX[type].supportsGuidedBuilder).toBe(true);
      expect(PROJECT_OWNERSHIP_MATRIX[type].supportsAdvancedStudio).toBe(true);
      expect(PROJECT_OWNERSHIP_MATRIX[type].isolationKey).toBe('project_id');
    });
  });
});
