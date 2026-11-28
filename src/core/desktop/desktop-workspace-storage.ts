/**
 * Zoon Enterprise AI OS v3.2 — Phase D2: Desktop Workspace Storage Engine
 *
 * File: src/core/desktop/desktop-workspace-storage.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE (LOCAL SOVEREIGNTY):
 * - Developer Workspace projects (Agents, Workflows, Swarms, Skills, Tools) are stored LOCALLY.
 * - Project drafts and source assets MUST NOT be uploaded to Mother Core automatically.
 * - All local project files are AES-256-GCM encrypted using device-local derived keys.
 * - BYOK credentials (API Keys) are handled via local SecretVaultEngine only.
 */

import crypto from 'node:crypto';
import { z } from 'zod';
import { RealCryptoEngine } from '../security/real-crypto-engine';
import { SecretVaultEngine } from '../security/secret-vault-engine';
import { DesktopConstitutionalViolationError } from './desktop-constitutional-contract';
import { DeviceIdentityEngine } from './device-identity-engine';

// ============================================================================
// 1. WORKSPACE ASSET SCHEMAS & TYPES
// ============================================================================

export const LocalAgentDraftSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  role: z.string().min(1),
  system_prompt: z.string().min(1),
  model_provider: z.string().default('openai'),
  model_name: z.string().default('gpt-4o'),
  skills: z.array(z.string()).default([]),
  tools: z.array(z.string()).default([]),
  temperature: z.number().min(0).max(2).default(0.7),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  version: z.string().default('1.0.0'),
}).strict();

export type LocalAgentDraft = z.infer<typeof LocalAgentDraftSchema>;

export const LocalWorkflowDraftSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  steps: z.array(z.object({
    step_id: z.string(),
    agent_id: z.string(),
    action: z.string(),
    inputs: z.record(z.string(), z.unknown()),
  })),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  version: z.string().default('1.0.0'),
}).strict();

export type LocalWorkflowDraft = z.infer<typeof LocalWorkflowDraftSchema>;

export const LocalSwarmDraftSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  orchestrator_agent_id: z.string(),
  worker_agent_ids: z.array(z.string()),
  max_parallel_execution: z.number().int().positive().default(5),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  version: z.string().default('1.0.0'),
}).strict();

export type LocalSwarmDraft = z.infer<typeof LocalSwarmDraftSchema>;

export interface DesktopWorkspaceProject {
  project_id: string;
  name: string;
  description: string;
  owner_id: string;
  device_id_hash: string;
  agents: LocalAgentDraft[];
  workflows: LocalWorkflowDraft[];
  swarms: LocalSwarmDraft[];
  skills: Array<{ id: string; name: string; code: string }>;
  tools: Array<{ id: string; name: string; handler_id: string }>;
  byok_vault_keys: string[]; // Key identifiers in SecretVaultEngine
  created_at: string;
  updated_at: string;
}

// ============================================================================
// 2. DESKTOP WORKSPACE STORAGE ENGINE
// ============================================================================

export class DesktopWorkspaceStorageEngine {
  /** Encrypted in-memory store representing local disk persistence */
  private static localProjects: Map<string, string> = new Map();

  /** Derive local AES-256-GCM encryption key from device hardware salt */
  private static getLocalMasterKey(device_id: string): string {
    const device = DeviceIdentityEngine.getDeviceById(device_id);
    return RealCryptoEngine.hashSha256(`zoon_local_workspace_key_${device.device_id_hash}_v3.2`).substring(0, 64);
  }

  // ── 2.1 Project Initialization & Save ───────────────────────────────────

  /**
   * Creates or updates a local developer project.
   * Encrypts contents using device-local key.
   */
  public static saveProject(device_id: string, project: DesktopWorkspaceProject): {
    project_id: string;
    encrypted_bytes: number;
    saved_at: string;
  } {
    const device = DeviceIdentityEngine.getDeviceById(device_id);

    // Constitutional boundary assertion: ensure project belongs to device owner
    if (project.owner_id !== device.owner_id) {
      throw new DesktopConstitutionalViolationError(
        'CROSS_TENANT_VIOLATION',
        `Cannot save project owned by [${project.owner_id}] on device registered to [${device.owner_id}].`
      );
    }

    project.device_id_hash = device.device_id_hash;
    project.updated_at = new Date().toISOString();

    const masterKey = this.getLocalMasterKey(device_id);
    const jsonPayload = JSON.stringify(project);

    // Encrypt payload AES-256-GCM
    const encrypted = RealCryptoEngine.encryptAes256Gcm(jsonPayload, masterKey);
    const storedBlob = JSON.stringify(encrypted);

    this.localProjects.set(project.project_id, storedBlob);

    return {
      project_id: project.project_id,
      encrypted_bytes: storedBlob.length,
      saved_at: project.updated_at,
    };
  }

