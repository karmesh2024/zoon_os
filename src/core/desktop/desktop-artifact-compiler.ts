/**
 * Zoon Enterprise AI OS v3.2 — Phase D2: Desktop Artifact Package Compiler & Signing Engine
 *
 * File: src/core/desktop/desktop-artifact-compiler.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE:
 * - Compiles local developer projects into signed Zoon Artifact Packages (.zoon).
 * - Package signing uses RFC 8032 compliant Ed25519 keypair.
 * - Export is strictly guarded by MotherCoreAuthBridge entitlement gate (`artifact_export` / `enterprise_export`).
 * - Write operations are BLOCKED if offline grace period has expired or device is in REVOKED_LOCKDOWN.
 */

import crypto from 'node:crypto';
import { z } from 'zod';
import { RealCryptoEngine, Ed25519KeyPair } from '../security/real-crypto-engine';
import { MotherCoreAuthBridge } from './mother-core-auth-bridge';
import { DesktopWorkspaceStorageEngine, DesktopWorkspaceProject } from './desktop-workspace-storage';
import { DesktopConstitutionalViolationError } from './desktop-constitutional-contract';

// ============================================================================
// 1. ARTIFACT PACKAGE SCHEMAS & TYPES
// ============================================================================

export const ZoonArtifactManifestSchema = z.object({
  artifact_id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1),
  developer_id: z.string().min(1),
  device_id_hash: z.string().min(1),
  created_at: z.string().datetime(),
  content_sha256: z.string().length(64),
  manifest_capabilities: z.array(z.string()),
  required_runtime_version: z.string().default('>=3.2.0'),
  signature: z.string().min(1),
  developer_public_key_pem: z.string().min(1),
}).strict();

export type ZoonArtifactManifest = z.infer<typeof ZoonArtifactManifestSchema>;

export interface CompiledZoonPackage {
  package_id: string;
  manifest: ZoonArtifactManifest;
  workspace_payload_json: string;
  compiled_at: string;
  package_checksum: string;
  signature_verified: boolean;
}

// ============================================================================
// 2. DESKTOP ARTIFACT COMPILER
// ============================================================================

export class DesktopArtifactCompiler {

  /**
   * Compiles a local project into a signed Zoon Artifact Package.
   */
  public static compileAndSignPackage(params: {
    device_id: string;
    project_id: string;
    artifact_name: string;
    version: string;
    developerKeyPair: Ed25519KeyPair;
    exportType?: 'STANDARD' | 'ENTERPRISE';
  }): CompiledZoonPackage {
    // 1. Authorize capability via MotherCoreAuthBridge
    const requiredCapability = params.exportType === 'ENTERPRISE' ? 'enterprise_export' : 'artifact_export';

    const decision = MotherCoreAuthBridge.evaluateCapabilityAccess({
      device_id: params.device_id,
      capability: requiredCapability,
      isWriteOperation: true, // Export is a write operation
    });

    if (!decision.allowed) {
      throw new DesktopConstitutionalViolationError(
        'BOUNDARY_VIOLATION',
        `Artifact export denied: ${decision.reason}`
      );
    }

    // 2. Load local project
    const project = DesktopWorkspaceStorageEngine.getProject(params.device_id, params.project_id);

    // 3. Prepare workspace payload & compute content SHA-256
    const workspacePayload = {
      agents: project.agents,
      workflows: project.workflows,
      swarms: project.swarms,
      skills: project.skills,
      tools: project.tools,
    };

    const workspace_payload_json = JSON.stringify(workspacePayload);
    const content_sha256 = RealCryptoEngine.hashSha256(workspace_payload_json);

    const artifact_id = `art_${RealCryptoEngine.hashSha256(project.name + params.version).substring(0, 24)}`;
    const created_at = new Date().toISOString();

    // 4. Construct manifest payload for Ed25519 signing (RFC 8032)
    const manifestPayloadToSign = `${artifact_id}:${params.artifact_name}:${params.version}:${project.owner_id}:${content_sha256}:${created_at}`;

    const { signatureHex } = RealCryptoEngine.signEd25519(
      manifestPayloadToSign,
      params.developerKeyPair.private_key_pem
    );

    // Extract manifest capabilities
    const manifest_capabilities = [
      ...new Set([
        ...project.agents.map((a) => `agent:${a.name}`),
        ...project.workflows.map((w) => `workflow:${w.name}`),
      ]),
    ];

    const manifest: ZoonArtifactManifest = {
      artifact_id,
      name: params.artifact_name,
      version: params.version,
      developer_id: project.owner_id,
      device_id_hash: project.device_id_hash,
      created_at,
      content_sha256,
      manifest_capabilities,
      required_runtime_version: '>=3.2.0',
      signature: signatureHex,
      developer_public_key_pem: params.developerKeyPair.public_key_pem,
    };

    // 5. Self-verify Ed25519 signature
    const signature_verified = RealCryptoEngine.verifyEd25519(
      manifestPayloadToSign,
      signatureHex,
      params.developerKeyPair.public_key_pem
    );

    const package_checksum = RealCryptoEngine.hashSha256(manifestPayloadToSign + signatureHex);

    return {
      package_id: `pkg_${crypto.randomUUID().replace(/-/g, '')}`,
      manifest,
      workspace_payload_json,
      compiled_at: created_at,
      package_checksum,
      signature_verified,
    };
  }

  /**
   * Verifies an exported Zoon Artifact Package using developer's public key.
   */
  public static verifyPackageSignature(pkg: CompiledZoonPackage): boolean {
    const { manifest } = pkg;
    const manifestPayloadToSign = `${manifest.artifact_id}:${manifest.name}:${manifest.version}:${manifest.developer_id}:${manifest.content_sha256}:${manifest.created_at}`;

    return RealCryptoEngine.verifyEd25519(
      manifestPayloadToSign,
      manifest.signature,
      manifest.developer_public_key_pem
    );
  }
}
