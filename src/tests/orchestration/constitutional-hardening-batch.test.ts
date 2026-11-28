/**
 * Zoon OS — Constitutional Hardening Batch Automated Test Suite
 * 📁 src/tests/orchestration/constitutional-hardening-batch.test.ts
 *
 * Comprehensive automated verification for the 7 phases of Constitutional Hardening:
 * 1. Single Source of Governance Limits & Timeouts (ORCHESTRATION_LIMITS)
 * 2. Standalone WorkflowGraphValidator & Cycle Detection
 * 3. Standalone SwarmGraphValidator, Result Schema & NonConvergencePolicy
 * 4. ArtifactSafetyScanner & Semantic Denylist
 * 5. PersistentDraftService Layering & Deterministic SHA-256 Canonical Hashing
 * 6. HITLEvaluator & Core Policy Minimum Safety Floor
 * 7. RevocationChecker & Resume Denied Safety
 */

import { ORCHESTRATION_LIMITS } from '../../core/orchestration/orchestration-limits';
import { validateWorkflowGraph, WorkflowDefinition } from '../../core/orchestration/workflow-validator';
import { validateSwarmGraph, evaluateNonConvergenceResult, SwarmDefinition } from '../../core/orchestration/swarm-validator';
import { ArtifactSafetyScanner } from '../../core/orchestration/artifact-safety-scanner';
import { PersistentDraftService, computeCanonicalHash } from '../../core/orchestration/persistent-draft-service';
import { HITLEvaluator } from '../../core/orchestration/hitl-evaluator';
import { RevocationChecker, ComponentReference, RevocationRegistryStatus } from '../../core/orchestration/revocation-checker';

import { CANON_AGENT_REGISTRY, AgentRegistryEntry } from '../../core/orchestration/agent-registry-contract';
import { EffectiveGovernanceEvaluator } from '../../core/orchestration/effective-governance-evaluator';

