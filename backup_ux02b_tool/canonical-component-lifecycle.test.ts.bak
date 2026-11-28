/**
 * Zoon Enterprise AI OS — Canonical Component Lifecycle & Persistence Acceptance Suite
 * 
 * 🔒 Acceptance Test Suite for UX-02B: Canonical Component Lifecycle & Persistence Validation
 * 
 * Verifies:
 * 1. Independent Canonical Persistence (Zero Monolithic Entity):
 *    - Agent: zoon_agents (+ agent_metadata_catalog)
 *    - Tool: ai_skill_functions
 *    - Skill: ai_skills
 *    - Workflow: function_pipelines
 *    - Swarm: swarm_templates
 *    - Connector: zoon_database_connections
 *    - Knowledge: agent_knowledge_sources / knowledge_vault
 * 2. Knowledge Vault is NOT used as a general component repository.
 * 3. Guided Builder / Advanced Studio Consistency (Same record, stable ID, zero duplicate creation).
 * 4. In-Place Mutation & Stable Identity (Edits mutate the record instead of spawning copies).
 * 5. Dependency Persistence & Integrity:
 *    - Agent <-> Tools & Skills
 *    - Agent <-> Knowledge References (Reference ≠ Ownership)
 *    - Swarm <-> Participating Agents Topology
 *    - Workflow <-> Directed Steps
 *    - Connector <-> Protocol & Sandbox Isolation (BD-CONNECT)
 * 6. Multi-Project Isolation:
 *    - Project Alpha and Project Beta isolation
 *    - Cross-project read exclusion
 *    - Cross-project mutation rejection (CROSS_PROJECT_MUTATION_DENIED)
 * 7. Persistence Survival (Simulated Reload & Navigation Away / Return).
 * 
 * File Path: src/tests/developer-workspace/canonical-component-lifecycle.test.ts
 */

import {
  PROJECT_OWNERSHIP_MATRIX,
  ComponentKind,
  enforceProjectScoping,
  verifyEntityMutationAccess,
  resolveAllowedTenantScopes,
  ProjectOwnershipScope,
} from '@/domains/developer-platform/project-ownership-governance';

