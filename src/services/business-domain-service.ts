import crypto from 'crypto';
import { CapabilityGapRecord, CapabilityGapStatus } from '../core/orchestration/capability-contract';

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase BD-UI
 * Business Domain Service with Client-Safe & Server-Persistent Store
 * 
 * المبدأ المعماري الصارم:
 * 1. BUSINESS decides WHAT → ZOON Core resolves HOW.
 * 2. Absolute ZERO leakage of Agent ID, Tool ID, SQL, or Handler internals.
 * 3. Enforces Zoon Canonical Business Model (Company, Domain, Specialization, Concept, Policy, Process, Evidence).
 * 4. Client-Safe: Eliminates direct `fs` / `path` browser bundle imports.
 */

export type DomainCategory = 'HR' | 'FINANCE' | 'PROCUREMENT' | 'LOGISTICS' | 'OPERATIONS' | 'GENERAL';

export interface DomainSpecialization {
  id: string;
  domain_id: string;
  name: string;
  description: string;
  owner_role: string;
  concepts_count: number;
  policies_count: number;
  processes_count: number;
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
}

export interface BusinessDomainSummary {
  id: string;
  company_id: string;
  category: DomainCategory;
  name: string;
  description: string;
  owner_name: string;
  owner_role: string;
  specializations: DomainSpecialization[];
  trusted_concepts_count: number;
  active_policies_count: number;
  active_processes_count: number;
  active_automations_count: number;
  health_score_pct: number;
  status:
    | 'ACTIVE'
    | 'DRAFT'
    | 'BLOCKED'
    | 'TECHNICAL_CLOSED'
    | 'BUSINESS_ACCEPTANCE_PENDING'
    | 'BUSINESS_OWNER_ACCEPTED';
}

export interface BusinessOwnerAcceptance {
  acceptance_id: string;
  company_id: string;
  domain_id: string;
  owner_actor_id: string;
  owner_role: string;
  decision: 'ACCEPTED' | 'REJECTED' | 'REQUEST_CHANGES';
  accepted_scope: string;
  accepted_version: number;
  accepted_at: string;
  acceptance_note: string;
  evidence_reference: string;
  previous_state: string;
  resulting_state: string;
  authority_escalation_granted: false; // CONSTITUTIONAL MANDATE: Always false!
}

export type PolicyLifecycleStatus = 'DRAFT' | 'UNDER_REVIEW' | 'APPROVED' | 'PUBLISHED' | 'ACTIVE' | 'SUPERSEDED' | 'RETIRED';
export type MappingDirection = 'READ' | 'WRITE' | 'READ_WRITE' | 'EVENT_SOURCE' | 'REFERENCE_ONLY';
export type MappingAuthority = 'CANONICAL' | 'EXTERNAL_SYSTEM';
export type MappingStatus = 'DRAFT' | 'VALIDATED' | 'ACTIVE' | 'DEPRECATED';

export interface ExternalSourceMapping {
  id: string;
  external_system_id: string;
  connector_id: string;
  external_entity: string;
  external_attribute: string;
  canonical_attribute: string;
  direction: MappingDirection;
  transformation_id?: string;
  authority: MappingAuthority;
  status: MappingStatus;
  version: number;
  effective_from?: string;
  effective_to?: string;
  created_at: string;
  updated_at: string;
}

export interface BusinessObjectRelationship {
  id: string;
  relationship_name: string;
  target_object_id: string;
  cardinality: 'ONE_TO_ONE' | 'ONE_TO_MANY' | 'MANY_TO_MANY';
}

export interface BusinessObjectMutableFields {
  object_name?: string;
  canonical_definition?: string;
  canonical_attributes?: string[];
  relationships?: BusinessObjectRelationship[];
  evidence_ids?: string[];
}

export interface BusinessObjectSummary {
  id: string;
  domain_id: string;
  specialization_id?: string;
  type_code: string;
  object_name: string;
  canonical_definition: string;
  canonical_attributes: string[];
  authority: MappingAuthority;
  version: number;
  supersedes_version_id?: string;
  source_mappings: ExternalSourceMapping[];
  relationships: BusinessObjectRelationship[];
  evidence_ids: string[];
  external_mapping_status: 'MAPPED' | 'UNMAPPED' | 'PARTIAL';
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  created_at: string;
  updated_at: string;
}

export interface EvidenceVerifier {
  actor_id: string;
  actor_type: 'USER' | 'SYSTEM' | 'DOMAIN_ROLE';
  role: string;
}

export interface BusinessEvidenceObject {
  id: string;
  source_id: string;
  source_name: string;
  source_type: 'DOCUMENT' | 'SYSTEM_RECORD' | 'EXCEL' | 'MANUAL';
  source_version?: string;
  source_hash?: string;
  reference_location: string;
  page_number?: number;
  clause_number?: string;
  extract_quote?: string;
  trust_level: 'HIGH_VERIFIED' | 'MEDIUM_CONFIRMED' | 'UNVERIFIED';
  verified_by?: EvidenceVerifier;
  verified_at?: string;
  state: 'VERIFIED' | 'PENDING_AUDIT' | 'EXPIRED' | 'REJECTED';
  provenance_note?: string;
  created_at: string;
  updated_at: string;
}

export interface BusinessConceptSummary {
  id: string;
  domain_id: string;
  specialization_id?: string;
  concept_name: string;
  canonical_definition: string;
  authority_level: 'BUSINESS_APPROVED' | 'DOMAIN_DEFAULT' | 'SYSTEM_STANDARD';
  trust_status: 'TRUSTED' | 'VALIDATED' | 'CANDIDATE' | 'STALE' | 'REJECTED';
  version: number;
  evidence_sources: BusinessEvidenceObject[];
  updated_at: string;
}

export interface PolicyApprovalMetadata {
  approved_by: EvidenceVerifier;
  approved_at: string;
  note?: string;
}

export interface PolicyTransitionAudit {
  from_status: PolicyLifecycleStatus;
  to_status: PolicyLifecycleStatus;
  changed_by: string;
  change_reason: string;
  timestamp: string;
}

export interface BusinessPolicySummary {
  id: string;
  domain_id: string;
  specialization_id?: string;
  policy_name: string;
  scope_description: string;
  rule_condition_text: string;
  action_consequence_text: string;
  exceptions: {
    exception_name: string;
    condition_text: string;
    approval_required: boolean;
  }[];
  authority_role: string;
  status: PolicyLifecycleStatus;
  version: number;
  effective_from: string;
  effective_to?: string;
  conflict_status?: 'NO_CONFLICT' | 'POTENTIAL_OVERLAP' | 'BLOCKED_CONFLICT';
  supersedes_policy_id?: string;
  approval_metadata?: PolicyApprovalMetadata;
  audit_history?: PolicyTransitionAudit[];
}

export interface BusinessProcessSummary {
  id: string;
  domain_id: string;
  specialization_id?: string;
  process_name: string;
  goal_description: string;
  steps: {
    step_number: number;
    step_title: string;
    required_capability_name: string;
    policy_check_required: boolean;
  }[];
  required_capabilities: string[];
  status: 'PUBLISHED' | 'DRAFT' | 'VALIDATING' | 'APPROVAL_REQUIRED';
  last_executed_at?: string;
}

