/**
 * Zoon Enterprise AI OS v3.1.5 — Capability Contract & Specialization Engine
 * File Path: src/core/orchestration/capability-contract.ts
 *
 * ARCHITECTURAL MANDATE & CONSTITUTIONAL RULES:
 *   1. BUSINESS DOMAIN = Business Meaning, Scope, Policy & Required Capability (WHAT)
 *   2. DEVELOPER = Tools, Implementation & Definitions (HOW)
 *   3. REGISTRY = SSOT Authority for Certified & Published Capabilities
 *   4. CUSTOMER = Owns CustomerSystemConnection & Scope Authorization
 *   5. ZOON CORE = Sovereign Technical Runtime Authorizer (CAN & Enforcement)
 *   6. OPERATIONAL WORKSPACE = End-User Operational Context (User asks WHAT without knowing HOW)
 *
 * CONSTITUTIONAL BOUNDARIES:
 *   - DeveloperSystemConnection ≠ CustomerSystemConnection
 *   - Business Enablement ≠ Technical Authorization
 *   - Capability Resolution ≠ Knowledge Retrieval
 *   - INFORMATIONAL intent ➔ Knowledge Fallback allowed
 *   - EXECUTION/MUTATION intent ➔ Missing capability ➔ NO IMPROVISATION + CAPABILITY_GAP
 */

export type CapabilityLifecycleStatus = 'DRAFT' | 'CERTIFIED' | 'PUBLISHED' | 'REVOKED';
export type CapabilityRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type CapabilityEvidenceContract = 'REQUIRED' | 'MANDATORY' | 'OPTIONAL';
export type IntentType = 'INFORMATIONAL' | 'EXECUTION' | 'MUTATION';

export interface DataScopeContract {
  tenant_isolated: boolean;
  domain_scoped: boolean;
  allowed_tables?: string[];
  allowed_fields?: string[];
  read_only?: boolean;
}

export interface ResultContract {
  schema_version: string;
  expected_format: 'JSON' | 'MARKDOWN' | 'TABULAR' | 'AUDIT_RECORD';
  lineage_tracking: boolean;
}

export interface ApprovalRequirements {
  requires_hitl: boolean;
  approval_role?: string;
  gate_threshold_amount?: number;
}

/**
 * Formal CapabilityContract Schema
 * Official contract between Business Requirement & Certified Implementation
 */
export interface CapabilityContract {
  capability_id: string;                // e.g. "procurement.po.followup"
  version: string;                      // SemVer e.g. "1.4.0"
  business_purpose: string;
  compatible_specializations: string[]; // e.g. ["procurement.operations", "procurement.inventory"]
  required_objects: string[];           // e.g. ["purchase_orders", "suppliers"]
  required_operations: string[];        // e.g. ["READ", "CALCULATE_DELAY"]
  required_data_scope: DataScopeContract;
  risk_level: CapabilityRiskLevel;
  evidence_contract: CapabilityEvidenceContract;
  approval_requirements: ApprovalRequirements;
  implementation_ref: string;          // e.g. "agent_financial_reports_analyzer"
  implementation_version: string;      // e.g. "2.1.0"
  result_contract: ResultContract;
  lifecycle_status: CapabilityLifecycleStatus;
}

/**
 * Business Departmental Specialization Schema
 */
export interface Specialization {
  specialization_id: string;           // e.g. "spec-procurement-01"
  domain_id: string;                   // e.g. "domain-hospital-01"
  name: string;                        // e.g. "إدارة المشتريات والموردين"
  business_scope: string[];            // e.g. ["po_management", "supplier_evaluation"]
  knowledge_scope: string[];           // Knowledge Vault Collection IDs
  policy_refs: string[];               // Business Policy Gate IDs
  required_capability_refs: string[];  // List of Required Capability IDs
  workspace_id: string;                // Bound Operational Workspace ID
  status: 'DRAFT' | 'ACTIVE' | 'SUSPENDED';
  created_at: string;
  updated_at: string;
}

/**
 * Server-Derived Operational Workspace Context
 * NEVER TRUSTS Browser-sent tenant_id or specialization_id as authority
 */
export interface OperationalWorkspaceContext {
  workspace_id: string;
  tenant_id: string;                   // Derived from authenticated session
  domain_id: string;                   // Derived from business domain membership
  specialization_id: string;           // Active Specialization ID
  user_id: string;                     // Authenticated User ID
  enabled_capability_refs: string[];   // Business-enabled capabilities
  connection_scope: string[];          // Authorized CustomerConnection IDs
  status: 'ACTIVE' | 'MAINTENANCE';
}

export type CapabilityGapStatus =
  | 'OPEN'
  | 'REQUESTED'
  | 'UNDER_REVIEW'
  | 'ACCEPTED'
  | 'IN_DEVELOPMENT'
  | 'VALIDATING'
  | 'CERTIFIED'
  | 'FULFILLED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'STALE';