  // ── 2.2 Project Retrieval & Decryption ────────────────────────────────────

  /**
   * Retrieves and decrypts a local project.
   */
  public static getProject(device_id: string, project_id: string): DesktopWorkspaceProject {
    const device = DeviceIdentityEngine.getDeviceById(device_id);
    const storedBlob = this.localProjects.get(project_id);

    if (!storedBlob) {
      throw new Error(`PROJECT_NOT_FOUND: Local project [${project_id}] does not exist.`);
    }

    const masterKey = this.getLocalMasterKey(device_id);
    const encrypted = JSON.parse(storedBlob);

    try {
      const decryptedJson = RealCryptoEngine.decryptAes256Gcm(encrypted, masterKey);
      const project: DesktopWorkspaceProject = JSON.parse(decryptedJson);

      // Verify owner match
      if (project.owner_id !== device.owner_id) {
        throw new DesktopConstitutionalViolationError(
          'CROSS_TENANT_VIOLATION',
          `Decrypted project belongs to owner [${project.owner_id}], not requesting device owner.`
        );
      }

      return project;
    } catch (err: unknown) {
      if (err instanceof DesktopConstitutionalViolationError) throw err;
      throw new Error(`DECRYPTION_FAILED: Failed to decrypt local project [${project_id}]. Possible key mismatch.`);
    }
  }

  // ── 2.3 BYOK Key Management ──────────────────────────────────────────────

  /**
   * Stores a BYOK API key safely into SecretVaultEngine.
   * Key NEVER leaves the developer desktop.
   */
  public static storeBYOKSecret(device_id: string, provider: string, apiKey: string): string {
    const device = DeviceIdentityEngine.getDeviceById(device_id);
    const secretId = `byok_${provider}_${device.device_id_hash.substring(0, 12)}`;

    SecretVaultEngine.storeSecret({
      secretId,
      ownerType: 'DEVELOPER_BYOK',
      ownerId: device.owner_id,
      tenantId: device.owner_id,
      secretLabel: `BYOK ${provider} key`,
      rawSecret: apiKey,
    });

    return secretId;
  }

  /**
   * Retrieves a BYOK secret from SecretVaultEngine.
   */
  public static getBYOKSecret(device_id: string, provider: string): string | undefined {
    const device = DeviceIdentityEngine.getDeviceById(device_id);
    const secretId = `byok_${provider}_${device.device_id_hash.substring(0, 12)}`;
    if (!SecretVaultEngine.hasSecret(secretId)) return undefined;
    return SecretVaultEngine.transientDecryptSecret(secretId);
  }

  // ── 2.4 Project Management ──────────────────────────────────────────────

  public static listLocalProjects(device_id: string): Array<{
    project_id: string;
    name: string;
    agent_count: number;
    workflow_count: number;
    updated_at: string;
  }> {
    const summaries: Array<{
      project_id: string;
      name: string;
      agent_count: number;
      workflow_count: number;
      updated_at: string;
    }> = [];

    for (const project_id of this.localProjects.keys()) {
      try {
        const project = this.getProject(device_id, project_id);
        summaries.push({
          project_id: project.project_id,
          name: project.name,
          agent_count: project.agents.length,
          workflow_count: project.workflows.length,
          updated_at: project.updated_at,
        });
      } catch {
        // Skip projects not owned by this device
      }
    }

    return summaries;
  }

  public static deleteProject(device_id: string, project_id: string): void {
    // Verify ownership before delete
    this.getProject(device_id, project_id);
    this.localProjects.delete(project_id);
  }

  public static clearAll(): void {
    this.localProjects.clear();
  }
}