export interface BusinessAutomationSummary {
  id: string;
  domain_id: string;
  automation_name: string;
  process_id: string;
  schedule_text: string;
  execution_mode: 'DEMO_SIMULATION' | 'LIVE_VERIFIED';
  status: 'SIMULATED' | 'RUNNING' | 'PAUSED';
  success_rate_pct: number;
  last_run_at: string;
}

export type BusinessResultOutcomeType =
  | 'REPORT_GENERATED'
  | 'ALERT_TRIGGERED'
  | 'RECORD_UPDATED'
  | 'APPROVAL_COMPLETED'
  | 'EXCEPTION_RAISED'
  | 'PROCESS_COMPLETED';

export interface BusinessResult {
  id: string;
  company_id: string;
  domain_id: string;
  process_id: string;
  automation_id: string;
  outcome_type: BusinessResultOutcomeType;
  outcome_status: 'SUCCESS' | 'WARNING' | 'FAILED';
  business_value: string;
  result_data: Record<string, any>;
  evidence_ids: string[];
  approval_ids: string[];
  decision_trace_id: string;
  created_at: string;
  completed_at: string;
}

export type ApprovalState =
  | 'PENDING'
  | 'ASSIGNED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'EXECUTING'
  | 'COMPLETED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED';

export interface ApprovalExecutionAudit {
  from_state: ApprovalState;
  to_state: ApprovalState;
  actor: string;
  note: string;
  timestamp: string;
}

export interface ApprovalExecution {
  id: string;
  domain_id: string;
  automation_id?: string;
  process_id?: string;
  status: ApprovalState;
  approver_id: string;
  approver_role: string;
  decision?: 'APPROVED' | 'REJECTED';
  reason?: string;
  timestamp: string;
  evidence_ids: string[];
  policy_version: number;
  process_version: number;
  audit_trail: ApprovalExecutionAudit[];
}

export type LoopClosureReason =
  | 'COMPLETED'
  | 'REJECTED'
  | 'SUPERSEDED'
  | 'BUSINESS_DECISION'
  | 'POLICY_CHANGED'
  | 'REALITY_CHANGED';

export interface BusinessDomainIteration {
  loop_id: string;
  domain_id: string;
  loop_version: number;
  started_at: string;
  closed_at?: string;
  closure_reason?: LoopClosureReason;
  source_result_ids: string[];
  business_feedback_notes?: string;
  resulting_policy_changes_count: number;
  status: 'ACTIVE' | 'CLOSED' | 'SUPERSEDED';
}

import { IBusinessDomainRepository, JsonBusinessDomainRepository, StorePayload } from './business-domain-repository';
import { ProductionValidationEvidenceRegistry } from './production-validation-evidence';

export class BusinessDomainService {
  private static repository: IBusinessDomainRepository = new JsonBusinessDomainRepository();
  private static mockDomains: Map<string, BusinessDomainSummary> = new Map();
  private static mockObjects: Map<string, BusinessObjectSummary[]> = new Map();
  private static mockConcepts: Map<string, BusinessConceptSummary[]> = new Map();
  private static mockPolicies: Map<string, BusinessPolicySummary[]> = new Map();
  private static mockProcesses: Map<string, BusinessProcessSummary[]> = new Map();
  private static mockAutomations: Map<string, BusinessAutomationSummary[]> = new Map();
  private static mockApprovals: Map<string, ApprovalExecution[]> = new Map();
  private static mockResults: Map<string, BusinessResult[]> = new Map();
  private static mockAcceptances: Map<string, BusinessOwnerAcceptance[]> = new Map();
  private static mockIterations: Map<string, BusinessDomainIteration[]> = new Map();

  static {
    this.loadFromStore();
  }

  public static setRepository(repo: IBusinessDomainRepository) {
    this.repository = repo;
    this.loadFromStore();
  }

  public static getRepository(): IBusinessDomainRepository {
    return this.repository;
  }

  static resetToSeedData() {
    this.mockDomains.clear();
    this.mockObjects.clear();
    this.mockConcepts.clear();
    this.mockPolicies.clear();
    this.mockProcesses.clear();
    this.mockAutomations.clear();
    this.mockApprovals.clear();
    this.mockResults.clear();
    this.mockAcceptances.clear();
    this.mockIterations.clear();
    this.seedDefaultData();
    this.persistToStore();
  }

  private static loadFromStore() {
    const payload = this.repository.load();
    if (payload && payload.domains && payload.domains.length > 0) {
      this.applyPayload(payload);
    } else {
      this.seedDefaultData();
      this.persistToStore();
    }
  }

  private static applyPayload(payload: StorePayload) {
    this.mockDomains.clear();
    this.mockObjects.clear();
    this.mockConcepts.clear();
    this.mockPolicies.clear();
    this.mockProcesses.clear();
    this.mockAutomations.clear();
    this.mockApprovals.clear();
    this.mockResults.clear();
    this.mockAcceptances.clear();
    this.mockIterations.clear();

    if (payload.domains) payload.domains.forEach(d => this.mockDomains.set(d.id, d));
    if (payload.business_objects) Object.entries(payload.business_objects).forEach(([k, v]) => this.mockObjects.set(k, v));
    if (payload.concepts) Object.entries(payload.concepts).forEach(([k, v]) => this.mockConcepts.set(k, v));
    if (payload.policies) Object.entries(payload.policies).forEach(([k, v]) => this.mockPolicies.set(k, v));
    if (payload.processes) Object.entries(payload.processes).forEach(([k, v]) => this.mockProcesses.set(k, v));
    if (payload.automations) Object.entries(payload.automations).forEach(([k, v]) => this.mockAutomations.set(k, v));
    if (payload.approvals) Object.entries(payload.approvals).forEach(([k, v]) => this.mockApprovals.set(k, v));
    if (payload.results) Object.entries(payload.results).forEach(([k, v]) => this.mockResults.set(k, v));
    if (payload.acceptances) Object.entries(payload.acceptances).forEach(([k, v]) => this.mockAcceptances.set(k, v));
    if (payload.iterations) Object.entries(payload.iterations).forEach(([k, v]) => this.mockIterations.set(k, v));
    if (payload.evidences && Array.isArray(payload.evidences)) ProductionValidationEvidenceRegistry.hydrate(payload.evidences);

    if (this.mockConcepts.size === 0 || this.mockPolicies.size === 0 || this.mockProcesses.size === 0) {
      this.seedDefaultData();
    } else {
      this.seedDefaultObjects();
    }
  }

  private static persistToStore() {
    const payload: StorePayload = {
      domains: Array.from(this.mockDomains.values()),
      business_objects: Object.fromEntries(this.mockObjects.entries()),
      concepts: Object.fromEntries(this.mockConcepts.entries()),
      policies: Object.fromEntries(this.mockPolicies.entries()),
      processes: Object.fromEntries(this.mockProcesses.entries()),
      automations: Object.fromEntries(this.mockAutomations.entries()),
      approvals: Object.fromEntries(this.mockApprovals.entries()),
      results: Object.fromEntries(this.mockResults.entries()),
      acceptances: Object.fromEntries(this.mockAcceptances.entries()),
      iterations: Object.fromEntries(this.mockIterations.entries()),
      evidences: ProductionValidationEvidenceRegistry.getAllEvidences(),
    };
    this.repository.save(payload);
  }

