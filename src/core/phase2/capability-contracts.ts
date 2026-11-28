/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Capability & Invocation Contracts
 * 📁 src/core/phase2/capability-contracts.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 FROZEN CONTRACT — Capability Boundary (الحد الفاصل بين Business وCore)
 *
 * CONCEPTUAL SEPARATION:
 *   CapabilityContract   = وجود القدرة (Definition in Registry)
 *   CapabilityInvocation = حق وصحة استدعاؤها (Authorization & Execution Context)
 *
 * GAP INVARIANT:
 *   غياب القدرة يُنتج CapabilityGapResult كـ TERMINAL STOP.
 *   لا يوجد fallback تلقائي أو محاولة لاستبدال القدرة المطلوبة بقدرة تشبهها.
 */

import { TenantContext } from './tenant-contracts';

/** Branded String Type للـ Capabilities (مثال: "attendance.read") */
export type CapabilityId = string;

export type InvocationMode = 'SYNC' | 'ASYNC' | 'SCHEDULED';

export type CapabilityExecutionMode = 'DIRECT_CORE' | 'AGENT_EXECUTED';

export type DataClassification = 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'SENSITIVE';

export type CapabilityStatus = 'AVAILABLE' | 'RESTRICTED' | 'DEPRECATED';

/**
 * CapabilityContract: عقد تعريف القدرة التي يقدمها Core لطبقة الأعمال.
 * ProvidedBy معلومة تقنية داخلية لا تُكشف أبداً في Business UI.
 */
export interface CapabilityContract {
  id: CapabilityId;
  domain: string;
  version: string;
  execution_mode?: CapabilityExecutionMode;

  requiredBy: string[];
  /** معلومة تقنية داخلية حصرية بالـ Platform Engineer */
  providedBy: string;

  input_schema: unknown;
  output_schema: unknown;

  invocation_mode: InvocationMode;
  supports_dry_run: boolean;

  permissions: string[];
  allowed_tenant_scopes: string[];
  data_classification: DataClassification;

  timeout_ms: number;
  retry_policy?: unknown;
  idempotency_policy?: unknown;

  human_approval_required: boolean;
  failure_modes: string[];
  observability_contract?: unknown;

  compatibility: {
    ir_versions: string[];
    semantic_versions: string[];
  };

  status: CapabilityStatus;
  deprecation_date?: string;
}

/**
 * CapabilityInvocation: طلب استدعاء القدرة المحدد بسياق حقيقي.
 */
export interface CapabilityInvocation {
  capability_id: CapabilityId;
  capability_version: string;

  context: TenantContext;

  input: unknown;
  input_schema_version: string;

  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';

  approval_state: 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'REJECTED';

  execution_mode: InvocationMode;

  timeout_ms: number;
  retry_budget: number;

  trace_id: string;
  correlation_id: string;
  idempotency_key?: string;
}

/**
 * Naming & Concept: CapabilityGapResult
 * يُنتج رسمياً وبشكل حتمي عند غياب قدرة متوافقة في الـ Registry.
 * يعتبر TERMINAL STOP للتشغيل الحالي.
 */
export interface CapabilityGapResult {
  status: 'CAPABILITY_GAP';
  capability_required: CapabilityId;
  reason: string;
  suggested_action: 'REQUEST_NEW_CAPABILITY';
}

/** نتيجة الربط الناجح للقدرة مع خطوة الأعمال */
export interface CapabilityBindingResult {
  status: 'BOUND';
  capability: CapabilityContract;
  invocation: CapabilityInvocation;
  bound_at: string;
}
