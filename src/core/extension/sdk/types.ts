/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.8
 * Developer SDK — Public Type Definitions
 *
 * Constitutional Rule: SDK exposes CAPABILITIES, not AUTHORITY.
 * No Core service, DB client, credential store, or policy engine is exposed here.
 */

export const SDK_VERSION = '1.0.0';

// ─────────────────────────────────────────────
//  Invocation Context (Read-Only)
// ─────────────────────────────────────────────

export interface SdkExtensionInfo {
  readonly id: string;
  readonly version: string;
}

export interface SdkTenantInfo {
  readonly id: string;
}

export interface SdkInvocationInfo {
  readonly id: string;
}

// ─────────────────────────────────────────────
//  Data Access
// ─────────────────────────────────────────────

export interface DataReadRequest {
  /** Capability declaring what data domain is being accessed */
  capability: string;
  /** Only explicitly declared fields will be returned */
  fields: string[];
}

export interface DataReadResult {
  success: boolean;
  data?: Record<string, unknown>;
  denied_reason?: string;
}

// ─────────────────────────────────────────────
//  Network Access (Host-Mediated Only)
// ─────────────────────────────────────────────

export interface NetworkOperationRequest {
  /** Must match a connector declared in the extension manifest */
  connector: string;
  /** Operation identifier within that connector */
  operation: string;
  /** Structured input payload (not raw HTTP) */
  input: Record<string, unknown>;
}

export interface NetworkOperationResult {
  success: boolean;
  output?: Record<string, unknown>;
  denied_reason?: string;
}

// ─────────────────────────────────────────────
//  Evidence
// ─────────────────────────────────────────────

export interface EvidenceRecord {
  type: string;
  data: Record<string, unknown>;
}

// ─────────────────────────────────────────────
//  Extension Output
// ─────────────────────────────────────────────

export interface SdkExtensionOutput {
  structured_result: Record<string, unknown>;
  evidence: EvidenceRecord[];
  sdk_version: string;
}

// ─────────────────────────────────────────────
//  SDK Errors
// ─────────────────────────────────────────────

export type SdkErrorCode =
  | 'UNAUTHORIZED_CAPABILITY'
  | 'UNAUTHORIZED_FIELD'
  | 'DIRECT_DB_ATTEMPT_DENIED'
  | 'RAW_CREDENTIAL_REQUEST_DENIED'
  | 'ARBITRARY_FETCH_DENIED'
  | 'POLICY_MUTATION_DENIED'
  | 'REGISTRY_MUTATION_DENIED'
  | 'CROSS_TENANT_DENIED'
  | 'RESOURCE_BUDGET_BYPASS_DENIED'
  | 'FORGED_CONTEXT_DENIED'
  | 'SDK_VERSION_MISMATCH'
  | 'EVIDENCE_DIRECT_PERSISTENCE_DENIED'
  | 'SECRET_SANITIZED';

export class ExtensionSdkError extends Error {
  constructor(
    public readonly code: SdkErrorCode,
    message: string,
  ) {
    super(`[Zoon SDK 🚫] ${code}: ${message}`);
    this.name = 'ExtensionSdkError';
  }
}