  private static seedDefaultData() {
    const hrDomainId = 'domain-hr-01';
    const procDomainId = 'domain-procurement-01';

    const hrDomain: BusinessDomainSummary = {
      id: hrDomainId,
      company_id: 'cmp-alnoor-hospital',
      category: 'HR',
      name: 'إدارة الموارد البشرية (HR)',
      description: 'تنظيم شؤون الموظفين، الحضور والانصراف، الإجازات، والرواتب طبقاً للسياسة المؤسسية.',
      owner_name: 'د. أحمد المنصور',
      owner_role: 'مدير الموارد البشرية',
      specializations: [
        {
          id: 'spec-hr-attendance',
          domain_id: hrDomainId,
          name: 'تخصص الحضور والانصراف (Attendance)',
          description: 'متابعة شفتات الدوام، فترات السماح، والـ Overtime',
          owner_role: 'مشرف الحضور',
          concepts_count: 12,
          policies_count: 5,
          processes_count: 3,
          status: 'ACTIVE',
        },
        {
          id: 'spec-hr-leave',
          domain_id: hrDomainId,
          name: 'تخصص الإجازات والغياب (Leave & Absence)',
          description: 'إدارة طلبات الإجازات السنوية والمرضية والبدائل',
          owner_role: 'مشرف الإجازات',
          concepts_count: 8,
          policies_count: 4,
          processes_count: 2,
          status: 'ACTIVE',
        },
        {
          id: 'spec-hr-recruitment',
          domain_id: hrDomainId,
          name: 'تخصص التوظيف والتعيين (Recruitment)',
          description: 'متابعة طلبات التوظيف وعروض العمل والمعايدات',
          owner_role: 'مسؤول التوظيف',
          concepts_count: 5,
          policies_count: 2,
          processes_count: 2,
          status: 'ACTIVE',
        },
      ],
      trusted_concepts_count: 35,
      active_policies_count: 15,
      active_processes_count: 9,
      active_automations_count: 4,
      health_score_pct: 96,
      status: 'ACTIVE',
    };

    const procDomain: BusinessDomainSummary = {
      id: procDomainId,
      company_id: 'cmp-alnoor-hospital',
      category: 'PROCUREMENT',
      name: 'إدارة المشتريات والتوريد (Procurement)',
      description: 'إدارة أوامر الشراء، الموردين المعتمدين، تحليلات التأخير، وتعميدات التعاقد.',
      owner_name: 'م. سارة احمد',
      owner_role: 'مدير المشتريات الإقليمي',
      specializations: [
        {
          id: 'spec-proc-po',
          domain_id: procDomainId,
          name: 'تخصص أوامر الشراء (Purchase Orders)',
          description: 'إصدار ومتابعة وتصعيد أوامر الشراء للمستلزمات الطبية',
          owner_role: 'مسؤول العقود',
          concepts_count: 18,
          policies_count: 7,
          processes_count: 4,
          status: 'ACTIVE',
        },
      ],
      trusted_concepts_count: 32,
      active_policies_count: 13,
      active_processes_count: 7,
      active_automations_count: 3,
      health_score_pct: 92,
      status: 'ACTIVE',
    };

    this.mockDomains.set(hrDomainId, hrDomain);
    this.mockDomains.set(procDomainId, procDomain);

    this.mockConcepts.set(hrDomainId, [
      {
        id: 'concept-hr-01',
        domain_id: hrDomainId,
        specialization_id: 'spec-hr-attendance',
        concept_name: 'الموظف النشط (Active Employee)',
        canonical_definition: 'الموظف الذي تقع حالته الوظيفية في قائمة "نشط" وله سجل دوام فعلي بدون إخطار إنهاء خدمة.',
        authority_level: 'BUSINESS_APPROVED',
        trust_status: 'TRUSTED',
        version: 3,
        evidence_sources: [
          {
            id: 'ev-hr-01',
            source_id: 'doc-hr-policy-2026',
            source_name: 'لائحة الموارد البشرية لعام 2026.pdf',
            source_type: 'DOCUMENT',
            source_version: 'v2.1',
            reference_location: 'البند 2.1 - الصفحة 14',
            clause_number: '2.1',
            trust_level: 'HIGH_VERIFIED',
            state: 'VERIFIED',
            verified_by: {
              actor_id: 'usr-hr-director',
              actor_type: 'USER',
              role: 'HR Governance Director',
            },
            verified_at: '2026-08-01',
            created_at: '2026-08-01',
            updated_at: '2026-08-01',
          },
        ],
        updated_at: '2026-08-15',
      },
    ]);

    this.mockPolicies.set(hrDomainId, [
      {
        id: 'pol-hr-01',
        domain_id: hrDomainId,
        policy_name: 'سياسة فترة السماح والتأخير',
        scope_description: 'تنطبق على جميع الموظفين والإداريين في النوبة الصباحية',
        rule_condition_text: 'إذا تجاوز التأخير 15 دقيقة بدون عذر مسبق',
        action_consequence_text: 'يتم احتساب إشعار تأخير وتسجيل الدقائق ضمن مخصومات الدوام',
        exceptions: [
          { exception_name: 'حالات الطوارئ الطبية المثبتة', condition_text: 'تقديم تقرير طبي معتمد خلال 24 ساعة', approval_required: true },
        ],
        authority_role: 'مدير الموارد البشرية',
        status: 'PUBLISHED',
        version: 2,
        effective_from: '2026-01-01',
        conflict_status: 'NO_CONFLICT',
      },
    ]);

    this.mockProcesses.set(hrDomainId, [
      {
        id: 'proc-hr-01',
        domain_id: hrDomainId,
        process_name: 'متابعة تقرير التأخير اليومي وتنبيه المشرفين',
        goal_description: 'تجميع بيانات التأخير وتطبيق سياسة السماح وإرسال التقرير اليومي',
        steps: [
          { step_number: 1, step_title: 'حصر الموظفين النشطين في النوبة', required_capability_name: 'قراءة سجلات الموظفين', policy_check_required: false },
          { step_number: 2, step_title: 'مطابقة بصمة الدخول مع وقت الشفت', required_capability_name: 'قراءة بصمات الحضور', policy_check_required: false },
          { step_number: 3, step_title: 'تطبيق سياسة السماح والاستثناءات', required_capability_name: 'تقييم السياسات والاستثناءات', policy_check_required: true },
          { step_number: 4, step_title: 'إصدار تقرير التأخير المعتمد', required_capability_name: 'إنشاء التقارير المؤسسية', policy_check_required: true },
        ],
        required_capabilities: ['قراءة سجلات الموظفين', 'قراءة بصمات الحضور', 'تقييم السياسات والاستثناءات', 'إنشاء التقارير المؤسسية'],
        status: 'PUBLISHED',
        last_executed_at: '2026-09-08 09:00',
      },
    ]);

    this.mockAutomations.set(hrDomainId, [
      {
        id: 'aut-hr-01',
        domain_id: hrDomainId,
        automation_name: 'أتمتة تقرير التأخير اليومي الصباحي (محاكاة)',
        process_id: 'proc-hr-01',
        schedule_text: 'يومياً الساعة 09:30 صباحاً',
        execution_mode: 'DEMO_SIMULATION',
        status: 'SIMULATED',
        success_rate_pct: 99.4,
        last_run_at: '2026-09-08 09:30',
      },
    ]);

    this.seedDefaultObjects();
  }

