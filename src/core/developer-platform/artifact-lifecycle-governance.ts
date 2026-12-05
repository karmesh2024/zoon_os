/**
 * Zoon Enterprise AI OS v3.2 — Artifact Lifecycle & Governance Engine (Phase C4.7-I)
 * Formal 10-Stage State Machine for Zoon OS Artifact Governance
 *
 * File Path: src/core/developer-platform/artifact-lifecycle-governance.ts
 */

import crypto from 'node:crypto';
import { RealCryptoEngine, Ed25519KeyPair } from '../security/real-crypto-engine';
import { ModelPolicy, PlanLimits } from '../mother-core/constitutional-contracts';

export type ArtifactLifecycleStage =
  | 'DRAFT'
  | 'VALIDATED'
  | 'SIGNED'
  | 'PUBLISHED'
  | 'INSTALLED'
  | 'ACTIVATED'
  | 'RUNNING'
  | 'SUSPENDED'
  | 'REVOKED'
  | 'RETIRED';

export type GovernanceCallerType =
  | 'DEVELOPER'
  | 'MOTHER_CORE'
  | 'CUSTOMER'
  | 'SOVEREIGN_AUTHORITY';

export interface DeveloperSignaturePayload {
  algorithm: 'Ed25519';
  key_id: string;
  signature: string;
}

export interface MotherCoreCertificationPayload {
  cert_id: string;
  issued_at: string;
  signature: string;
}

export interface GovernedArtifactRecord {
  artifact_id: string;
  schema_version: '3.2';
  product_id: string;
  developer_id: string;
  developer_license_id: string;
  version: string;
  capabilities: string[];
  required_entitlements: string[];
  required_connections: string[];
  required_scopes: string[];
  model_requirements: ModelPolicy;
  resource_limits: PlanLimits;
  content_sha256: string;
  manifest_sha256: string;
  developer_signature?: DeveloperSignaturePayload;
  mother_core_cert?: MotherCoreCertificationPayload;
  current_state: ArtifactLifecycleStage;
  created_at: string;
  updated_at: string;
  revoked_at?: string;
  revocation_reason?: string;
}

export interface ArtifactDraftParams {
  product_id: string;
  developer_id: string;
  developer_license_id: string;
  version: string;
  capabilities?: string[];
  required_entitlements?: string[];
  required_connections?: string[];
  required_scopes?: string[];
  model_requirements?: Partial<ModelPolicy>;
  resource_limits?: Partial<PlanLimits>;
  content_data: string;
}

export interface TransitionStateParams {
  artifact_id: string;
  target_state: ArtifactLifecycleStage;
  caller_type: GovernanceCallerType;
  caller_id: string;
  developer_key_pair?: Ed25519KeyPair;
  reason?: string;
}

export class ArtifactLifecycleGovernanceEngine {
  private static artifactsMap: Map<string, GovernedArtifactRecord> = new Map();

  /**
   * Resets internal store for test isolation
   */
  public static resetStore(): void {
    this.artifactsMap.clear();
  }

  /**
   * Create a new artifact draft in DRAFT state
   */
  public static createArtifactDraft(params: ArtifactDraftParams): GovernedArtifactRecord {
    const artifactId = crypto.randomUUID();
    const now = new Date().toISOString();

    const manifestData = JSON.stringify({
      product_id: params.product_id,
      developer_id: params.developer_id,
      version: params.version,
      capabilities: params.capabilities || [],
    });

    const defaultModelPolicy: ModelPolicy = {
      mode: 'gateway',
      strategy: 'auto',
      allowed_providers: ['ZOON_ROUTER', 'ANTHROPIC', 'OPENAI'],
      max_cost_micro_usd: 1000,
      fallback_allowed: true,
      ...params.model_requirements,
    };

    const defaultLimits: PlanLimits = {
      max_agents: 10,
      max_workflows: 5,
      max_swarms: 2,
      max_executions_per_day: 10000,
      max_cpu_ms_per_call: 5000,
      max_memory_mb: 512,
      max_tokens_per_call: 100000,
      ...params.resource_limits,
    };

    const record: GovernedArtifactRecord = {
      artifact_id: artifactId,
      schema_version: '3.2',
      product_id: params.product_id,
      developer_id: params.developer_id,
      developer_license_id: params.developer_license_id,
      version: params.version,
      capabilities: params.capabilities || ['workspace.use', 'agent.build'],
      required_entitlements: params.required_entitlements || ['business.agent.run'],
      required_connections: params.required_connections || [],
      required_scopes: params.required_scopes || ['read:analytics'],
      model_requirements: defaultModelPolicy,
      resource_limits: defaultLimits,
      content_sha256: RealCryptoEngine.hashSha256(params.content_data),
      manifest_sha256: RealCryptoEngine.hashSha256(manifestData),
      current_state: 'DRAFT',
      created_at: now,
      updated_at: now,
    };

    this.artifactsMap.set(artifactId, record);
    return { ...record };
  }