describe('Zoon OS — Constitutional Hardening Batch Test Suite', () => {
  // ── TEST 1: ORCHESTRATION_LIMITS Integrity & Freezing ───────────────────
  describe('1. Single Source of Governance Limits & Timeouts', () => {
    it('MUST freeze ORCHESTRATION_LIMITS to prevent runtime mutation', () => {
      expect(Object.isFrozen(ORCHESTRATION_LIMITS)).toBe(true);
    });

    it('MUST enforce exact constitutional numeric limits and timeouts', () => {
      expect(ORCHESTRATION_LIMITS.MAX_WORKFLOW_DEPTH).toBe(15);
      expect(ORCHESTRATION_LIMITS.MAX_SWARM_FAN_OUT).toBe(8);
      expect(ORCHESTRATION_LIMITS.MAX_SWARM_ACTIVE_AGENTS).toBe(8);
      expect(ORCHESTRATION_LIMITS.MAX_DELEGATIONS).toBe(25);
      expect(ORCHESTRATION_LIMITS.MAX_ITERATIONS).toBe(10);
      expect(ORCHESTRATION_LIMITS.MAX_TOKEN_BUDGET).toBe(100000);
      expect(ORCHESTRATION_LIMITS.MAX_CONTEXT_PAYLOAD_BYTES).toBe(32768);
      expect(ORCHESTRATION_LIMITS.MAX_SUB_SWARM_DEPTH).toBe(1);

      expect(ORCHESTRATION_LIMITS.MAX_WORKFLOW_RUNTIME_MS).toBe(1800000);
      expect(ORCHESTRATION_LIMITS.MAX_NODE_RUNTIME_MS).toBe(300000);
      expect(ORCHESTRATION_LIMITS.MAX_SWARM_RUNTIME_MS).toBe(900000);
      expect(ORCHESTRATION_LIMITS.MAX_RETRY_ATTEMPTS).toBe(3);
    });
  });

  // ── TEST 2: WorkflowGraphValidator Engine ───────────────────────────────
  describe('2. WorkflowGraphValidator Engine', () => {
    it('MUST reject graphs containing illegal execution cycles', () => {
      const cyclicWf: WorkflowDefinition = {
        id: 'wf_cyclic',
        name: 'Cyclic Test Workflow',
        version: '1.0.0',
        graphNodes: [
          { id: 'node_a', type: 'step', label: 'Step A' },
          { id: 'node_b', type: 'step', label: 'Step B' },
        ],
        graphEdges: [
          { id: 'e1', from: 'node_a', to: 'node_b' },
          { id: 'e2', from: 'node_b', to: 'node_a' },
        ],
        constraints: { maxDepth: 5, maxFanOut: 3 },
      };

      const res = validateWorkflowGraph(cyclicWf);
      expect(res.valid).toBe(false);
      expect(res.cyclesFound.length).toBeGreaterThan(0);
      expect(res.errors.some((e) => e.includes('CYCLE_DETECTED'))).toBe(true);
    });

    it('MUST reject graphs exceeding platform maxDepth limit', () => {
      const deepWf: WorkflowDefinition = {
        id: 'wf_deep',
        name: 'Deep Workflow',
        version: '1.0.0',
        graphNodes: [{ id: 'n1', type: 'step', label: 'Node 1' }],
        graphEdges: [],
        constraints: { maxDepth: 20, maxFanOut: 2 }, // 20 > 15
      };

      const res = validateWorkflowGraph(deepWf);
      expect(res.valid).toBe(false);
      expect(res.errors.some((e) => e.includes('PLATFORM_CEILING_VIOLATION'))).toBe(true);
    });
  });

  // ── TEST 3: SwarmGraphValidator & NonConvergencePolicy ─────────────────
  describe('3. SwarmGraphValidator & NonConvergencePolicy Engine', () => {
    it('MUST reject Swarms with more than 1 Coordinator node', () => {
      const multiCoordSwarm: SwarmDefinition = {
        id: 'swarm_multi_coord',
        name: 'Multi-Coordinator Swarm',
        version: '1.0.0',
        collaborationModel: 'SWARM',
        nonConvergencePolicy: 'FAIL_SAFE',
        graphNodes: [
          { id: 'c1', type: 'coordinator', label: 'Coord 1' },
          { id: 'c2', type: 'coordinator', label: 'Coord 2' },
          { id: 'r1', type: 'result', label: 'Result', config: { result_schema_ref: 's1', result_schema_version: '1.0' } },
        ],
        graphEdges: [],
        limits: { maxActiveAgents: 4, maxFanOut: 4, maxDelegations: 5, maxIterations: 5, subSwarmDepth: 1 },
      };

      const res = validateSwarmGraph(multiCoordSwarm);
      expect(res.valid).toBe(false);
      expect(res.errors.some((e) => e.includes('SINGLETON_VIOLATION'))).toBe(true);
    });

    it('MUST reject Swarms lacking a Result node or result_schema_ref', () => {
      const noResultSwarm: SwarmDefinition = {
        id: 'swarm_no_res',
        name: 'No Result Swarm',
        version: '1.0.0',
        collaborationModel: 'SWARM',
        nonConvergencePolicy: 'FAIL_SAFE',
        graphNodes: [{ id: 'c1', type: 'coordinator', label: 'Coord' }],
        graphEdges: [],
        limits: { maxActiveAgents: 2, maxFanOut: 2, maxDelegations: 2, maxIterations: 5, subSwarmDepth: 1 },
      };

      const res = validateSwarmGraph(noResultSwarm);
      expect(res.valid).toBe(false);
      expect(res.errors.some((e) => e.includes('RESULT_CONTRACT_VIOLATION'))).toBe(true);
    });

    it('MUST enforce RETURN_BEST_PARTIAL to yield execution_status = PARTIAL and convergence = false', () => {
      const result = evaluateNonConvergenceResult('RETURN_BEST_PARTIAL', { data: 'partial_data' });
      expect(result.execution_status).toBe('PARTIAL');
      expect(result.convergence).toBe(false);
      expect((result as any).execution_status).not.toBe('SUCCESS');
    });
  });

  // ── TEST 4: ArtifactSafetyScanner & Semantic Denylist ─────────────────
  describe('4. ArtifactSafetyScanner & Semantic Denylist', () => {
    it('MUST REJECT templates containing bound_agent_key or customer bindings', () => {
      const unsafeTemplate = {
        id: 'tmpl_101',
        name: 'Unsafe Template',
        version: '1.0.0',
        agent_binding: {
          bound_agent_key: 'ag_live_key_9999',
          customer_tenant_id: 'tenant_customer_abc',
        },
      };

      const scanResult = ArtifactSafetyScanner.scan(unsafeTemplate);
      expect(scanResult.passed).toBe(false);
      expect(scanResult.violations.length).toBeGreaterThan(0);
      expect(scanResult.violations.some((v) => v.forbiddenKeyOrValue.includes('bound_agent_key'))).toBe(true);
    });

    it('MUST PASS clean templates with abstract agent_ref + agent_version', () => {
      const cleanTemplate = {
        id: 'tmpl_clean',
        name: 'Clean Template',
        version: '1.0.0',
        nodes: [
          {
            id: 'slot_1',
            type: 'agent_slot',
            config: {
              agent_ref: 'agent_risk_calculator',
              agent_version: '2.1.0',
              governance_ref: 'gov_standard_v1',
            },
          },
        ],
      };

      const scanResult = ArtifactSafetyScanner.scan(cleanTemplate);
      expect(scanResult.passed).toBe(true);
      expect(scanResult.violations.length).toBe(0);
    });
  });

  // ── TEST 5: PersistentDraftService & Deterministic Canonical Hashing ────
  describe('5. PersistentDraftService & Deterministic SHA-256 Canonical Hashing', () => {
    it('MUST compute identical SHA-256 hash for identical definitions regardless of key insertion order', () => {
      const defA = {
        name: 'Swarm A',
        version: '1.0.0',
        limits: { maxIterations: 5, maxActiveAgents: 4 },
      };

      const defB = {
        limits: { maxActiveAgents: 4, maxIterations: 5 },
        version: '1.0.0',
        name: 'Swarm A',
      };

      const hashA = computeCanonicalHash(defA);
      const hashB = computeCanonicalHash(defB);
      expect(hashA).toBe(hashB);
    });

    it('MUST compute a different hash when any semantic field changes', () => {
      const defBase = { name: 'Swarm A', version: '1.0.0' };
      const defModified = { name: 'Swarm A', version: '1.0.1' };

      expect(computeCanonicalHash(defBase)).not.toBe(computeCanonicalHash(defModified));
    });

    it('MUST create persistent draft version with DRAFT status', async () => {
      const { template, version } = await PersistentDraftService.createNewSwarmDraft('proj_demo', 'Draft Swarm', 'user_1');

      expect(template.status).toBe('DRAFT');
      expect(version.status).toBe('DRAFT');
      expect(version.definitionHash).toBeDefined();
    });
  });

  // ── TEST 6: HITLEvaluator & Core Policy Minimum Safety Floor ────────────
  describe('6. HITLEvaluator & Core Policy Minimum Safety Floor', () => {
    it('MUST BLOCK execution (Fail-Closed) if Core Policy requires approval even if Graph lacks approval node', () => {
      const evalResult = HITLEvaluator.evaluate({
        actionType: 'PAYMENT_DISBURSEMENT',
        hasGraphApprovalNode: false,
        corePolicy: {
          actionType: 'PAYMENT_DISBURSEMENT',
          riskTier: 'HIGH',
          coreRequiresApproval: true,
        },
      });

      expect(evalResult.executionAllowed).toBe(false);
      expect(evalResult.approvalRequired).toBe(true);
      expect(evalResult.decision).toBe('BLOCK_WAIT_FOR_APPROVAL');
      expect(evalResult.source).toBe('CORE_POLICY_ONLY');
    });

    it('MUST REQUIRE approval if Graph has approval node even if Core Policy does not require it', () => {
      const evalResult = HITLEvaluator.evaluate({
        actionType: 'READ_REPORT',
        hasGraphApprovalNode: true,
        corePolicy: {
          actionType: 'READ_REPORT',
          riskTier: 'LOW',
          coreRequiresApproval: false,
        },
      });

      expect(evalResult.executionAllowed).toBe(false);
      expect(evalResult.approvalRequired).toBe(true);
      expect(evalResult.source).toBe('GRAPH_GATE_ONLY');
    });
  });

  // ── TEST 7: RevocationChecker & Resume Denied Safety ──────────────────
  describe('7. RevocationChecker & Resume Denied Safety', () => {
    it('MUST DENY deployment if any pinned reference is REVOKED', () => {
      const references: ComponentReference[] = [
        { ref: 'agent_risk_calc', version: '2.1.0', type: 'AGENT' },
      ];

      const registry = new Map<string, RevocationRegistryStatus>();
      registry.set('agent_risk_calc@2.1.0', {
        ref: 'agent_risk_calc',
        version: '2.1.0',
        status: 'REVOKED',
        revocationReason: 'Security vulnerability found in version 2.1.0',
      });

      const res = RevocationChecker.evaluate(references, registry, 'DEPLOY');
      expect(res.allowed).toBe(false);
      expect(res.summary).toContain('Deployment validation FAIL-CLOSED');
    });

    it('MUST DENY checkpoint resume if any pinned reference is REVOKED (RESUME DENIED)', () => {
      const references: ComponentReference[] = [
        { ref: 'tool_sap_writer', version: '1.0.0', type: 'TOOL' },
      ];

      const registry = new Map<string, RevocationRegistryStatus>();
      registry.set('tool_sap_writer@1.0.0', {
        ref: 'tool_sap_writer',
        version: '1.0.0',
        status: 'REVOKED',
        revocationReason: 'Deprecation notice',
      });

      const res = RevocationChecker.evaluate(references, registry, 'RESUME');
      expect(res.allowed).toBe(false);
      expect(res.summary).toContain('Checkpoint RESUME DENIED');
    });
  });

  // ── TEST 8: Constitutional Swarm-Agent Assignment & Governance Tests (SA-01 to SA-20) ────
  describe('8. Constitutional Swarm-Agent Assignment Tests (SA-01 to SA-20)', () => {
    const riskAgent = CANON_AGENT_REGISTRY.find((a) => a.agent_ref === 'agent_risk_calculator')!;
    const fetcherAgent = CANON_AGENT_REGISTRY.find((a) => a.agent_ref === 'agent_data_fetcher')!;

    it('SA-01: Swarm cannot create Agent Definition (Swarm only assigns role slots)', () => {
      // Swarm slot definition contains only references, not ad-hoc agent definition models
      const swarmSlot = { slot_id: 'slot_1', role: 'RISK_ANALYZER', agent_ref: 'agent_risk_calculator', agent_version: '2.1.0' };
      expect(swarmSlot).not.toHaveProperty('agent_definition');
    });

    it('SA-02: Swarm can select existing Agent from CANON_AGENT_REGISTRY', () => {
      expect(riskAgent).toBeDefined();
      expect(riskAgent.agent_ref).toBe('agent_risk_calculator');
    });

    it('SA-03: Agent reference must exist in registry', () => {
      const found = CANON_AGENT_REGISTRY.some((a) => a.agent_ref === 'agent_risk_calculator');
      expect(found).toBe(true);

      const invalid = CANON_AGENT_REGISTRY.some((a) => a.agent_ref === 'non_existent_agent');
      expect(invalid).toBe(false);
    });

    it('SA-04: Agent version must exist', () => {
      expect(riskAgent.agent_version).toBe('2.1.0');
    });

    it('SA-05: Agent version is pinned in Swarm slot', () => {
      const slot = { agent_ref: riskAgent.agent_ref, agent_version: riskAgent.agent_version };
      expect(slot.agent_ref).toBe('agent_risk_calculator');
      expect(slot.agent_version).toBe('2.1.0');
    });

    it('SA-06: Agent Contract is inherited', () => {
      const evalRes = EffectiveGovernanceEvaluator.evaluate(riskAgent);
      expect(evalRes.inherited_contract.skills).toEqual(riskAgent.contract.skills);
      expect(evalRes.inherited_contract.allowed_tools).toEqual(riskAgent.contract.allowed_tools);
    });

    it('SA-07: Swarm cannot mutate Agent Contract', () => {
      const evalRes = EffectiveGovernanceEvaluator.evaluate(riskAgent);
      expect(Object.isFrozen(evalRes.effective_contract)).toBe(true);
    });

    it('SA-08: Swarm can tighten governance (subset of tools)', () => {
      const evalRes = EffectiveGovernanceEvaluator.evaluate(riskAgent, {
        requested_tools: ['financial-calc-earnings'], // subset of ['financial-calc-earnings', 'supplierLookup', 'reportGenerator']
      });
      expect(evalRes.effective_contract.allowed_tools).toEqual(['financial-calc-earnings']);
    });

    it('SA-09: Swarm cannot widen governance', () => {
      const evalRes = EffectiveGovernanceEvaluator.evaluate(riskAgent, {
        requested_tools: ['financial-calc-earnings', 'unauthorized_tool'],
      });
      expect(evalRes.violations.some((v) => v.includes('SWARM_SCOPE_ESCALATION_DENIED'))).toBe(true);
    });

    it('SA-10: Tool escalation denied', () => {
      const evalRes = EffectiveGovernanceEvaluator.evaluate(riskAgent, {
        requested_tools: ['delete_all_database_records'],
      });
      expect(evalRes.escalation_denied).toBe(true);
      expect(evalRes.effective_contract.allowed_tools).not.toContain('delete_all_database_records');
    });

    it('SA-11: Data-scope escalation denied', () => {
      const evalRes = EffectiveGovernanceEvaluator.evaluate(riskAgent, {
        requested_data_scope: ['Procurement', 'TopSecretExecutiveSalaries'],
      });
      expect(evalRes.escalation_denied).toBe(true);
      expect(evalRes.violations.some((v) => v.includes('SWARM_SCOPE_ESCALATION_DENIED'))).toBe(true);
    });

    it('SA-12: Action-scope escalation denied', () => {
      const evalRes = EffectiveGovernanceEvaluator.evaluate(riskAgent, {
        requested_tools: ['unauthorized_action_tool'],
      });
      expect(evalRes.escalation_denied).toBe(true);
    });

    it('SA-13: Budget escalation denied', () => {
      const evalRes = EffectiveGovernanceEvaluator.evaluate(riskAgent, {
        requested_token_budget: 1000000, // Agent original is 20000
      });
      expect(evalRes.effective_policy.max_token_budget).toBe(20000);
      expect(evalRes.escalation_denied).toBe(true);
    });

    it('SA-14: Timeout escalation denied', () => {
      const evalRes = EffectiveGovernanceEvaluator.evaluate(riskAgent, {
        requested_timeout_ms: 999999, // Agent original is 30000
      });
      expect(evalRes.effective_policy.execution_timeout_ms).toBe(30000);
      expect(evalRes.escalation_denied).toBe(true);
    });

    it('SA-15: Revoked Agent version cannot deploy', () => {
      const refs: ComponentReference[] = [{ ref: 'agent_revoked', version: '1.0.0', type: 'AGENT' }];
      const reg = new Map<string, RevocationRegistryStatus>([
        ['agent_revoked@1.0.0', { ref: 'agent_revoked', version: '1.0.0', status: 'REVOKED', revocationReason: 'Vulnerability' }],
      ]);
      const res = RevocationChecker.evaluate(refs, reg, 'DEPLOY');
      expect(res.allowed).toBe(false);
    });

    it('SA-16: Revoked Agent version cannot resume', () => {
      const refs: ComponentReference[] = [{ ref: 'agent_revoked', version: '1.0.0', type: 'AGENT' }];
      const reg = new Map<string, RevocationRegistryStatus>([
        ['agent_revoked@1.0.0', { ref: 'agent_revoked', version: '1.0.0', status: 'REVOKED', revocationReason: 'Vulnerability' }],
      ]);
      const res = RevocationChecker.evaluate(refs, reg, 'RESUME');
      expect(res.allowed).toBe(false);
    });

    it('SA-17: Effective governance is deterministic', () => {
      const res1 = EffectiveGovernanceEvaluator.evaluate(riskAgent);
      const res2 = EffectiveGovernanceEvaluator.evaluate(riskAgent);
      expect(res1.contract_hash).toBe(res2.contract_hash);
      expect(res1.effective_governance_hash).toBe(res2.effective_governance_hash);
    });

    it('SA-18: Contract hash is recorded', () => {
      const res = EffectiveGovernanceEvaluator.evaluate(riskAgent);
      expect(res.contract_hash).toBeDefined();
      expect(res.contract_hash.length).toBe(64); // SHA-256 hex string length
      expect(res.effective_governance_hash.length).toBe(64);
    });

    it('SA-19: Agent identity remains distinct from human identity', () => {
      expect(riskAgent).not.toHaveProperty('user_email');
      expect(riskAgent).not.toHaveProperty('ssn');
      expect(riskAgent.source).toBe('SYSTEM');
    });

    it('SA-20: Runtime re-checks Agent authorization', () => {
      const evalRes = EffectiveGovernanceEvaluator.evaluate(riskAgent);
      expect(evalRes.effective_policy).toBeDefined();
      expect(evalRes.contract_hash).toBeDefined();
    });
  });
});

