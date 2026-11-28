import crypto from 'crypto';

/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.4
 * Extension Registry & Immutable Artifact Provenance Engine
 * 
 * القواعد المعمارية الصارمة:
 * 1. The Registry proves WHAT artifact is trusted and immutable.
 * 2. IT DOES NOT decide WHETHER the artifact is authorized to access customer data.
 * 3. Immutable Artifact Rule: Same extension_id + Same version + Different digest = HARD DENY!
 * 4. Rollback to Revoked Artifact = HARD DENY!
 */

export interface ArtifactDependency {
  extension_id: string;
  pinned_version: string; // Must be exact SemVer, no ranges ^ or ~ allowed
}

export interface RegistryRecordInput {
  extension_id: string;
  version: string; // Exact SemVer e.g., 1.0.0
  developer_id: string;
  developer_key_id: string;
  artifact_payload: string; // Raw JS/Wasm code payload
  manifest_json: unknown; // Raw manifest object
  signature_hex: string;
  dependencies?: ArtifactDependency[];
}

export interface RegistryRecord {
  extension_id: string;
  version: string;
  developer_id: string;
  developer_key_id: string;
  artifact_sha256: string;
  manifest_digest: string;
  capability_contract_digest: string;
  manifest_json?: unknown;
  signature_hex: string;
  status: 'ACTIVE' | 'REVOKED' | 'DEPRECATED';
  registered_at: string;
  revoked_at?: string;
  revocation_reason?: string;
  dependencies: ArtifactDependency[];
}

export interface RegistryAdmissionResult {
  admitted: boolean;
  status: 'ADMITTED_TO_REGISTRY' | 'DENIED' | 'REJECTED';
  record?: RegistryRecord;
  error_code?: string;
  message?: string;
}

export class ExtensionRegistryManager {
  private static registry: Map<string, RegistryRecord> = new Map();
  private static revokedArtifacts: Set<string> = new Set(); // Key: `${extension_id}@${version}`

  private static makeKey(extensionId: string, version: string): string {
    return `${extensionId}@${version}`;
  }

  /**
   * Registers a new extension artifact in Zoon Registry.
   */
  static registerArtifact(input: RegistryRecordInput): RegistryAdmissionResult {
    const registryKey = this.makeKey(input.extension_id, input.version);

    // 0. Constitutional Manifest Pre-Binding Defense Gate
    // Rejects any artifact attempting to pre-bind customer tenant_id or embed customer credentials in manifest
    const manifestStr0 = JSON.stringify(input.manifest_json || {});
    if (
      /"tenant_id"\s*:\s*"cmp-/i.test(manifestStr0) ||
      /"customer_credentials"/i.test(manifestStr0) ||
      /"tenant_binding"\s*:\s*"cmp-/i.test(manifestStr0)
    ) {
      return {
        admitted: false,
        status: 'DENIED',
        error_code: 'CONSTITUTIONAL_PREBINDING_DENIED',
        message: 'Constitutional Violation: Exported manifest contains pre-bound customer tenant or credentials. Customer authorization must occur exclusively via BD-CONNECT.',
      };
    }

    // 1. Check if version was previously REVOKED (Rollback to Revoked Artifact protection)
    if (this.revokedArtifacts.has(registryKey)) {
      return {
        admitted: false,
        status: 'DENIED',
        error_code: 'REVOKED_ARTIFACT_ROLLBACK_DENIED',
        message: `Admission Denied: Artifact version ${registryKey} was previously revoked and cannot be re-admitted or rolled back.`,
      };
    }

    // Calculate SHA-256 Digest of Artifact Payload
    const artifactSha256 = crypto.createHash('sha256').update(input.artifact_payload).digest('hex');

    // Calculate SHA-256 Digest of Manifest
    const manifestStr = JSON.stringify(input.manifest_json);
    const manifestDigest = crypto.createHash('sha256').update(manifestStr).digest('hex');

    // Calculate Capability Contract Digest (hash of capabilities array)
    const capabilitiesStr = JSON.stringify((input.manifest_json as any)?.capabilities || []);
    const contractDigest = crypto.createHash('sha256').update(capabilitiesStr).digest('hex');

    // 2. Check Artifact Immutability Rule (Same extension_id + Same version)
    const existing = this.registry.get(registryKey);
    if (existing) {
      if (existing.artifact_sha256 !== artifactSha256) {
        return {
          admitted: false,
          status: 'DENIED',
          error_code: 'ARTIFACT_IMMUTABILITY_VIOLATION',
          message: `Immutability Violation: Attempted to re-publish extension ${registryKey} with different artifact digest!`,
        };
      }
      // If already registered with exact same digest and active, return existing record
      return {
        admitted: true,
        status: 'ADMITTED_TO_REGISTRY',
        record: existing,
      };
    }

    // 3. Validate SemVer Pinning on Dependencies (No ranges ^ or ~ allowed)
    if (input.dependencies) {
      for (const dep of input.dependencies) {
        if (!/^\d+\.\d+\.\d+$/.test(dep.pinned_version)) {
          return {
            admitted: false,
            status: 'DENIED',
            error_code: 'UNPINNED_DEPENDENCY_DENIED',
            message: `Dependency Error: Extension dependency ${dep.extension_id} must use exact pinned version (no ^ or ~). Received: ${dep.pinned_version}`,
          };
        }
      }
    }

    // Create Immutable Record
    const record: RegistryRecord = {
      extension_id: input.extension_id,
      version: input.version,
      developer_id: input.developer_id,
      developer_key_id: input.developer_key_id,
      artifact_sha256: artifactSha256,
      manifest_digest: manifestDigest,
      capability_contract_digest: contractDigest,
      manifest_json: input.manifest_json,
      signature_hex: input.signature_hex,
      status: 'ACTIVE',
      registered_at: new Date().toISOString(),
      dependencies: input.dependencies || [],
    };

    this.registry.set(registryKey, record);

    return {
      admitted: true,
      status: 'ADMITTED_TO_REGISTRY',
      record,
    };
  }

  /**
   * Immediately revokes an artifact version in the Registry.
   */
  static revokeArtifactVersion(extensionId: string, version: string, reason: string): void {
    const key = this.makeKey(extensionId, version);
    const existing = this.registry.get(key);

    this.revokedArtifacts.add(key);

    if (existing) {
      existing.status = 'REVOKED';
      existing.revoked_at = new Date().toISOString();
      existing.revocation_reason = reason;
      this.registry.set(key, existing);
    }
  }

  /**
   * Get Registry Record for an artifact.
   */
  static getArtifactRecord(extensionId: string, version: string): RegistryRecord | undefined {
    return this.registry.get(this.makeKey(extensionId, version));
  }

  /**
   * Asserts that an extension cannot directly modify or tamper with the Registry store.
   */
  static assertExtensionCannotMutateRegistry(callerExtensionId: string): never {
    throw new Error(
      `[Registry Security Violation 🚨] Extension ${callerExtensionId} attempted direct registry mutation. Core owns Registry Store!`
    );
  }

  /**
   * Reset store (for unit tests).
   */
  static resetForTesting(): void {
    this.registry.clear();
    this.revokedArtifacts.clear();
  }
}