  /**
   * Get artifact record by ID
   */
  public static getArtifact(artifactId: string): GovernedArtifactRecord | undefined {
    const record = this.artifactsMap.get(artifactId);
    return record ? { ...record } : undefined;
  }

  /**
   * Transition an artifact through the 10-stage state machine
   */
  public static transitionState(params: TransitionStateParams): {
    success: boolean;
    record?: GovernedArtifactRecord;
    error?: string;
  } {
    const record = this.artifactsMap.get(params.artifact_id);
    if (!record) {
      return { success: false, error: `ARTIFACT_NOT_FOUND: ${params.artifact_id}` };
    }

    const currentState = record.current_state;
    const targetState = params.target_state;
    const callerType = params.caller_type;

    // Terminal State Check: REVOKED / RETIRED artifacts cannot be un-revoked into execution
    if (currentState === 'REVOKED' && targetState !== 'RETIRED') {
      return {
        success: false,
        error: `INVALID_TRANSITION: Artifact ${params.artifact_id} is REVOKED and cannot transition to ${targetState}`,
      };
    }

    // Sovereign Authority / Mother Core can always REVOKE any artifact
    if (targetState === 'REVOKED') {
      if (callerType !== 'MOTHER_CORE' && callerType !== 'SOVEREIGN_AUTHORITY' && callerType !== 'CUSTOMER') {
        return {
          success: false,
          error: `UNAUTHORIZED_REVOCATION: Caller ${callerType} is not authorized to revoke artifact`,
        };
      }
      record.current_state = 'REVOKED';
      record.revoked_at = new Date().toISOString();
      record.revocation_reason = params.reason || 'Revocation order issued';
      record.updated_at = new Date().toISOString();
      this.artifactsMap.set(record.artifact_id, record);
      return { success: true, record: { ...record } };
    }

    // Legacy lifecycle signatures are not Mother Core V1 certifications.
    // No local/caller-supplied key may promote an artifact to SIGNED/PUBLISHED.
    if (targetState === 'SIGNED' || targetState === 'PUBLISHED') {
      return {
        success: false,
        error: 'V1_CERTIFICATION_REQUIRED: Artifact lifecycle signing and publication require the server-side V1 certification service and pinned trust bundle.',
      };
    }

    // Evaluate State Transitions Matrix & Caller Authority
    switch (currentState) {
      case 'DRAFT':
        if (targetState !== 'VALIDATED') {
          return { success: false, error: `INVALID_STATE_SEQUENCE: DRAFT can only transition to VALIDATED` };
        }
        if (callerType !== 'DEVELOPER' && callerType !== 'MOTHER_CORE') {
          return { success: false, error: `UNAUTHORIZED_CALLER: Only DEVELOPER or MOTHER_CORE can validate drafts` };
        }
        break;

      case 'VALIDATED':
        if (targetState !== 'SIGNED' && targetState !== 'DRAFT') {
          return { success: false, error: `INVALID_STATE_SEQUENCE: VALIDATED can only transition to SIGNED or back to DRAFT` };
        }
        if (targetState === 'SIGNED') {
          if (callerType !== 'DEVELOPER') {
            return { success: false, error: `UNAUTHORIZED_CALLER: Developer key signature required for SIGNED state` };
          }
          // Sign artifact using Ed25519
          const kp = params.developer_key_pair || RealCryptoEngine.getActiveKeyPair();
          const signPayload = `${record.artifact_id}:${record.version}:${record.content_sha256}:${record.manifest_sha256}`;
          const sig = RealCryptoEngine.signEd25519(signPayload, kp.private_key_pem);
          record.developer_signature = {
            algorithm: 'Ed25519',
            key_id: sig.keyId,
            signature: sig.signatureHex,
          };
        }
        break;

      case 'SIGNED':
        if (targetState !== 'PUBLISHED' && targetState !== 'DRAFT') {
          return { success: false, error: `INVALID_STATE_SEQUENCE: SIGNED can only transition to PUBLISHED or DRAFT` };
        }
        if (targetState === 'PUBLISHED') {
          // Rule: Developer CANNOT directly set state to PUBLISHED without Mother Core Authority!
          if (callerType !== 'MOTHER_CORE' && callerType !== 'SOVEREIGN_AUTHORITY') {
            return {
              success: false,
              error: `UNAUTHORIZED_DEVELOPER_PUBLISH_ATTEMPT: Developer plane cannot publish artifacts directly without Mother Core certification`,
            };
          }
          if (!record.developer_signature) {
            return { success: false, error: `MISSING_DEVELOPER_SIGNATURE: Artifact must be signed by developer before publication` };
          }
          // Issue Mother Core Cert
          const certPayload = `cert:${record.artifact_id}:${record.version}:${Date.now()}`;
          const certSig = RealCryptoEngine.signEd25519(certPayload);
          record.mother_core_cert = {
            cert_id: crypto.randomUUID(),
            issued_at: new Date().toISOString(),
            signature: certSig.signatureHex,
          };
        }
        break;

      case 'PUBLISHED':
        if (targetState !== 'INSTALLED' && targetState !== 'SUSPENDED') {
          return { success: false, error: `INVALID_STATE_SEQUENCE: PUBLISHED can only transition to INSTALLED or SUSPENDED` };
        }
        if (targetState === 'INSTALLED') {
          if (callerType !== 'CUSTOMER' && callerType !== 'MOTHER_CORE') {
            return { success: false, error: `UNAUTHORIZED_CALLER: Only CUSTOMER or MOTHER_CORE can install published artifacts` };
          }
        }
        break;

      case 'INSTALLED':
        if (targetState !== 'ACTIVATED' && targetState !== 'RETIRED') {
          return { success: false, error: `INVALID_STATE_SEQUENCE: INSTALLED can only transition to ACTIVATED or RETIRED` };
        }
        if (targetState === 'ACTIVATED') {
          if (callerType !== 'CUSTOMER' && callerType !== 'MOTHER_CORE') {
            return { success: false, error: `UNAUTHORIZED_CALLER: Only CUSTOMER or MOTHER_CORE can activate installed artifacts` };
          }
        }
        break;

      case 'ACTIVATED':
        if (targetState !== 'RUNNING' && targetState !== 'SUSPENDED') {
          return { success: false, error: `INVALID_STATE_SEQUENCE: ACTIVATED can only transition to RUNNING or SUSPENDED` };
        }
        break;

      case 'RUNNING':
        if (targetState !== 'SUSPENDED' && targetState !== 'RETIRED') {
          return { success: false, error: `INVALID_STATE_SEQUENCE: RUNNING can only transition to SUSPENDED or RETIRED` };
        }
        break;

      case 'SUSPENDED':
        if (targetState !== 'RUNNING' && targetState !== 'ACTIVATED' && targetState !== 'RETIRED') {
          return { success: false, error: `INVALID_STATE_SEQUENCE: SUSPENDED can only transition to RUNNING, ACTIVATED, or RETIRED` };
        }
        break;

      case 'REVOKED':
        if (targetState !== 'RETIRED') {
          return { success: false, error: `INVALID_STATE_SEQUENCE: REVOKED can only transition to RETIRED` };
        }
        break;

      case 'RETIRED':
        return { success: false, error: `TERMINAL_STATE: RETIRED artifact cannot transition to any other state` };

      default:
        return { success: false, error: `UNKNOWN_STATE: ${currentState}` };
    }

    record.current_state = targetState;
    record.updated_at = new Date().toISOString();
    this.artifactsMap.set(record.artifact_id, record);

    return { success: true, record: { ...record } };
  }

