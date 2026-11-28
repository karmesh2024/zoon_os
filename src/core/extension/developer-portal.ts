import crypto from 'crypto';
import {
  DeveloperTrustManager,
  DeveloperProfile,
  DeveloperPublicKey,
} from './developer-trust';
import {
  ExtensionCertificationPipeline,
  CertificationReport,
  ExtensionSubmissionRequest,
} from './certification-pipeline';
import {
  ExtensionRegistryManager,
  RegistryRecord,
} from './extension-registry';

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.9
 * Developer Portal Backend & Lifecycle Orchestrator
 * 
 * المبدأ المعماري الصارم:
 * "The Portal manages the Developer lifecycle; it never becomes a second Zoon authority plane."
 * 
 * Invariants:
 * 1. Valid Developer Authentication ≠ Valid Extension Signature ≠ Tenant Authorization ≠ Execution Authority.
 * 2. Lifecycle Flow: DRAFT → SUBMITTED → VALIDATING → CERTIFYING → CERTIFIED → REGISTERED → RUNTIME_ELIGIBLE.
 * 3. Submission MUST pass through C4.5 CertificationPipeline — no direct registry shortcuts.
 * 4. HARD DENY on any developer attempt to grant tenant access, modify policy, mutate registry, or access customer data.
 */

export interface DeveloperProject {
  id: string;
  developer_id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export type KeyStatus = 'ACTIVE' | 'ROTATING' | 'REVOKED' | 'EXPIRED';

export interface DeveloperApiKey {
  key_id: string;
  developer_id: string;
  project_id: string;
  scopes: string[];
  public_key_hex: string;
  status: KeyStatus;
  created_at: string;
  expires_at: string;
  revocation_reason?: string;
}

export type SubmissionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'VALIDATING'
  | 'CERTIFYING'
  | 'CERTIFIED'
  | 'REGISTERED'
  | 'RUNTIME_ELIGIBLE'
  | 'REJECTED'
  | 'REVOKED'
  | 'SUSPENDED'
  | 'DEPRECATED';

export interface SubmissionRecord {
  submission_id: string;
  project_id: string;
  developer_id: string;
  extension_id: string;
  version: string;
  status: SubmissionStatus;
  submitted_at: string;
  certification_report?: CertificationReport;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  developer_id: string;
  action: string;
  target_type: 'PROJECT' | 'KEY' | 'SUBMISSION' | 'SECURITY_GATEWAY';
  target_id: string;
  status: 'SUCCESS' | 'DENIED' | 'HARD_DENY';
  details?: string;
}

export class DeveloperPortalService {
  private static projects: Map<string, DeveloperProject> = new Map();
  private static keys: Map<string, DeveloperApiKey> = new Map();
  private static submissions: Map<string, SubmissionRecord> = new Map();
  private static auditLogs: AuditLogEntry[] = [];

  // --- 1. PROJECT MANAGEMENT ---

