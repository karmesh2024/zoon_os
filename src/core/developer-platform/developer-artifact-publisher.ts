/**
 * Zoon Enterprise AI OS v3.2 — Phase I2
 * Developer Studio Artifact Signing & Sovereign Publishing Pipeline
 *
 * File Path: src/core/developer-platform/developer-artifact-publisher.ts
 */

import {
  ArtifactRegistryContract,
  ArtifactRegistryRecord,
  DistributionChannel,
} from '../mother-core/sovereign-distribution-runtime-contract';
import { MotherCoreSovereignStore } from '../mother-core/sovereign-repository-service';
import { RealCryptoEngine, Ed25519KeyPair } from '../security/real-crypto-engine';

export interface DeveloperPublishRequest {
  developerId: string;
  artifactId: string;
  version: string;
  manifestCapabilities: string[];
  requiredRuntimeVersion: string;
  compatibleConnectors: string[];
  requiredEntitlements: string[];
  distributionChannel: DistributionChannel;
  workspacePayload: {
    agents: any[];
    workflows: any[];
    swarms: any[];
    skills: any[];
    tools: any[];
  };
  developerKeyPair: Ed25519KeyPair;
}

export interface DeveloperPublishResult {
  success: boolean;
  artifactRecord: ArtifactRegistryRecord;
  publishedAt: string;
  sha256Checksum: string;
}

export class DeveloperArtifactPublisher {
  public static publishArtifact(req: DeveloperPublishRequest): DeveloperPublishResult {
    if (!req.developerId || !req.artifactId || !req.version) {
      throw new Error('DEVELOPER_PUBLISH_DENIED: developerId, artifactId, and version are required.');
    }

    // 1. Bundle workspace payload into buffer
    const jsonString = JSON.stringify(req.workspacePayload);
    const packageBuffer = Buffer.from(jsonString, 'utf8');

    // 2. Register artifact via Sovereign Artifact Registry Contract
    const record = ArtifactRegistryContract.registerArtifact({
      artifactId: req.artifactId,
      developerId: req.developerId,
      version: req.version,
      packageBuffer,
      manifestCapabilities: req.manifestCapabilities,
      requiredRuntimeVersion: req.requiredRuntimeVersion,
      compatibleConnectors: req.compatibleConnectors,
      requiredEntitlements: req.requiredEntitlements,
      distributionChannel: req.distributionChannel,
      developerKeyPair: req.developerKeyPair,
    });

    // 3. Persist in Mother Core Sovereign Store
    MotherCoreSovereignStore.saveArtifactRegistryRecord(record);

    return {
      success: true,
      artifactRecord: record,
      publishedAt: record.publishedAt,
      sha256Checksum: record.sha256Checksum,
    };
  }
}