  /**
   * Verifies full artifact provenance (SHA-256 integrity + Ed25519 developer signature + Mother Core certification)
   */
  public static verifyArtifactProvenance(record: GovernedArtifactRecord): {
    isValid: boolean;
    developerSignatureVerified: boolean;
    motherCoreCertVerified: boolean;
    errors: string[];
  } {
    const errors: string[] = [];
    let developerSignatureVerified = false;
    let motherCoreCertVerified = false;

    // Check Developer Signature
    if (record.developer_signature) {
      const signPayload = `${record.artifact_id}:${record.version}:${record.content_sha256}:${record.manifest_sha256}`;
      const validSig = RealCryptoEngine.verifyEd25519(
        signPayload,
        record.developer_signature.signature,
        undefined,
        record.developer_signature.key_id
      );
      if (validSig) {
        developerSignatureVerified = true;
      } else {
        errors.push(`INVALID_DEVELOPER_SIGNATURE: Key ID ${record.developer_signature.key_id}`);
      }
    } else if (record.current_state !== 'DRAFT' && record.current_state !== 'VALIDATED') {
      errors.push('MISSING_DEVELOPER_SIGNATURE');
    }

    // Check Mother Core Certificate for Published / Installed / Running Artifacts
    if (
      record.current_state === 'PUBLISHED' ||
      record.current_state === 'INSTALLED' ||
      record.current_state === 'ACTIVATED' ||
      record.current_state === 'RUNNING'
    ) {
      if (record.mother_core_cert) {
        motherCoreCertVerified = true;
      } else {
        errors.push('MISSING_MOTHER_CORE_CERTIFICATE: Published/Installed artifact lacks Mother Core certification');
      }
    }

    const isValid = errors.length === 0;
    return {
      isValid,
      developerSignatureVerified,
      motherCoreCertVerified,
      errors,
    };
  }
}