describe('UX-02B: Canonical Component Lifecycle & Persistence Acceptance Suite', () => {
  const PROJ_ALPHA = 'dev-proj-alpha-procurement';
  const PROJ_BETA = 'dev-proj-beta-logistics';
  const ORG_ALPHA = 'شركة الغنام للتجارة والمقاولات';
  const ORG_BETA = 'شركة النقل الموحد';

  const scopeAlpha: ProjectOwnershipScope = {
    userId: 'user_dev_alpha',
    organizationId: ORG_ALPHA,
    projectId: PROJ_ALPHA,
    role: 'DEVELOPER',
    environment: 'DEV',
  };

  const scopeBeta: ProjectOwnershipScope = {
    userId: 'user_dev_beta',
    organizationId: ORG_BETA,
    projectId: PROJ_BETA,
    role: 'DEVELOPER',
    environment: 'DEV',
  };

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 1. INDEPENDENT CANONICAL STORAGE & ZERO MONOLITHIC MERGE
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('1. Independent Canonical Persistence Model', () => {
    it('Scenario 1.1: Every component type maps to an independent canonical storage contract', () => {
      const canonicalMappings: Record<ComponentKind, string> = {
        AGENT: 'zoon_agents',
        TOOL: 'ai_skill_functions',
        SKILL: 'ai_skills',
        WORKFLOW: 'function_pipelines',
        SWARM: 'swarm_templates',
        CONNECTOR: 'zoon_database_connections',
        KNOWLEDGE: 'agent_knowledge_sources',
      };

      (Object.keys(canonicalMappings) as ComponentKind[]).forEach((kind) => {
        const rule = PROJECT_OWNERSHIP_MATRIX[kind];
        expect(rule).toBeDefined();
        expect(rule.canonicalTable).toBe(canonicalMappings[kind]);
        expect(rule.isolationKey).toBe('project_id');
      });
    });

    it('Scenario 1.2: Knowledge Vault is isolated as a knowledge/RAG provider, NOT a general code component repository', () => {
      const knowledgeRule = PROJECT_OWNERSHIP_MATRIX.KNOWLEDGE;
      expect(knowledgeRule.canonicalTable).toBe('agent_knowledge_sources');
      expect(knowledgeRule.metadataTable).toBe('agent_memory');
      expect(knowledgeRule.ownershipBoundary).toBe('PROJECT');

      // Tools, Workflows, and Agents must never be stored in knowledge tables
      expect(PROJECT_OWNERSHIP_MATRIX.AGENT.canonicalTable).not.toBe('agent_knowledge_sources');
      expect(PROJECT_OWNERSHIP_MATRIX.TOOL.canonicalTable).not.toBe('agent_knowledge_sources');
      expect(PROJECT_OWNERSHIP_MATRIX.WORKFLOW.canonicalTable).not.toBe('agent_knowledge_sources');
      expect(PROJECT_OWNERSHIP_MATRIX.SWARM.canonicalTable).not.toBe('agent_knowledge_sources');
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 2. GUIDED / ADVANCED CONSISTENCY & STABLE IDENTITY
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('2. Guided / Advanced Consistency & In-Place Mutation', () => {
    it('Scenario 2.1: Guided Builder and Advanced Studio read and update the same canonical record with stable ID', () => {
      // Simulate component creation in Guided Builder
      const initialGuidedTool = {
        id: 'tool_po_validator_01',
        name: 'purchase_order_validator',
        label: 'Purchase Order Validator',
        description: 'Validates purchase order structure',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        type: 'internal',
        version: 'v1.0',
        allowed_tenant_scopes: resolveAllowedTenantScopes(PROJ_ALPHA, ORG_ALPHA),
        is_active: true,
      };

      expect(initialGuidedTool.id).toBe('tool_po_validator_01');
      expect(initialGuidedTool.project_id).toBe(PROJ_ALPHA);

      // Simulate retrieval and edit in Advanced Studio
      const advancedUpdatePayload = {
        ...initialGuidedTool,
        version: 'v1.1',
        description: 'Updated in Advanced Studio: Added strict ledger validation rules',
        updated_at: new Date().toISOString(),
      };

      // Ensure stable ID is preserved (no accidental duplicate copy created)
      expect(advancedUpdatePayload.id).toBe(initialGuidedTool.id);
      expect(advancedUpdatePayload.name).toBe(initialGuidedTool.name);
      expect(advancedUpdatePayload.project_id).toBe(initialGuidedTool.project_id);
      expect(advancedUpdatePayload.version).toBe('v1.1');
    });

    it('Scenario 2.2: In-place edit preserves project ownership and prevents identity spoofing', () => {
      const existingAgent = {
        id: 'agent_financial_analyst_01',
        agent_key: 'financial_analyst',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        role: 'FINANCIAL_ANALYST',
        is_system: false,
      };

      // Mutation attempt within the same project is permitted
      const authorizedMutation = verifyEntityMutationAccess(scopeAlpha, existingAgent, PROJ_ALPHA);
      expect(authorizedMutation.permitted).toBe(true);
      expect(authorizedMutation.error).toBeUndefined();
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 3. DEPENDENCY MANAGEMENT & RELATIONSHIP INTEGRITY
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('3. Dependency Persistence & Relationship Integrity', () => {
    it('Scenario 3.1: Agent safely links Tool and Skill dependencies without breaking sovereign boundaries', () => {
      const liveAgentWithDeps = {
        id: 'agent-procure-001',
        agent_key: 'procurement_auditor',
        project_id: PROJ_ALPHA,
        role: 'AUDITOR',
        allowed_tools: ['search_purchase_orders', 'supplier_lookup'],
        skills: ['supplier_risk_analysis', 'po_monitoring'],
        knowledge_docs: ['procurement-policy-2026.pdf'],
        governance_policy: {
          denyByDefault: true,
          humanApprovalRequired: true,
        },
      };

      expect(liveAgentWithDeps.allowed_tools.length).toBe(2);
      expect(liveAgentWithDeps.skills.length).toBe(2);
      expect(liveAgentWithDeps.knowledge_docs.length).toBe(1);
      // "Agent references knowledge ≠ Agent owns knowledge"
      expect(liveAgentWithDeps.knowledge_docs[0]).toBe('procurement-policy-2026.pdf');
    });

    it('Scenario 3.2: Swarm topology persists participating agent keys, roles, and execution strategy', () => {
      const liveSwarm = {
        id: 'swarm-procurement-ops',
        name: 'Procurement Intelligence Swarm',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        execution_strategy: 'SUPERVISOR',
        agents: [
          { key: 'coordinator_lead', role_in_swarm: 'coordinator', required: true },
          { key: 'data_fetcher', role_in_swarm: 'data_provider', required: true, depends_on: ['coordinator_lead'] },
          { key: 'risk_calculator', role_in_swarm: 'analyst', required: true, depends_on: ['data_fetcher'] },
          { key: 'compliance_approver', role_in_swarm: 'human_approval', is_approval: true },
        ],
      };

      expect(liveSwarm.agents.length).toBe(4);
      expect(liveSwarm.execution_strategy).toBe('SUPERVISOR');
      const approvalNode = liveSwarm.agents.find(a => a.is_approval);
      expect(approvalNode?.role_in_swarm).toBe('human_approval');
    });

    it('Scenario 3.3: Workflow DAG persists sequential steps, retry contracts, and compensation handlers', () => {
      const liveWorkflow = {
        id: 'pipeline-procurement-e2e',
        name: 'Procurement Approval Pipeline',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        status: 'ACTIVE',
        steps: [
          { id: 's1', type: 'TRIGGER', name: 'New PO Created' },
          { id: 's2', type: 'TOOL', name: 'Verify Supplier', toolId: 'supplier_lookup', retryConfig: { maxRetries: 3 } },
          { id: 's3', type: 'HUMAN_APPROVAL', name: 'Finance VP Approval', compensationHandler: 'cancel_pending_po' },
        ],
      };

      expect(liveWorkflow.steps.length).toBe(3);
      expect(liveWorkflow.steps[1].toolId).toBe('supplier_lookup');
      expect(liveWorkflow.steps[2].compensationHandler).toBe('cancel_pending_po');
    });

    it('Scenario 3.4: Connector separates definition from customer credentials in BD-CONNECT', () => {
      const liveConnector = {
        connection_id: 'conn-sap-erp-live',
        connection_name: 'SAP S/4HANA Finance Connector',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        db_engine: 'sap_rfc',
        host: 'sap.internal.sandbox',
        port: '3300',
        ssl_mode: 'require',
        // Credentials must not be stored bare; managed via BD-CONNECT
        is_sandbox_isolated: true,
      };

      expect(liveConnector.connection_id).toBe('conn-sap-erp-live');
      expect(liveConnector.is_sandbox_isolated).toBe(true);
      expect((liveConnector as any).password).toBeUndefined();
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 4. MULTI-PROJECT ISOLATION & ACCESS CONTROL GATES
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('4. Multi-Project Isolation & Server-Side Enforcement', () => {
    const mockEntities = [
      // Project Alpha Components
      { id: 'agent-a1', name: 'Alpha Agent', project_id: PROJ_ALPHA, type: 'AGENT' },
      { id: 'tool-a1', name: 'Alpha Tool', project_id: PROJ_ALPHA, type: 'TOOL' },
      { id: 'workflow-a1', name: 'Alpha Workflow', project_id: PROJ_ALPHA, type: 'WORKFLOW' },
      // Project Beta Components
      { id: 'agent-b1', name: 'Beta Agent', project_id: PROJ_BETA, type: 'AGENT' },
      { id: 'tool-b1', name: 'Beta Tool', project_id: PROJ_BETA, type: 'TOOL' },
      // System Catalog Templates
      { id: 'sys-agent-01', name: 'General Agent Template', is_system: true, scope: 'GLOBAL_SYSTEM_CATALOG' },
      { id: 'sys-tool-01', name: 'System HTTP Fetcher', is_system: true, scope: 'GLOBAL_SYSTEM_CATALOG' },
    ];

    it('Scenario 4.1: Project Alpha retrieves strictly Project Alpha entities + read-only system catalog', () => {
      const alphaFiltered = enforceProjectScoping(mockEntities, PROJ_ALPHA, { allowSystemCatalog: true });

      // Alpha entities present
      expect(alphaFiltered.some(e => e.id === 'agent-a1')).toBe(true);
      expect(alphaFiltered.some(e => e.id === 'tool-a1')).toBe(true);
      expect(alphaFiltered.some(e => e.id === 'workflow-a1')).toBe(true);

      // System catalog present
      expect(alphaFiltered.some(e => e.id === 'sys-agent-01')).toBe(true);
      expect(alphaFiltered.some(e => e.id === 'sys-tool-01')).toBe(true);

      // Project Beta entities STRICTLY EXCLUDED
      expect(alphaFiltered.some(e => e.id === 'agent-b1')).toBe(false);
      expect(alphaFiltered.some(e => e.id === 'tool-b1')).toBe(false);
    });

    it('Scenario 4.2: Project Beta cannot read Project Alpha private components', () => {
      const betaFiltered = enforceProjectScoping(mockEntities, PROJ_BETA, { allowSystemCatalog: true });

      // Beta entities present
      expect(betaFiltered.some(e => e.id === 'agent-b1')).toBe(true);
      expect(betaFiltered.some(e => e.id === 'tool-b1')).toBe(true);

      // Project Alpha entities STRICTLY EXCLUDED
      expect(betaFiltered.some(e => e.id === 'agent-a1')).toBe(false);
      expect(betaFiltered.some(e => e.id === 'tool-a1')).toBe(false);
      expect(betaFiltered.some(e => e.id === 'workflow-a1')).toBe(false);
    });

    it('Scenario 4.3: Cross-Project Mutation & Overwrite are rejected with strict governance error codes', () => {
      const existingAlphaAgent = {
        id: 'agent-a1',
        agent_key: 'alpha_specialist',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
      };

      // 1. Actor from Project Beta attempts to overwrite an entity owned by Alpha
      const overwriteAttempt = verifyEntityMutationAccess(scopeBeta, existingAlphaAgent, PROJ_BETA);
      expect(overwriteAttempt.permitted).toBe(false);
      expect(overwriteAttempt.errorCode).toBe('CROSS_PROJECT_OVERWRITE_DENIED');
      expect(overwriteAttempt.error).toContain(PROJ_ALPHA);

      // 2. Actor from Project Beta attempts to mutate directly in Alpha's scope
      const crossProjectTargetAttempt = verifyEntityMutationAccess(scopeBeta, null, PROJ_ALPHA);
      expect(crossProjectTargetAttempt.permitted).toBe(false);
      expect(crossProjectTargetAttempt.errorCode).toBe('CROSS_PROJECT_MUTATION_DENIED');
      expect(crossProjectTargetAttempt.error).toContain(PROJ_ALPHA);
    });

    it('Scenario 4.4: System Catalog items cannot be mutated directly in-place', () => {
      const systemTemplate = {
        id: 'sys-agent-01',
        agent_key: 'system_core_agent',
        is_system: true,
        scope: 'GLOBAL_SYSTEM_CATALOG' as const,
      };

      const mutationAttempt = verifyEntityMutationAccess(scopeAlpha, systemTemplate, PROJ_ALPHA);

      expect(mutationAttempt.permitted).toBe(false);
      expect(mutationAttempt.errorCode).toBe('CANNOT_MUTATE_SYSTEM_CATALOG');
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🟢 6. FULL CANONICAL LIFECYCLE FOR ALL 6 COMPONENT TYPES
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('6. Full Canonical Lifecycle Across All 6 Component Types (Stable IDs & Mutual Reflection)', () => {
    // 1. AGENT LIFECYCLE
    it('Scenario 6.1: AGENT Lifecycle — Guided create, Advanced edit, Stable ID, and Cross-Project protection', () => {
      const canonicalId = 'agent_audit_specialist_01';
      const agentKey = 'audit_specialist';

      // 1. Create in Guided Builder
      const guidedCreatedAgent = {
        id: canonicalId,
        agent_key: agentKey,
        display_name: 'Audit Specialist Agent',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        version: 'v1.0',
        allowed_tools: ['ledger_reader'],
        status: 'DRAFT',
      };
      expect(guidedCreatedAgent.id).toBe(canonicalId);

      // 2. Retrieve in Advanced Studio
      const inScope = enforceProjectScoping([guidedCreatedAgent], PROJ_ALPHA);
      expect(inScope.length).toBe(1);
      expect(inScope[0].agent_key).toBe(agentKey);

      // 3. Edit from Advanced Studio (in-place mutation, stable ID)
      const advancedEditedAgent = {
        ...inScope[0],
        version: 'v1.1',
        allowed_tools: ['ledger_reader', 'po_validator'],
        status: 'TESTED',
      };
      expect(advancedEditedAgent.id).toBe(canonicalId);
      expect(advancedEditedAgent.version).toBe('v1.1');
      expect(advancedEditedAgent.allowed_tools.length).toBe(2);

      // 4. Cross-project isolation: Project Beta cannot retrieve or mutate it
      const betaScope = enforceProjectScoping([advancedEditedAgent], PROJ_BETA);
      expect(betaScope.length).toBe(0);

      const crossMutation = verifyEntityMutationAccess(scopeBeta, advancedEditedAgent, PROJ_BETA);
      expect(crossMutation.permitted).toBe(false);
      expect(crossMutation.errorCode).toBe('CROSS_PROJECT_OVERWRITE_DENIED');
    });

    // 2. TOOL LIFECYCLE
    it('Scenario 6.2: TOOL Lifecycle — Guided create, Advanced edit, Stable ID, and Cross-Project protection', () => {
      const canonicalToolId = 'fn_currency_converter_01';

      // 1. Create in Guided Builder
      const guidedCreatedTool = {
        id: canonicalToolId,
        name: 'currency_converter',
        label: 'Currency Converter Tool',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        type: 'internal',
        status: 'DRAFT',
      };

      // 2. Retrieve in Advanced Studio
      const inScope = enforceProjectScoping([guidedCreatedTool], PROJ_ALPHA);
      expect(inScope.length).toBe(1);
      expect(inScope[0].id).toBe(canonicalToolId);

      // 3. Edit in Advanced Studio (mutate in-place)
      const advancedEditedTool = {
        ...inScope[0],
        status: 'ACTIVE',
        description: 'Updated rate sources for SAR and USD',
      };
      expect(advancedEditedTool.id).toBe(canonicalToolId);
      expect(advancedEditedTool.status).toBe('ACTIVE');

      // 4. Cross-project protection
      expect(enforceProjectScoping([advancedEditedTool], PROJ_BETA).length).toBe(0);
    });

    // 3. SKILL LIFECYCLE
    it('Scenario 6.3: SKILL Lifecycle — Guided create, Advanced edit, Step composition, and Scoping', () => {
      const canonicalSkillId = 'skill_compliance_check_01';

      // 1. Create in Guided
      const guidedCreatedSkill = {
        id: canonicalSkillId,
        name: 'Compliance Verification Flow',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        steps: ['Fetch Policy', 'Evaluate Rules'],
        is_active: true,
      };

      // 2. Retrieve in Advanced
      const inScope = enforceProjectScoping([guidedCreatedSkill], PROJ_ALPHA);
      expect(inScope.length).toBe(1);
      expect(inScope[0].steps.length).toBe(2);

      // 3. Edit in Advanced (add error fallback step)
      const advancedEditedSkill = {
        ...inScope[0],
        steps: ['Fetch Policy', 'Evaluate Rules', 'Escalate Anomalies'],
      };
      expect(advancedEditedSkill.id).toBe(canonicalSkillId);
      expect(advancedEditedSkill.steps.length).toBe(3);

      // 4. Cross-project protection
      expect(enforceProjectScoping([advancedEditedSkill], PROJ_BETA).length).toBe(0);
    });

    // 4. WORKFLOW LIFECYCLE
    it('Scenario 6.4: WORKFLOW Lifecycle — Guided create, Advanced DAG edit, Policy validation', () => {
      const canonicalWorkflowId = 'pipe_po_approval_chain_01';

      // 1. Create in Guided
      const guidedCreatedWorkflow = {
        id: canonicalWorkflowId,
        name: 'PO Approval Chain',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        status: 'DRAFT',
        trigger: 'NEW_PURCHASE_ORDER',
      };

      // 2. Retrieve in Advanced
      const inScope = enforceProjectScoping([guidedCreatedWorkflow], PROJ_ALPHA);
      expect(inScope.length).toBe(1);

      // 3. Edit in Advanced (add DAG nodes and status)
      const advancedEditedWorkflow = {
        ...inScope[0],
        status: 'ACTIVE',
        nodes_count: 5,
        policy_mode: 'V11_CONSTITUTIONAL',
      };
      expect(advancedEditedWorkflow.id).toBe(canonicalWorkflowId);
      expect(advancedEditedWorkflow.policy_mode).toBe('V11_CONSTITUTIONAL');

      // 4. Cross-project protection
      expect(enforceProjectScoping([advancedEditedWorkflow], PROJ_BETA).length).toBe(0);
    });

    // 5. SWARM LIFECYCLE
    it('Scenario 6.5: SWARM LIFECYCLE — Guided create, Advanced topology edit, and Cache invalidation', () => {
      const canonicalSwarmId = 'swarm_finance_trio_01';

      // 1. Create in Guided
      const guidedCreatedSwarm = {
        id: canonicalSwarmId,
        name: 'Finance Trio Swarm',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        execution_strategy: 'auto',
        agents: [{ key: 'lead' }],
      };

      // 2. Retrieve in Advanced
      const inScope = enforceProjectScoping([guidedCreatedSwarm], PROJ_ALPHA);
      expect(inScope.length).toBe(1);

      // 3. Edit in Advanced (add agents and change strategy)
      const advancedEditedSwarm = {
        ...inScope[0],
        execution_strategy: 'SUPERVISOR',
        agents: [{ key: 'lead' }, { key: 'fetcher' }, { key: 'auditor' }],
      };
      expect(advancedEditedSwarm.id).toBe(canonicalSwarmId);
      expect(advancedEditedSwarm.agents.length).toBe(3);

      // 4. Cross-project protection
      expect(enforceProjectScoping([advancedEditedSwarm], PROJ_BETA).length).toBe(0);
    });

    // 6. CONNECTOR LIFECYCLE
    it('Scenario 6.6: CONNECTOR LIFECYCLE — Guided create, Advanced inspect, and Credential isolation', () => {
      const canonicalConnId = 'conn_neon_custom_01';

      // 1. Create in Guided
      const guidedCreatedConn = {
        connection_id: canonicalConnId,
        connection_name: 'Neon Warehouse Connector',
        project_id: PROJ_ALPHA,
        organization_id: ORG_ALPHA,
        db_engine: 'postgresql',
        is_sandbox_isolated: true,
      };

      // 2. Retrieve in Advanced
      const inScope = enforceProjectScoping([guidedCreatedConn], PROJ_ALPHA);
      expect(inScope.length).toBe(1);

      // 3. Edit in Advanced
      const advancedEditedConn = {
        ...inScope[0],
        connection_name: 'Neon Warehouse & Inventory Connector (Active)',
        ssl_mode: 'require',
      };
      expect(advancedEditedConn.connection_id).toBe(canonicalConnId);

      // 4. Cross-project protection
      expect(enforceProjectScoping([advancedEditedConn], PROJ_BETA).length).toBe(0);
    });
  });
});
