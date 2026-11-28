/**
 * Zoon OS — Persistent Draft Service & Canonical Hashing Engine (Constitutional Hardening)
 * 📁 src/core/orchestration/persistent-draft-service.ts
 *
 * Implements the lifecycle for Swarm templates and drafts:
 * + New Swarm -> Create SwarmTemplate -> Create SwarmTemplateVersion (status = DRAFT)
 * Handles deterministic canonical serialization and SHA-256 canonical hash generation.
 * Follows the layered architecture:
 * UI -> PersistentDraftService -> OrchestrationRepository -> Core Persistence Boundary -> PostgreSQL / Supabase
 */

import crypto from 'crypto';
import { SwarmDefinition, validateSwarmGraph } from './swarm-validator';

export interface SwarmTemplateRecord {
  id: string;
  projectId: string;
  name: string;
  status: 'DRAFT' | 'CONFIGURED' | 'VALIDATED' | 'VERSIONED' | 'TESTED' | 'EXPORTED' | 'CERTIFIED' | 'PUBLISHED' | 'REVOKED';
  currentVersionId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface SwarmTemplateVersionRecord {
  id: string;
  swarmTemplateId: string;
  version: string;
  definitionJsonb: SwarmDefinition;
  definitionHash: string;
  schemaVersion: string;
  status: 'DRAFT' | 'VALIDATED' | 'VERSIONED' | 'CERTIFIED' | 'REVOKED';
  createdBy: string;
  createdAt: string;
  revokedAt?: string | null;
}

/**
 * Deterministically normalizes and computes the SHA-256 canonical hash of a definition payload.
 * 1. Removes transient UI state and volatile runtime properties.
 * 2. Recursively sorts dictionary keys.
 * 3. Serializes to UTF-8 bytes.
 * 4. Hashes using SHA-256.
 */
export function computeCanonicalHash(definition: Record<string, any>): string {
  function normalize(obj: any): any {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }
    if (Array.isArray(obj)) {
      return obj.map(normalize);
    }
    const sortedKeys = Object.keys(obj)
      .filter((k) => !['selected', 'dragging', 'position', 'viewport', '__ui_transient'].includes(k))
      .sort();

    const normalizedObj: Record<string, any> = {};
    for (const key of sortedKeys) {
      normalizedObj[key] = normalize(obj[key]);
    }
    return normalizedObj;
  }

  const normalizedPayload = normalize(definition);
  const jsonString = JSON.stringify(normalizedPayload);
  return crypto.createHash('sha256').update(jsonString, 'utf8').digest('hex');
}

/**
 * In-memory Mock Orchestration Repository for Zoon Core Persistence Boundary.
 * Connects to PostgreSQL / Supabase in production environment.
 */
export class OrchestrationRepository {
  private static templates = new Map<string, SwarmTemplateRecord>();
  private static versions = new Map<string, SwarmTemplateVersionRecord>();

  static async saveTemplate(template: SwarmTemplateRecord): Promise<SwarmTemplateRecord> {
    this.templates.set(template.id, { ...template, updatedAt: new Date().toISOString() });
    return this.templates.get(template.id)!;
  }

  static async saveVersion(version: SwarmTemplateVersionRecord): Promise<SwarmTemplateVersionRecord> {
    this.versions.set(version.id, { ...version });
    return this.versions.get(version.id)!;
  }

  static async getTemplate(id: string): Promise<SwarmTemplateRecord | null> {
    return this.templates.get(id) || null;
  }

  static async getVersion(id: string): Promise<SwarmTemplateVersionRecord | null> {
    return this.versions.get(id) || null;
  }
}

/**
 * High-level Persistent Draft Service.
 * Used by UI projections (WorkspaceSwarmStudio) to interact with DB draft lifecycle cleanly.
 */
export class PersistentDraftService {
  /**
   * Creates a brand new Swarm Template + Draft Version in persistent storage.
   */
  static async createNewSwarmDraft(
    projectId: string,
    name: string,
    createdBy: string,
    initialDefinition?: Partial<SwarmDefinition>
  ): Promise<{ template: SwarmTemplateRecord; version: SwarmTemplateVersionRecord }> {
    const templateId = `st_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const versionId = `stv_${Date.now()}_1`;

    const defaultDefinition: SwarmDefinition = {
      id: templateId,
      name,
      version: '0.1.0-draft',
      collaborationModel: 'SWARM',
      nonConvergencePolicy: 'FAIL_SAFE',
      graphNodes: [
        {
          id: 'coord_main',
          type: 'coordinator',
          label: 'منسق السرب الرئيسي',
          config: { requiredRole: 'Swarm Lead' },
        },
        {
          id: 'res_terminal',
          type: 'result',
          label: 'نتيجة السرب النهائية',
          config: {
            result_schema_ref: 'swarm-output-default',
            result_schema_version: '1.0.0',
          },
        },
      ],
      graphEdges: [],
      limits: {
        maxActiveAgents: 4,
        maxFanOut: 4,
        maxDelegations: 10,
        maxIterations: 5,
        subSwarmDepth: 1,
      },
      ...initialDefinition,
    };

    const definitionHash = computeCanonicalHash(defaultDefinition);

    const templateRecord: SwarmTemplateRecord = {
      id: templateId,
      projectId,
      name,
      status: 'DRAFT',
      currentVersionId: versionId,
      createdBy,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const versionRecord: SwarmTemplateVersionRecord = {
      id: versionId,
      swarmTemplateId: templateId,
      version: '0.1.0-draft',
      definitionJsonb: defaultDefinition,
      definitionHash,
      schemaVersion: '2026.1',
      status: 'DRAFT',
      createdBy,
      createdAt: new Date().toISOString(),
    };

    // Delegate persistence through OrchestrationRepository
    await OrchestrationRepository.saveTemplate(templateRecord);
    await OrchestrationRepository.saveVersion(versionRecord);

    return { template: templateRecord, version: versionRecord };
  }

  /**
   * Autosaves draft modifications and updates the canonical SHA-256 hash.
   */
  static async autosaveDraft(
    versionId: string,
    updatedDefinition: SwarmDefinition
  ): Promise<SwarmTemplateVersionRecord> {
    const existingVersion = await OrchestrationRepository.getVersion(versionId);
    if (!existingVersion) {
      throw new Error(`Draft version ${versionId} not found in persistent repository.`);
    }

    if (existingVersion.status !== 'DRAFT') {
      throw new Error(`Cannot autosave version ${versionId} as it is in status '${existingVersion.status}'. Immutable versions cannot be mutated.`);
    }

    const newHash = computeCanonicalHash(updatedDefinition);

    const updatedVersionRecord: SwarmTemplateVersionRecord = {
      ...existingVersion,
      definitionJsonb: updatedDefinition,
      definitionHash: newHash,
    };

    await OrchestrationRepository.saveVersion(updatedVersionRecord);
    return updatedVersionRecord;
  }
}
