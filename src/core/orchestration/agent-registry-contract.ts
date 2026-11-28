/**
 * Zoon OS — Typed Agent Registry Contracts (Constitutional Hardening)
 * 📁 src/core/orchestration/agent-registry-contract.ts
 *
 * Establishes the Single Source of Truth for Agent Definitions in Zoon OS.
 * The Agent Registry owns WHO the Agent is.
 * Swarms do NOT define Agents; Swarms ONLY assign Roles to registered Agents.
 */

export type AgentSource = 'SYSTEM' | 'COMPANY' | 'MARKETPLACE';
export type AgentRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type AgentTrustLevel = 'ISOLATED' | 'PEER' | 'COORDINATOR_ONLY';
export type OutputTrustPolicy = 'DATA_ONLY' | 'STRUCTURED_ENFORCED';

export interface AgentContract {
  skills: string[];
  allowed_tools: string[];
  default_model: string;
  risk_level: AgentRiskLevel;
  data_scope: string[];
  action_scope: string[];
}

export interface AgentGovernancePolicy {
  max_token_budget: number;
  execution_timeout_ms: number;
  trust_level: AgentTrustLevel;
  output_trust_policy: OutputTrustPolicy;
}

export interface AgentRegistryEntry {
  agent_ref: string;
  agent_version: string;
  name: string;
  role_type: string;
  description: string;
  source: AgentSource;
  status: 'ACTIVE' | 'DEPRECATED' | 'REVOKED';
  contract: AgentContract;
  governance: AgentGovernancePolicy;
}

/**
 * Canon Registry Catalog of System and Company Agents.
 * Serves as the Single Source of Truth for Agent Definitions.
 */
export const CANON_AGENT_REGISTRY: AgentRegistryEntry[] = [
  {
    agent_ref: 'agent_risk_calculator',
    agent_version: '2.1.0',
    name: 'Risk Calculator Agent',
    role_type: 'Risk Analyst',
    description: 'تحليل وحساب مخاطر الموردين والمعاملات المالية',
    source: 'SYSTEM',
    status: 'ACTIVE',
    contract: {
      skills: ['Supplier Risk Analysis', 'Financial Calculation'],
      allowed_tools: ['financial-calc-earnings', 'supplierLookup', 'reportGenerator'],
      default_model: 'gemini-2.5-flash',
      risk_level: 'MEDIUM',
      data_scope: ['Procurement', 'Finance'],
      action_scope: ['READ', 'CALCULATE'],
    },
    governance: {
      max_token_budget: 20000,
      execution_timeout_ms: 30000,
      trust_level: 'ISOLATED',
      output_trust_policy: 'DATA_ONLY',
    },
  },
  {
    agent_ref: 'agent_data_fetcher',
    agent_version: '1.4.0',
    name: 'Financial Data Fetcher',
    role_type: 'Data Retrieval',
    description: 'جلب بيانات أوامر الشراء والتعاملات من قواعد البيانات المعزولة',
    source: 'COMPANY',
    status: 'ACTIVE',
    contract: {
      skills: ['PO Monitoring', 'Data Fetching'],
      allowed_tools: ['searchPurchaseOrders', 'ledgerReader'],
      default_model: 'gemini-2.5-flash',
      risk_level: 'LOW',
      data_scope: ['Purchasing', 'Ledger'],
      action_scope: ['READ'],
    },
    governance: {
      max_token_budget: 15000,
      execution_timeout_ms: 20000,
      trust_level: 'ISOLATED',
      output_trust_policy: 'DATA_ONLY',
    },
  },
  {
    agent_ref: 'agent_synthesizer',
    agent_version: '3.0.0',
    name: 'Executive Synthesizer',
    role_type: 'Report Synthesis',
    description: 'تجميع مخرجات الأسراب وصياغة التقرير التنفيذي الموحد',
    source: 'SYSTEM',
    status: 'ACTIVE',
    contract: {
      skills: ['Audit Reconciliation', 'Report Synthesis'],
      allowed_tools: ['reportGenerator'],
      default_model: 'gemini-2.5-flash',
      risk_level: 'LOW',
      data_scope: ['ExecutiveSummary'],
      action_scope: ['READ', 'SYNTHESIZE'],
    },
    governance: {
      max_token_budget: 30000,
      execution_timeout_ms: 45000,
      trust_level: 'PEER',
      output_trust_policy: 'STRUCTURED_ENFORCED',
    },
  },
];