/**
 * Capability Gap Ledger Record Schema
 * Governed by Privacy Boundary: raw_business_intent is SHIELDED from Developer diagnostics
 */
export interface CapabilityGapRecord {
  gap_id: string;                      // Unique Gap ID
  tenant_id: string;
  domain_id: string;
  specialization_id: string;
  requested_capability_id: string;
  raw_business_intent_sanitized: string; // Sanitized business intent (PII-stripped for Developer view)
  intent_type: IntentType;
  requested_by: string;                // User ID or System
  requested_at: string;
  status: CapabilityGapStatus;
  approved_by?: string;
  approved_at?: string;
  implementation_ref?: string;
  implementation_version?: string;
  resolution_version?: string;
  evidence_ref?: string;
  created_at: string;
  updated_at: string;
}

/**
 * Unified DENY Evidence Contract Schema
 * Enforces standardized 6-property evidence output for all Sentinel & Policy Denials
 */
export interface DenyEvidence {
  decision: 'DENY';
  reason: string;
  authority: 'ZOON_CORE';
  execution_started: false;
  credential_issued: false;
  audit_evidence: true;
  correlation_id: string;
}

/**
 * Registry of Canonical Capability Contracts
 */
export const CANON_CAPABILITY_CONTRACTS: Record<string, CapabilityContract> = {
  'procurement.po.followup': {
    capability_id: 'procurement.po.followup',
    version: '1.4.0',
    business_purpose: 'متابعة واستعلام حالة أخيرًا وأوامر الشراء المتأخرة وقوائم الموردين',
    compatible_specializations: ['procurement.operations', 'spec-procurement-01'],
    required_objects: ['purchase_orders', 'suppliers'],
    required_operations: ['READ', 'CALCULATE_DELAY'],
    required_data_scope: {
      tenant_isolated: true,
      domain_scoped: true,
      allowed_tables: ['purchase_orders', 'suppliers'],
      allowed_fields: ['po_id', 'status', 'supplier_id', 'delivery_date', 'total_amount'],
      read_only: true,
    },
    risk_level: 'LOW',
    evidence_contract: 'MANDATORY',
    approval_requirements: {
      requires_hitl: false,
    },
    implementation_ref: 'financial_reports_analyzer',
    implementation_version: '2.1.0',
    result_contract: {
      schema_version: '1.0.0',
      expected_format: 'TABULAR',
      lineage_tracking: true,
    },
    lifecycle_status: 'PUBLISHED',
  },
  'procurement.supplier.delay': {
    capability_id: 'procurement.supplier.delay',
    version: '1.2.0',
    business_purpose: 'تحليل سلوك وتأخيرات الموردين وتخطي المهلة المحددة',
    compatible_specializations: ['procurement.operations', 'spec-procurement-01'],
    required_objects: ['suppliers', 'delivery_logs'],
    required_operations: ['READ', 'COMPUTE_METRICS'],
    required_data_scope: {
      tenant_isolated: true,
      domain_scoped: true,
      allowed_tables: ['suppliers', 'delivery_logs'],
      read_only: true,
    },
    risk_level: 'MEDIUM',
    evidence_contract: 'MANDATORY',
    approval_requirements: {
      requires_hitl: false,
    },
    implementation_ref: 'financial_reports_analyzer',
    implementation_version: '2.1.0',
    result_contract: {
      schema_version: '1.0.0',
      expected_format: 'JSON',
      lineage_tracking: true,
    },
    lifecycle_status: 'PUBLISHED',
  },
  'procurement.po.approve': {
    capability_id: 'procurement.po.approve',
    version: '2.0.0',
    business_purpose: 'اعتماد وموافقة أمر الشراء وتجاوز حدود الصلاحية الماليّة',
    compatible_specializations: ['procurement.operations', 'spec-procurement-01'],
    required_objects: ['purchase_orders', 'approval_gates'],
    required_operations: ['APPROVE', 'WRITE'],
    required_data_scope: {
      tenant_isolated: true,
      domain_scoped: true,
      allowed_tables: ['purchase_orders', 'approval_logs'],
      read_only: false,
    },
    risk_level: 'HIGH',
    evidence_contract: 'MANDATORY',
    approval_requirements: {
      requires_hitl: true,
      approval_role: 'FINANCE_MANAGER',
      gate_threshold_amount: 50000,
    },
    implementation_ref: 'financial_reports_analyzer',
    implementation_version: '2.1.0',
    result_contract: {
      schema_version: '1.0.0',
      expected_format: 'AUDIT_RECORD',
      lineage_tracking: true,
    },
    lifecycle_status: 'PUBLISHED',
  },
};