  static createProject(
    developerId: string,
    name: string,
    description: string
  ): DeveloperProject {
    const projectId = `proj_${crypto.randomBytes(6).toString('hex')}`;
    const project: DeveloperProject = {
      id: projectId,
      developer_id: developerId,
      name,
      description,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    this.projects.set(projectId, project);
    this.recordAudit(developerId, 'CREATE_PROJECT', 'PROJECT', projectId, 'SUCCESS', `Project ${name} created`);

    // Ensure developer profile is registered in DeveloperTrustManager
    this.ensureDeveloperProfile(developerId);

    return project;
  }

  static getProject(developerId: string, projectId: string): DeveloperProject {
    const project = this.projects.get(projectId);
    if (!project) {
      throw new Error(`[DeveloperPortal 🚨] Project not found: ${projectId}`);
    }
    if (project.developer_id !== developerId) {
      this.recordAudit(developerId, 'GET_PROJECT', 'PROJECT', projectId, 'DENIED', 'Cross-developer project access attempt');
      throw new Error(`[DeveloperPortal 🚨 ACCESS DENIED] Developer ${developerId} cannot access project ${projectId} belonging to ${project.developer_id}`);
    }
    return project;
  }

  static listProjects(developerId: string): DeveloperProject[] {
    return Array.from(this.projects.values()).filter((p) => p.developer_id === developerId);
  }

  // --- 2. KEY MANAGEMENT ---

  static createKey(
    developerId: string,
    projectId: string,
    scopes: string[],
    publicKeyHex: string,
    ttlDays: number = 365
  ): DeveloperApiKey {
    // Assert project ownership
    this.getProject(developerId, projectId);

    const keyId = `key_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date();
    const expires = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);

    const apiKey: DeveloperApiKey = {
      key_id: keyId,
      developer_id: developerId,
      project_id: projectId,
      scopes,
      public_key_hex: publicKeyHex,
      status: 'ACTIVE',
      created_at: now.toISOString(),
      expires_at: expires.toISOString(),
    };

    this.keys.set(keyId, apiKey);

    // Register with DeveloperTrustManager so signature checks work during admission/certification
    const trustKey: DeveloperPublicKey = {
      key_id: keyId,
      developer_id: developerId,
      public_key_hex: publicKeyHex,
      created_at: apiKey.created_at,
      expires_at: apiKey.expires_at,
      status: 'ACTIVE',
    };
    DeveloperTrustManager.registerPublicKey(trustKey);

    this.recordAudit(developerId, 'CREATE_KEY', 'KEY', keyId, 'SUCCESS', `API Key created for project ${projectId}`);
    return apiKey;
  }

  static rotateKey(
    developerId: string,
    keyId: string,
    newPublicKeyHex: string
  ): DeveloperApiKey {
    const existing = this.keys.get(keyId);
    if (!existing || existing.developer_id !== developerId) {
      this.recordAudit(developerId, 'ROTATE_KEY', 'KEY', keyId, 'DENIED', 'Invalid key or unauthorized access');
      throw new Error(`[DeveloperPortal 🚨] Cannot rotate key ${keyId}: unauthorized or missing.`);
    }

    // Revoke old key in Portal and Trust Manager
    existing.status = 'ROTATING';
    this.revokeKey(developerId, keyId, 'Key rotation replacement');

    // Create new key
    const newKey = this.createKey(developerId, existing.project_id, existing.scopes, newPublicKeyHex);
    this.recordAudit(developerId, 'ROTATE_KEY', 'KEY', newKey.key_id, 'SUCCESS', `Key ${keyId} rotated to ${newKey.key_id}`);
    return newKey;
  }

  static revokeKey(developerId: string, keyId: string, reason: string): void {
    const existing = this.keys.get(keyId);
    if (!existing || existing.developer_id !== developerId) {
      this.recordAudit(developerId, 'REVOKE_KEY', 'KEY', keyId, 'DENIED', 'Invalid key or unauthorized access');
      throw new Error(`[DeveloperPortal 🚨] Cannot revoke key ${keyId}: unauthorized or missing.`);
    }

    existing.status = 'REVOKED';
    existing.revocation_reason = reason;
    this.keys.set(keyId, existing);

    // Revoke in DeveloperTrustManager
    DeveloperTrustManager.revokePublicKey(keyId, reason);

    this.recordAudit(developerId, 'REVOKE_KEY', 'KEY', keyId, 'SUCCESS', `Key revoked: ${reason}`);
  }

  static validateKeyForAction(developerId: string, keyId: string, requiredScope: string): boolean {
    const key = this.keys.get(keyId);
    if (!key || key.developer_id !== developerId) {
      return false;
    }
    if (key.status === 'REVOKED' || key.status === 'EXPIRED') {
      return false;
    }
    if (new Date(key.expires_at).getTime() < Date.now()) {
      key.status = 'EXPIRED';
      return false;
    }
    return key.scopes.includes(requiredScope);
  }

  // --- 3. SUBMISSION & CERTIFICATION ORCHESTRATION ---

  static submitExtension(params: {
    developer_id: string;
    key_id: string;
    project_id: string;
    extension_id: string;
    version: string;
    manifest_json: unknown;
    artifact_payload: string;
    target_residency_region?: 'SAUDI_LOCAL' | 'EU' | 'US';
  }): SubmissionRecord {
    const { developer_id, key_id, project_id, extension_id, version, manifest_json, artifact_payload, target_residency_region } = params;

    // Step 1: Validate Project ownership
    this.getProject(developer_id, project_id);

    // Step 2: Validate API Key & Scopes
    const keyValid = this.validateKeyForAction(developer_id, key_id, 'extension:submit');
    if (!keyValid) {
      const submissionId = `sub_${crypto.randomBytes(6).toString('hex')}`;
      const record: SubmissionRecord = {
        submission_id: submissionId,
        project_id,
        developer_id,
        extension_id,
        version,
        status: 'REJECTED',
        submitted_at: new Date().toISOString(),
      };
      this.submissions.set(submissionId, record);
      this.recordAudit(developer_id, 'SUBMIT_EXTENSION', 'SUBMISSION', submissionId, 'DENIED', `API key ${key_id} is revoked, expired, or lacks scope extension:submit`);
      return record;
    }

    const key = this.keys.get(key_id)!;
    const submissionId = `sub_${crypto.randomBytes(6).toString('hex')}`;
    const timestamp = new Date().toISOString();

    // Compute cryptographic signature using developer's public key hex as secret for HMAC
    const signatureHex = crypto
      .createHmac('sha256', key.public_key_hex)
      .update(artifact_payload + timestamp)
      .digest('hex');

    // Step 3: Invoke C4.5 Certification Pipeline
    const certRequest: ExtensionSubmissionRequest = {
      extension_id,
      version,
      developer_id,
      developer_key_id: key_id,
      signature_hex: signatureHex,
      timestamp,
      manifest_json,
      artifact_payload,
      target_residency_region: target_residency_region || 'SAUDI_LOCAL',
    };

    const certReport = ExtensionCertificationPipeline.certifyExtension(certRequest);

    let finalStatus: SubmissionStatus = certReport.certified ? 'RUNTIME_ELIGIBLE' : 'REJECTED';

    const record: SubmissionRecord = {
      submission_id: submissionId,
      project_id,
      developer_id,
      extension_id,
      version,
      status: finalStatus,
      submitted_at: timestamp,
      certification_report: certReport,
    };

    this.submissions.set(submissionId, record);
    this.recordAudit(
      developer_id,
      'SUBMIT_EXTENSION',
      'SUBMISSION',
      submissionId,
      certReport.certified ? 'SUCCESS' : 'DENIED',
      `Submission ${submissionId} outcome: ${finalStatus}`
    );

    return record;
  }

  static getSubmissionStatus(developerId: string, submissionId: string): SubmissionRecord {
    const sub = this.submissions.get(submissionId);
    if (!sub) {
      throw new Error(`[DeveloperPortal 🚨] Submission not found: ${submissionId}`);
    }
    if (sub.developer_id !== developerId) {
      this.recordAudit(developerId, 'GET_SUBMISSION', 'SUBMISSION', submissionId, 'DENIED', 'Cross-developer submission access attempt');
      throw new Error(`[DeveloperPortal 🚨 ACCESS DENIED] Developer ${developerId} cannot access submission ${submissionId}`);
    }
    return sub;
  }

  static getRegistryStatus(developerId: string, extensionId: string, version: string): { registered: boolean; record?: RegistryRecord } {
    const record = ExtensionRegistryManager.getArtifactRecord(extensionId, version);
    if (!record) {
      return { registered: false };
    }
    if (record.developer_id !== developerId) {
      this.recordAudit(developerId, 'GET_REGISTRY_STATUS', 'SUBMISSION', `${extensionId}@${version}`, 'DENIED', 'Cross-developer registry status query');
      throw new Error(`[DeveloperPortal 🚨 ACCESS DENIED] Extension ${extensionId} belongs to another developer`);
    }
    return { registered: true, record };
  }

  // --- 4. HARD DENY SECURITY GATEWAYS ---

  /**
   * Developer attempts to bind extension to tenant -> HARD DENY.
   */
  static requestTenantBinding(developerId: string, extensionId: string, tenantId: string): never {
    this.recordAudit(developerId, 'REQUEST_TENANT_BINDING', 'SECURITY_GATEWAY', extensionId, 'HARD_DENY', `Attempted binding to tenant ${tenantId}`);
    throw new Error(
      `[Developer Portal Security Gate 🚨 403 HARD DENY] Developer ${developerId} cannot bind extension ${extensionId} to tenant ${tenantId}. Developer Identity ≠ Tenant Identity!`
    );
  }

  /**
   * Developer attempts to modify Zoon Core Policy -> HARD DENY.
   */
  static modifyPolicy(developerId: string, policyChanges: unknown): never {
    this.recordAudit(developerId, 'MODIFY_POLICY', 'SECURITY_GATEWAY', 'POLICY_ENGINE', 'HARD_DENY', 'Attempted PolicyEngine modification');
    throw new Error(
      `[Developer Portal Security Gate 🚨 403 HARD DENY] Developer ${developerId} cannot modify Zoon Core PolicyEngine rules.`
    );
  }

  /**
   * Developer attempts to directly mutate ExtensionRegistry bypassing admission -> HARD DENY.
   */
  static directMutateRegistry(developerId: string, recordInput: unknown): never {
    this.recordAudit(developerId, 'DIRECT_MUTATE_REGISTRY', 'SECURITY_GATEWAY', 'REGISTRY', 'HARD_DENY', 'Attempted direct registry mutation');
    throw new Error(
      `[Developer Portal Security Gate 🚨 403 HARD DENY] Developer ${developerId} cannot directly mutate ExtensionRegistry. Submissions must pass Certification Pipeline!`
    );
  }

  /**
   * Developer attempts self-certification of extension -> HARD DENY.
   */
  static selfCertify(developerId: string, extensionId: string): never {
    this.recordAudit(developerId, 'SELF_CERTIFY', 'SECURITY_GATEWAY', extensionId, 'HARD_DENY', 'Attempted self-certification');
    throw new Error(
      `[Developer Portal Security Gate 🚨 403 HARD DENY] Developer ${developerId} cannot self-certify extension ${extensionId}. Certification authority belongs strictly to Zoon Core!`
    );
  }

  /**
   * Developer attempts accessing customer tenant data -> HARD DENY.
   */
  static accessCustomerData(developerId: string, tenantId: string): never {
    this.recordAudit(developerId, 'ACCESS_CUSTOMER_DATA', 'SECURITY_GATEWAY', tenantId, 'HARD_DENY', 'Attempted customer data access');
    throw new Error(
      `[Developer Portal Security Gate 🚨 403 HARD DENY] Developer ${developerId} cannot access customer tenant data for ${tenantId}.`
    );
  }

  // --- 5. AUDIT TRAIL ---

  static getAuditLogs(developerId: string): AuditLogEntry[] {
    return this.auditLogs.filter((log) => log.developer_id === developerId);
  }

  private static recordAudit(
    developerId: string,
    action: string,
    targetType: AuditLogEntry['target_type'],
    targetId: string,
    status: AuditLogEntry['status'],
    details?: string
  ): void {
    const entry: AuditLogEntry = {
      id: `audit_${crypto.randomBytes(6).toString('hex')}`,
      timestamp: new Date().toISOString(),
      developer_id: developerId,
      action,
      target_type: targetType,
      target_id: targetId,
      status,
      details,
    };
    this.auditLogs.push(entry);
  }

  // --- HELPER & CLEANUP ---

  private static ensureDeveloperProfile(developerId: string): void {
    try {
      const profile: DeveloperProfile = {
        developer_id: developerId,
        org_id: `org_${developerId}`,
        name: `Dev ${developerId}`,
        email: `${developerId}@developer.zoon.ai`,
        trust_tier: 'VERIFIED',
        status: 'ACTIVE',
        created_at: new Date().toISOString(),
      };
      DeveloperTrustManager.registerDeveloper(profile);
    } catch {
      // Ignore if already registered
    }
  }

  static resetForTesting(): void {
    this.projects.clear();
    this.keys.clear();
    this.submissions.clear();
    this.auditLogs = [];
    DeveloperTrustManager.resetForTesting();
    ExtensionCertificationPipeline.resetForTesting();
    ExtensionRegistryManager.resetForTesting();
  }
}