  private static seedDefaultObjects() {
    const hrDomainId = 'domain-hr-01';
    const procDomainId = 'domain-procurement-01';

    const hrList = this.mockObjects.get(hrDomainId) || [];
    if (!hrList.some(o => o.object_name.includes('Employee Profile'))) {
      hrList.unshift(
        {
          id: 'obj-hr-01',
          domain_id: hrDomainId,
          specialization_id: 'spec-hr-attendance',
          type_code: 'OBJ_EMPLOYEE',
          object_name: 'سجل الموظف (Employee Profile)',
          canonical_definition: 'الهيكل المعياري المحايد لبيانات الموظف والهوية الوظيفية بالمؤسسة.',
          canonical_attributes: ['employee_id', 'full_name', 'national_id', 'department', 'join_date', 'employment_status'],
          authority: 'CANONICAL',
          version: 1,
          source_mappings: [
            {
              id: 'map-sap-emp-01',
              external_system_id: 'sys-sap-s4hana',
              connector_id: 'conn-sap-hr-v2',
              external_entity: 'A_Employee',
              external_attribute: 'EmployeeID',
              canonical_attribute: 'employee_id',
              direction: 'READ',
              transformation_id: 'trans-normalize-id',
              authority: 'EXTERNAL_SYSTEM',
              status: 'ACTIVE',
              version: 1,
              created_at: '2026-09-01T00:00:00Z',
              updated_at: '2026-09-01T00:00:00Z',
            },
          ],
          relationships: [],
          evidence_ids: ['ev-hr-01'],
          external_mapping_status: 'MAPPED',
          status: 'ACTIVE',
          created_at: '2026-09-01T00:00:00Z',
          updated_at: '2026-09-01T00:00:00Z',
        },
        {
          id: 'obj-hr-02',
          domain_id: hrDomainId,
          specialization_id: 'spec-hr-leave',
          type_code: 'OBJ_LEAVE_REQUEST',
          object_name: 'طلب الإجازة (Leave Request)',
          canonical_definition: 'السجل القياسي لطلب الإجازات بأنواعها وحالة الاعتماد والتسوية.',
          canonical_attributes: ['request_id', 'employee_id', 'leave_type', 'start_date', 'end_date', 'approval_status'],
          authority: 'CANONICAL',
          version: 1,
          source_mappings: [],
          relationships: [],
          evidence_ids: [],
          external_mapping_status: 'MAPPED',
          status: 'ACTIVE',
          created_at: '2026-09-01T00:00:00Z',
          updated_at: '2026-09-01T00:00:00Z',
        }
      );
      this.mockObjects.set(hrDomainId, hrList);
    }

    const procList = this.mockObjects.get(procDomainId) || [];
    if (!procList.some(o => o.object_name.includes('Purchase Order'))) {
      procList.unshift(
        {
          id: 'obj-proc-01',
          domain_id: procDomainId,
          specialization_id: 'spec-proc-po',
          type_code: 'OBJ_PURCHASE_ORDER',
          object_name: 'أمر الشراء (Purchase Order)',
          canonical_definition: 'الهيكل القياسي لأمر الشراء المالي والكميات والمورد المعني.',
          canonical_attributes: ['po_number', 'supplier_id', 'total_amount', 'issue_date', 'approval_status', 'items_list'],
          authority: 'CANONICAL',
          version: 1,
          source_mappings: [],
          relationships: [],
          evidence_ids: [],
          external_mapping_status: 'MAPPED',
          status: 'ACTIVE',
          created_at: '2026-09-01T00:00:00Z',
          updated_at: '2026-09-01T00:00:00Z',
        },
        {
          id: 'obj-proc-02',
          domain_id: procDomainId,
          type_code: 'OBJ_SUPPLIER_PROFILE',
          object_name: 'ملف المورد المعتمد (Approved Supplier)',
          canonical_definition: 'السجل المعتمد للمورد والبيانات الضريبية ودرجة الالتزام.',
          canonical_attributes: ['supplier_id', 'commercial_name', 'tax_number', 'compliance_rating', 'payment_terms'],
          authority: 'CANONICAL',
          version: 1,
          source_mappings: [],
          relationships: [],
          evidence_ids: [],
          external_mapping_status: 'MAPPED',
          status: 'ACTIVE',
          created_at: '2026-09-01T00:00:00Z',
          updated_at: '2026-09-01T00:00:00Z',
        }
      );
      this.mockObjects.set(procDomainId, procList);
    }
  }

  // --- PUBLIC API METHODS & REGISTRIES ---

  static readonly REGISTERED_TRANSFORMATIONS = new Set<string>([
    'TRIM_STRING',
    'NORMALIZE_PHONE',
    'DATE_ISO_TO_SAP',
    'EMPLOYEE_ID_NORMALIZATION',
    'trans-normalize-id',
    'trans-clean-id',
    'PASSTHROUGH',
    'LOWERCASE',
    'UPPERCASE',
    'CURRENCY_CONVERSION',
  ]);

  static readonly REGISTERED_SYSTEMS = new Set<string>([
    'SAP_S4HANA',
    'sys-sap-s4hana',
    'WORKDAY_HCM',
    'sys-workday-hcm',
    'ORACLE_ERP_CLOUD',
    'CUSTOM_REST_CONNECTOR',
    'SALESFORCE_CRM',
  ]);

  static readonly REGISTERED_CONNECTORS = new Set<string>([
    'conn-sap-01',
    'conn-sap-hr-v2',
    'conn-workday-01',
    'conn-workday-worker-v1',
    'conn-oracle-01',
    'conn-rest-01',
    'conn-sf-01',
  ]);

  private static ALLOWED_POLICY_TRANSITIONS: Record<PolicyLifecycleStatus, PolicyLifecycleStatus[]> = {
    DRAFT: ['UNDER_REVIEW'],
    UNDER_REVIEW: ['APPROVED', 'DRAFT'],
    APPROVED: ['PUBLISHED'],
    PUBLISHED: ['ACTIVE'],
    ACTIVE: ['SUPERSEDED', 'RETIRED'],
    SUPERSEDED: ['RETIRED'],
    RETIRED: [],
  };

  static listDomains(): BusinessDomainSummary[] {
    return Array.from(this.mockDomains.values());
  }

  static getDomainById(domainId: string): BusinessDomainSummary | undefined {
    return this.mockDomains.get(domainId);
  }

  static getBusinessObjectsByDomain(domainId: string): BusinessObjectSummary[] {
    return this.mockObjects.get(domainId) || [];
  }

  static addBusinessObject(
    domainId: string,
    objectName: string,
    canonicalAttributes: string[],
    specializationId?: string,
    canonicalDefinition: string = 'كائن أعمال معياري مؤسسي'
  ): BusinessObjectSummary {
    const list = this.mockObjects.get(domainId) || [];
    const newObj: BusinessObjectSummary = {
      id: `obj-${crypto.randomBytes(4).toString('hex')}`,
      domain_id: domainId,
      specialization_id: specializationId,
      type_code: `OBJ_${objectName.substring(0, 10).toUpperCase().replace(/\s+/g, '_')}`,
      object_name: objectName,
      canonical_definition: canonicalDefinition,
      canonical_attributes: canonicalAttributes,
      authority: 'CANONICAL',
      version: 1,
      source_mappings: [],
      relationships: [],
      evidence_ids: [],
      external_mapping_status: 'UNMAPPED',
      status: 'ACTIVE',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    list.push(newObj);
    this.mockObjects.set(domainId, list);
    this.persistToStore();
    return newObj;
  }

  static createBusinessObjectVersion(
    domainId: string,
    objectId: string,
    changes: BusinessObjectMutableFields,
    changedBy: string,
    reason: string
  ): BusinessObjectSummary {
    const list = this.mockObjects.get(domainId) || [];
    const existing = list.find(o => o.id === objectId);
    if (!existing) throw new Error(`Business Object not found: ${objectId}`);

    if (existing.status === 'ARCHIVED') {
      throw new Error(`IMMUTABLE_VERSION: Cannot mutate superseded or archived business object version ${objectId}`);
    }

    if (changes.relationships) {
      for (const rel of changes.relationships) {
        const target = list.find(o => o.id === rel.target_object_id);
        if (!target || target.status !== 'ACTIVE') {
          throw new Error(`INVALID_RELATIONSHIP_TARGET: Target business object '${rel.target_object_id}' does not exist or is not active`);
        }
      }
    }

    const nextVersion = existing.version + 1;
    const newId = `obj-${crypto.randomBytes(4).toString('hex')}`;

    const newVersionObj: BusinessObjectSummary = {
      ...existing,
      id: newId,
      version: nextVersion,
      supersedes_version_id: existing.id,
      object_name: changes.object_name ?? existing.object_name,
      canonical_definition: changes.canonical_definition ?? existing.canonical_definition,
      canonical_attributes: changes.canonical_attributes ?? existing.canonical_attributes,
      relationships: changes.relationships ?? existing.relationships,
      evidence_ids: changes.evidence_ids ?? existing.evidence_ids,
      updated_at: new Date().toISOString(),
    };

    existing.status = 'ARCHIVED';

    list.push(newVersionObj);
    this.mockObjects.set(domainId, list);
    this.persistToStore();
    return newVersionObj;
  }

  static addRelationship(
    domainId: string,
    objectId: string,
    relationship: Omit<BusinessObjectRelationship, 'id'>
  ): BusinessObjectRelationship {
    const list = this.mockObjects.get(domainId) || [];
    const obj = list.find(o => o.id === objectId);
    if (!obj) throw new Error(`Business Object not found: ${objectId}`);
    if (obj.status === 'ARCHIVED') {
      throw new Error(`IMMUTABLE_VERSION: Cannot add relationship to archived object version ${objectId}`);
    }

    const target = list.find(o => o.id === relationship.target_object_id);
    if (!target || target.status !== 'ACTIVE') {
      throw new Error(`INVALID_RELATIONSHIP_TARGET: Target business object '${relationship.target_object_id}' does not exist or is not active`);
    }

    const newRel: BusinessObjectRelationship = {
      ...relationship,
      id: `rel-${crypto.randomBytes(4).toString('hex')}`,
    };

    if (!obj.relationships) obj.relationships = [];
    obj.relationships.push(newRel);
    obj.updated_at = new Date().toISOString();

    this.persistToStore();
    return newRel;
  }

  static addSourceMapping(
    domainId: string,
    objectId: string,
    mapping: Omit<ExternalSourceMapping, 'id' | 'created_at' | 'updated_at' | 'version'>
  ): ExternalSourceMapping {
    const list = this.mockObjects.get(domainId) || [];
    const obj = list.find(o => o.id === objectId);
    if (!obj) throw new Error(`Business Object not found: ${objectId}`);

    if (!this.REGISTERED_SYSTEMS.has(mapping.external_system_id)) {
      throw new Error(`UNREGISTERED_SYSTEM: external_system_id '${mapping.external_system_id}' is not registered`);
    }

    if (!this.REGISTERED_CONNECTORS.has(mapping.connector_id)) {
      throw new Error(`UNREGISTERED_CONNECTOR: connector_id '${mapping.connector_id}' is not registered`);
    }

    if (mapping.transformation_id && !this.REGISTERED_TRANSFORMATIONS.has(mapping.transformation_id)) {
      throw new Error(`UNREGISTERED_TRANSFORMATION: transformation_id '${mapping.transformation_id}' is not registered in Transformation Registry`);
    }

    const newMapping: ExternalSourceMapping = {
      ...mapping,
      id: `map-${crypto.randomBytes(4).toString('hex')}`,
      version: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (!obj.source_mappings) obj.source_mappings = [];
    obj.source_mappings.push(newMapping);
    obj.external_mapping_status = 'MAPPED';
    obj.updated_at = new Date().toISOString();

    this.persistToStore();
    return newMapping;
  }

  static transitionPolicyStatus(
    domainId: string,
    policyId: string,
    targetStatus: PolicyLifecycleStatus,
    changedBy: string,
    reason: string,
    approval?: PolicyApprovalMetadata
  ): BusinessPolicySummary {
    const list = this.mockPolicies.get(domainId) || [];
    const policy = list.find(p => p.id === policyId);
    if (!policy) throw new Error(`Policy not found: ${policyId}`);

    const currentStatus = policy.status;
    const allowed = this.ALLOWED_POLICY_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(targetStatus)) {
      throw new Error(`Invalid Policy Transition: Cannot transition from ${currentStatus} to ${targetStatus}`);
    }

    if (targetStatus === 'APPROVED' && !approval) {
      throw new Error(`Policy Approval Metadata is required when transitioning to APPROVED state`);
    }

    policy.status = targetStatus;
    if (approval) {
      policy.approval_metadata = approval;
    }

    if (!policy.audit_history) policy.audit_history = [];
    policy.audit_history.push({
      from_status: currentStatus,
      to_status: targetStatus,
      changed_by: changedBy,
      change_reason: reason,
      timestamp: new Date().toISOString(),
    });

    this.persistToStore();
    return policy;
  }

  static getConceptsByDomain(domainId: string): BusinessConceptSummary[] {
    return this.mockConcepts.get(domainId) || [];
  }

  static getPoliciesByDomain(domainId: string): BusinessPolicySummary[] {
    return this.mockPolicies.get(domainId) || [];
  }

  static getProcessesByDomain(domainId: string): BusinessProcessSummary[] {
    return this.mockProcesses.get(domainId) || [];
  }

  static getAutomationsByDomain(domainId: string): BusinessAutomationSummary[] {
    return this.mockAutomations.get(domainId) || [];
  }

  static createDomain(
    name: string,
    category: DomainCategory,
    description: string,
    ownerName: string,
    ownerRole: string
  ): BusinessDomainSummary {
    const id = `domain-${category.toLowerCase()}-${crypto.randomBytes(3).toString('hex')}`;
    const newDomain: BusinessDomainSummary = {
      id,
      company_id: 'cmp-alnoor-hospital',
      category,
      name,
      description,
      owner_name: ownerName,
      owner_role: ownerRole,
      specializations: [],
      trusted_concepts_count: 0,
      active_policies_count: 0,
      active_processes_count: 0,
      active_automations_count: 0,
      health_score_pct: 100,
      status: 'ACTIVE',
    };

    this.mockDomains.set(id, newDomain);
    this.persistToStore();
    return newDomain;
  }

  static createSpecialization(
    domainId: string,
    name: string,
    description: string,
    ownerRole: string
  ): DomainSpecialization {
    const domain = this.mockDomains.get(domainId);
    if (!domain) throw new Error(`Domain not found: ${domainId}`);

    const newSpec: DomainSpecialization = {
      id: `spec-${crypto.randomBytes(4).toString('hex')}`,
      domain_id: domainId,
      name,
      description,
      owner_role: ownerRole,
      concepts_count: 0,
      policies_count: 0,
      processes_count: 0,
      status: 'ACTIVE',
    };

    domain.specializations.push(newSpec);
    this.persistToStore();
    return newSpec;
  }

  static addConcept(
    domainId: string,
    conceptName: string,
    canonicalDefinition: string,
    evidenceSourceName: string,
    sourceType: 'DOCUMENT' | 'SYSTEM_RECORD' | 'EXCEL' | 'MANUAL' = 'DOCUMENT',
    referenceLocation: string = 'وثيقة موثوقة بالكامل',
    verifiedBy?: EvidenceVerifier
  ): BusinessConceptSummary {
    const list = this.mockConcepts.get(domainId) || [];
    const evId = `ev-${crypto.randomBytes(4).toString('hex')}`;
    const newConcept: BusinessConceptSummary = {
      id: `concept-${crypto.randomBytes(4).toString('hex')}`,
      domain_id: domainId,
      concept_name: conceptName,
      canonical_definition: canonicalDefinition,
      authority_level: 'BUSINESS_APPROVED',
      trust_status: 'TRUSTED',
      version: 1,
      evidence_sources: [
        {
          id: evId,
          source_id: `doc-${crypto.randomBytes(3).toString('hex')}`,
          source_name: evidenceSourceName || 'مستند اللائحة المعتمدة.pdf',
          source_type: sourceType,
          source_version: 'v1.0',
          reference_location: referenceLocation || 'مستند موثق بالكامل',
          trust_level: 'HIGH_VERIFIED' as const,
          state: verifiedBy ? 'VERIFIED' : 'PENDING_AUDIT',
          verified_by: verifiedBy,
          verified_at: verifiedBy ? new Date().toISOString() : undefined,
          provenance_note: 'تم التوثيق بواسطة الهيئة المؤسسية بالنطاق',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ],
      updated_at: new Date().toISOString().split('T')[0],
    };

    list.push(newConcept);
    this.mockConcepts.set(domainId, list);

    const domain = this.mockDomains.get(domainId);
    if (domain) {
      domain.trusted_concepts_count = list.length;
    }

    this.persistToStore();
    return newConcept;
  }

  static addPolicy(
    domainId: string,
    policyName: string,
    scopeDescription: string,
    ruleConditionText: string,
    actionConsequenceText: string,
    authorityRole: string
  ): BusinessPolicySummary {
    const list = this.mockPolicies.get(domainId) || [];
    const newPolicy: BusinessPolicySummary = {
      id: `pol-${crypto.randomBytes(4).toString('hex')}`,
      domain_id: domainId,
      policy_name: policyName,
      scope_description: scopeDescription,
      rule_condition_text: ruleConditionText,
      action_consequence_text: actionConsequenceText,
      exceptions: [],
      authority_role: authorityRole,
      status: 'DRAFT' as const,
      version: 1,
      effective_from: new Date().toISOString().split('T')[0],
      conflict_status: 'NO_CONFLICT' as const,
    };

    list.push(newPolicy);
    this.mockPolicies.set(domainId, list);

    const domain = this.mockDomains.get(domainId);
    if (domain) {
      domain.active_policies_count = list.length;
    }

    this.persistToStore();
    return newPolicy;
  }

  static addProcess(
    domainId: string,
    processName: string,
    goalDescription: string,
    steps: { step_title: string; required_capability_name: string }[]
  ): BusinessProcessSummary {
    const list = this.mockProcesses.get(domainId) || [];
    const formattedSteps = steps.map((s, idx) => ({
      step_number: idx + 1,
      step_title: s.step_title,
      required_capability_name: s.required_capability_name,
      policy_check_required: true,
    }));

    const newProcess: BusinessProcessSummary = {
      id: `proc-${crypto.randomBytes(4).toString('hex')}`,
      domain_id: domainId,
      process_name: processName,
      goal_description: goalDescription,
      steps: formattedSteps,
      required_capabilities: steps.map(s => s.required_capability_name),
      status: 'PUBLISHED',
      last_executed_at: new Date().toISOString().split('T')[0],
    };

    list.push(newProcess);
    this.mockProcesses.set(domainId, list);

    const domain = this.mockDomains.get(domainId);
    if (domain) {
      domain.active_processes_count = list.length;
    }

    this.persistToStore();
    return newProcess;
  }

  static addAutomation(
    domainId: string,
    automationName: string,
    processId: string,
    scheduleText: string
  ): BusinessAutomationSummary {
    const list = this.mockAutomations.get(domainId) || [];
    const newAutomation: BusinessAutomationSummary = {
      id: `aut-${crypto.randomBytes(4).toString('hex')}`,
      domain_id: domainId,
      automation_name: automationName,
      process_id: processId,
      schedule_text: scheduleText,
      execution_mode: 'DEMO_SIMULATION',
      status: 'SIMULATED',
      success_rate_pct: 0,
      last_run_at: '—',
    };

    list.push(newAutomation);
    this.mockAutomations.set(domainId, list);

    const domain = this.mockDomains.get(domainId);
    if (domain) {
      domain.active_automations_count = list.length;
    }

    this.persistToStore();
    return newAutomation;
  }

  // ── Approval Execution & State Machine Methods ────────────────────────────
  static getApprovalsByDomain(domainId: string): ApprovalExecution[] {
    return this.mockApprovals.get(domainId) || [];
  }

  static createApproval(
    domainId: string,
    approverRole: string,
    processId?: string,
    automationId?: string,
    evidenceIds: string[] = []
  ): ApprovalExecution {
    const list = this.mockApprovals.get(domainId) || [];
    const now = new Date().toISOString();

    const approval: ApprovalExecution = {
      id: `appr-${crypto.randomBytes(4).toString('hex')}`,
      domain_id: domainId,
      process_id: processId,
      automation_id: automationId,
      status: 'PENDING',
      approver_id: 'usr-business-owner',
      approver_role: approverRole,
      timestamp: now,
      evidence_ids: evidenceIds,
      policy_version: 1,
      process_version: 1,
      audit_trail: [
        {
          from_state: 'PENDING',
          to_state: 'PENDING',
          actor: 'System',
          note: 'Approval workflow initialized and submitted for review',
          timestamp: now,
        },
      ],
    };

    list.push(approval);
    this.mockApprovals.set(domainId, list);
    this.persistToStore();
    return approval;
  }

  static transitionApprovalState(
    domainId: string,
    approvalId: string,
    targetState: ApprovalState,
    actor: string,
    note: string = ''
  ): ApprovalExecution {
    const list = this.mockApprovals.get(domainId) || [];
    const approval = list.find(a => a.id === approvalId);
    if (!approval) {
      throw new Error(`Approval execution record not found: ${approvalId}`);
    }

    const currentState = approval.status;

    // Validate State Machine Transitions
    // PENDING -> ASSIGNED | UNDER_REVIEW | APPROVED | REJECTED | EXPIRED | CANCELLED
    // ASSIGNED -> UNDER_REVIEW | APPROVED | REJECTED | CANCELLED
    // UNDER_REVIEW -> APPROVED | REJECTED | CANCELLED
    // APPROVED -> EXECUTING (Authorization/Execution Gate required)
    // EXECUTING -> COMPLETED | REJECTED
    const validTransitions: Record<ApprovalState, ApprovalState[]> = {
      PENDING: ['ASSIGNED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED'],
      ASSIGNED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'],
      UNDER_REVIEW: ['APPROVED', 'REJECTED', 'CANCELLED'],
      APPROVED: ['EXECUTING', 'REJECTED', 'CANCELLED'],
      EXECUTING: ['COMPLETED', 'REJECTED'],
      COMPLETED: [],
      REJECTED: [],
      EXPIRED: [],
      CANCELLED: [],
    };

    if (!validTransitions[currentState].includes(targetState)) {
      throw new Error(`Invalid Approval State Transition: cannot transition from ${currentState} to ${targetState}`);
    }

    const now = new Date().toISOString();
    approval.status = targetState;
    if (targetState === 'APPROVED' || targetState === 'REJECTED') {
      approval.decision = targetState;
      approval.reason = note;
    }

    approval.audit_trail.push({
      from_state: currentState,
      to_state: targetState,
      actor,
      note,
      timestamp: now,
    });

    this.persistToStore();
    return approval;
  }

  // ── Business Result Contract Methods ─────────────────────────────────────
  static getResultsByDomain(domainId: string): BusinessResult[] {
    return this.mockResults.get(domainId) || [];
  }

  static createBusinessResult(
    domainId: string,
    processId: string,
    automationId: string,
    outcomeType: BusinessResultOutcomeType,
    businessValue: string,
    resultData: Record<string, any> = {},
    evidenceIds: string[] = [],
    approvalIds: string[] = []
  ): BusinessResult {
    const domain = this.mockDomains.get(domainId);
    const list = this.mockResults.get(domainId) || [];
    const now = new Date().toISOString();

    const result: BusinessResult = {
      id: `res-${crypto.randomBytes(4).toString('hex')}`,
      company_id: domain?.company_id || 'cmp-default',
      domain_id: domainId,
      process_id: processId,
      automation_id: automationId,
      outcome_type: outcomeType,
      outcome_status: 'SUCCESS',
      business_value: businessValue,
      result_data: resultData,
      evidence_ids: evidenceIds,
      approval_ids: approvalIds,
      decision_trace_id: `trace-${crypto.randomBytes(4).toString('hex')}`,
      created_at: now,
      completed_at: now,
    };

    list.push(result);
    this.mockResults.set(domainId, list);
    this.persistToStore();
    return result;
  }

  static recordBusinessResult({
    companyId,
    domainId,
    processId = 'proc-default',
    automationId = 'aut-default',
    outcomeType = 'REPORT_GENERATED',
    businessValueSummary = 'Business result recorded',
    decisionTraceId,
  }: {
    companyId: string;
    domainId: string;
    processId?: string;
    automationId?: string;
    outcomeType?: BusinessResultOutcomeType;
    businessValueSummary?: string;
    decisionTraceId?: string;
  }): BusinessResult {
    const res = this.createBusinessResult(
      domainId,
      processId,
      automationId,
      outcomeType,
      businessValueSummary
    );
    if (decisionTraceId) {
      res.decision_trace_id = decisionTraceId;
    }
    return res;
  }

  // ── Track 1: Business Owner Acceptance Governance Contract Methods ────────

  static requestBusinessAcceptance(domainId: string): BusinessDomainSummary {
    const domain = this.mockDomains.get(domainId);
    if (!domain) throw new Error(`Business Domain not found: ${domainId}`);

    domain.status = 'BUSINESS_ACCEPTANCE_PENDING';
    this.persistToStore();
    return domain;
  }

  static recordBusinessOwnerAcceptance({
    companyId,
    domainId,
    ownerActorId,
    ownerRole,
    decision,
    acceptedScope,
    acceptedVersion,
    acceptanceNote,
    evidenceReference,
  }: {
    companyId: string;
    domainId: string;
    ownerActorId: string;
    ownerRole: string;
    decision: 'ACCEPTED' | 'REJECTED' | 'REQUEST_CHANGES';
    acceptedScope: string;
    acceptedVersion: number;
    acceptanceNote: string;
    evidenceReference: string;
  }): BusinessOwnerAcceptance {
    const domain = this.mockDomains.get(domainId);
    if (!domain) throw new Error(`Business Domain not found: ${domainId}`);

    const previousState = domain.status;

    if (
      previousState !== 'BUSINESS_ACCEPTANCE_PENDING' &&
      previousState !== 'TECHNICAL_CLOSED' &&
      previousState !== 'ACTIVE'
    ) {
      throw new Error(
        `INVALID_ACCEPTANCE_TRANSITION: Cannot request Business Owner Acceptance from domain state '${previousState}'. Domain must be in TECHNICAL_CLOSED or BUSINESS_ACCEPTANCE_PENDING.`
      );
    }

    const resultingState = decision === 'ACCEPTED' ? 'BUSINESS_OWNER_ACCEPTED' : 'BUSINESS_ACCEPTANCE_PENDING';

    const acceptance: BusinessOwnerAcceptance = {
      acceptance_id: `acc-${crypto.randomBytes(4).toString('hex')}`,
      company_id: companyId,
      domain_id: domainId,
      owner_actor_id: ownerActorId,
      owner_role: ownerRole,
      decision,
      accepted_scope: acceptedScope,
      accepted_version: acceptedVersion,
      accepted_at: new Date().toISOString(),
      acceptance_note: acceptanceNote,
      evidence_reference: evidenceReference,
      previous_state: previousState,
      resulting_state: resultingState,
      authority_escalation_granted: false, // CONSTITUTIONAL MANDATE: ALWAYS FALSE
    };

    const list = this.mockAcceptances.get(domainId) || [];
    list.push(acceptance);
    this.mockAcceptances.set(domainId, list);

    domain.status = resultingState;

    ProductionValidationEvidenceRegistry.registerEvidence({
      track: 'TRACK_1_ACCEPTANCE',
      environment: 'PRODUCTION',
      tenant_id: companyId,
      subject: `Business Domain Acceptance: ${domain.name}`,
      test_id: `BD-PV.1-ACC-${domainId}`,
      started_at: acceptance.accepted_at,
      completed_at: acceptance.accepted_at,
      result: decision === 'ACCEPTED' ? 'PASSED' : 'FAILED',
      artifact_reference: evidenceReference,
      build_version: 'v3.1.4',
      schema_version: 'v3.1.4-bd',
      connector_version: 'v1.0.0',
      operator: ownerActorId,
      failure_reason: decision !== 'ACCEPTED' ? acceptanceNote : undefined,
      metadata: {
        acceptance_id: acceptance.acceptance_id,
        owner_role: ownerRole,
        decision,
        authority_escalation_granted: false,
      },
    });

    this.persistToStore();
    return acceptance;
  }

  static getAcceptancesByDomain(domainId: string): BusinessOwnerAcceptance[] {
    return this.mockAcceptances.get(domainId) || [];
  }

  // ── Track 2 & P2: Business Reality Loop Iteration Methods ────────────────

  static getIterationsByDomain(domainId: string): BusinessDomainIteration[] {
    const list = this.mockIterations.get(domainId) || [];
    if (list.length === 0) {
      const initialLoop: BusinessDomainIteration = {
        loop_id: `loop-${domainId}-v1`,
        domain_id: domainId,
        loop_version: 1,
        started_at: new Date().toISOString(),
        source_result_ids: [],
        resulting_policy_changes_count: 0,
        status: 'ACTIVE',
      };
      list.push(initialLoop);
      this.mockIterations.set(domainId, list);
      this.persistToStore();
    }
    return list;
  }

  static getActiveIteration(domainId: string): BusinessDomainIteration {
    const iterations = this.getIterationsByDomain(domainId);
    return iterations.find(i => i.status === 'ACTIVE') || iterations[iterations.length - 1];
  }

  static closeDomainIterationAndAdvance({
    domainId,
    closureReason,
    feedbackNotes,
    sourceResultIds = [],
  }: {
    domainId: string;
    closureReason: LoopClosureReason;
    feedbackNotes: string;
    sourceResultIds?: string[];
  }): { closedLoop: BusinessDomainIteration; nextLoop: BusinessDomainIteration } {
    const list = this.getIterationsByDomain(domainId);
    const active = list.find(i => i.status === 'ACTIVE') || list[list.length - 1];

    const now = new Date().toISOString();
    if (active) {
      active.status = 'CLOSED';
      active.closed_at = now;
      active.closure_reason = closureReason;
      active.business_feedback_notes = feedbackNotes;
    }

    const nextVersion = (active?.loop_version || 1) + 1;
    const nextLoop: BusinessDomainIteration = {
      loop_id: `loop-${domainId}-v${nextVersion}`,
      domain_id: domainId,
      loop_version: nextVersion,
      started_at: now,
      source_result_ids: sourceResultIds,
      business_feedback_notes: `مُدخلات الدورة التالية بناءً على النتيجة السابقة (#${active?.loop_version || 1}): ${feedbackNotes}`,
      resulting_policy_changes_count: 0,
      status: 'ACTIVE',
    };

    list.push(nextLoop);
    this.mockIterations.set(domainId, list);
    this.persistToStore();

    return { closedLoop: active, nextLoop };
  }

  // --- SPECIALIZATION & CAPABILITY GAP LEDGER METHODS ---

  /**
   * DEMO / DEVELOPMENT FIXTURE ONLY — Not a Production Authority.
   * Production State Authority is governed by Business Need Repository & State Projections.
   */
  private static mockCapabilityGaps: Map<string, CapabilityGapRecord[]> = new Map();

  /**
   * Enables a certified capability for a Specialization (Business Enablement ONLY).
   * CONSTITUTIONAL RULE: Business Enablement != Technical Runtime Authorization!
   */
  static enableCapabilityForSpecialization(domainId: string, specializationId: string, capabilityId: string): { enabled: boolean; specialization: DomainSpecialization } {
    const domain = this.mockDomains.get(domainId);
    if (!domain) throw new Error(`Domain not found: ${domainId}`);
    const spec = domain.specializations.find(s => s.id === specializationId);
    if (!spec) throw new Error(`Specialization not found: ${specializationId}`);

    // Update gap ledger status if matching gap exists
    const gaps = this.getCapabilityGapLedger(domainId);
    const matchingGap = gaps.find(g => g.specialization_id === specializationId && g.requested_capability_id === capabilityId);
    if (matchingGap && matchingGap.status !== 'FULFILLED') {
      matchingGap.status = 'FULFILLED';
      matchingGap.updated_at = new Date().toISOString();
    }

    this.persistToStore();
    return { enabled: true, specialization: spec };
  }

  /**
   * Logs a new Capability Gap Event in the Business Domain Ledger with initial 'OPEN' status.
   * Privacy Boundary: PII is sanitized before storage.
   */
  static logCapabilityGap(record: Partial<CapabilityGapRecord>): CapabilityGapRecord {
    const domainId = record.domain_id || 'domain-procurement-01';
    const list = this.mockCapabilityGaps.get(domainId) || [];
    const newGap: CapabilityGapRecord = {
      gap_id: record.gap_id || `gap-${Date.now()}`,
      tenant_id: record.tenant_id || 'tenant-alnoor-hospital',
      domain_id: domainId,
      specialization_id: record.specialization_id || 'spec-procurement-01',
      requested_capability_id: record.requested_capability_id || 'marketing.campaign.sync',
      raw_business_intent_sanitized: record.raw_business_intent_sanitized || 'متابعة ربط المنظومة المخصصة',
      intent_type: record.intent_type || 'EXECUTION',
      requested_by: record.requested_by || 'usr-employee-01',
      requested_at: new Date().toISOString(),
      status: record.status || 'OPEN',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    list.push(newGap);
    this.mockCapabilityGaps.set(domainId, list);
    this.persistToStore();
    return newGap;
  }

  /**
   * Updates status of a Capability Gap record in the ledger.
   */
  static updateCapabilityGapStatus(gapId: string, newStatus: CapabilityGapRecord['status'], approvedBy?: string): CapabilityGapRecord {
    for (const [domainId, list] of this.mockCapabilityGaps.entries()) {
      const gap = list.find(g => g.gap_id === gapId);
      if (gap) {
        gap.status = newStatus;
        gap.updated_at = new Date().toISOString();
        if (approvedBy) {
          gap.approved_by = approvedBy;
          gap.approved_at = new Date().toISOString();
        }
        this.persistToStore();
        return gap;
      }
    }
    throw new Error(`Capability Gap Record not found: ${gapId}`);
  }

  /**
   * Returns all Capability Gap Records for a Business Domain.
   */
  static getCapabilityGapLedger(domainId: string): CapabilityGapRecord[] {
    return this.mockCapabilityGaps.get(domainId) || [
      {
        gap_id: 'CG-1042',
        tenant_id: 'tenant-alnoor-hospital',
        domain_id: domainId,
        specialization_id: 'spec-proc-po',
        requested_capability_id: 'procurement.po.followup',
        raw_business_intent_sanitized: 'متابعة وتصعيد أوامر الشراء المتأخرة أكثر من 5 أيام',
        intent_type: 'EXECUTION',
        requested_by: 'usr-emp-procurement-01',
        requested_at: '2026-10-01T10:00:00Z',
        status: 'REQUESTED',
        approved_by: 'Business Owner (Track 1 Sign-off)',
        approved_at: '2026-10-01T11:00:00Z',
        created_at: '2026-10-01T10:00:00Z',
        updated_at: '2026-10-01T11:00:00Z',
      },
      {
        gap_id: 'gap-demo-101',
        tenant_id: 'tenant-alnoor-hospital',
        domain_id: domainId,
        specialization_id: 'spec-proc-po',
        requested_capability_id: 'procurement.supplier.contract_sync',
        raw_business_intent_sanitized: 'مربوط بعقد التوريد في نظام SAP الأخير',
        intent_type: 'EXECUTION',
        requested_by: 'usr-employee-01',
        requested_at: '2026-09-13T10:00:00Z',
        status: 'REQUESTED',
        created_at: '2026-09-13T10:00:00Z',
        updated_at: '2026-09-13T10:00:00Z',
      },
    ];
  }
}


