/**
 * Zoon Enterprise AI OS v3.2 — Phase J1
 * Zoon OS Master Lifecycle Engine & Model Gateway Abstraction Contract
 *
 * File Path: src/core/mother-core/zoon-master-lifecycle-engine.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE:
 * "A Zoon contract is not commercially real until it survives the complete end-to-end
 * master lifecycle: Developer Licensing ➔ IP Engineering ➔ Signed Packaging ➔
 * Mother Core Registry ➔ Marketplace Entitlement ➔ Customer Binding ➔
 * Offline Client Runtime Execution ➔ Zero-PII Telemetry ➔ Revocation & Settlement."
 */

import crypto from 'crypto';
import { RealCryptoEngine, Ed25519KeyPair } from '../security/real-crypto-engine';
import {
  ArtifactRegistryContract,
  ArtifactRegistryRecord,
  SignedClientEntitlementContract,
  ClientEntitlementToken,
  RevocationGraceContract,
  ZeroCustomerDataBoundaryContract,
  ProductDistributionDeploymentContract,
  ProductDeploymentBinding,
  DistributionChannel,
  CommercialState,
  SecurityState,
} from './sovereign-distribution-runtime-contract';
import { DeveloperArtifactPublisher, DeveloperPublishRequest } from '../developer-platform/developer-artifact-publisher';
import { ClientRuntimeHostEngine, HostExecutionOutcome } from './client-runtime-host-engine';
import { MotherCoreSovereignStore } from './sovereign-repository-service';
import {
  DeviceRegistrationContract,
  RegisteredDeviceRecord,
  DesktopEntitlementContract,
} from './zoon-desktop-productization-contract';

// ============================================================================
// 1. LIFECYCLE STAGE STATUS
// ============================================================================

export type MasterLifecycleStage =
  | 'DEVELOPER_ONBOARDED'
  | 'PACKAGE_SIGNED'
  | 'MOTHER_CORE_REGISTERED'
  | 'CUSTOMER_ENTITLED'
  | 'DEVICE_REGISTERED'
  | 'RUNTIME_EXECUTED'
  | 'TELEMETRY_SYNCED'
  | 'SETTLEMENT_RECORDED';

export interface MasterLifecycleTrace {
  traceId: string;
  developerId: string;
  artifactId: string;
  version: string;
  tenantId: string;
  stagesCompleted: MasterLifecycleStage[];
  currentStage: MasterLifecycleStage;
  startedAt: string;
  completedAt?: string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
}

// ============================================================================
// 2. DEVELOPER ACCOUNT TYPE (Individual / Freelancer / Startup / Enterprise)
// ============================================================================

export type DeveloperAccountType = 'INDIVIDUAL' | 'FREELANCER' | 'STARTUP' | 'ENTERPRISE_DEV_COMPANY';

export interface DeveloperOnboardingRecord {
  developerId: string;
  accountType: DeveloperAccountType;
  displayName: string;
  licenseId: string;
  licenseState: CommercialState;
  securityState: SecurityState;
  deviceIdHash: string;
  onboardedAt: string;
}

// ============================================================================
// 3. COMMERCIAL SETTLEMENT RECORD
// ============================================================================

export interface CommercialSettlementRecord {
  settlementId: string;
  developerId: string;
  tenantId: string;
  artifactId: string;
  version: string;
  totalRevenue: number;
  developerShare: number; // 80%
  motherCoreShare: number; // 20%
  currency: string;
  periodStart: string;
  periodEnd: string;
  settledAt: string;
}

// ============================================================================
// 4. ZOON MASTER LIFECYCLE ENGINE
// ============================================================================

export class ZoonMasterLifecycleEngine {
  private static traces: Map<string, MasterLifecycleTrace> = new Map();
  private static developerRecords: Map<string, DeveloperOnboardingRecord> = new Map();
  private static settlements: CommercialSettlementRecord[] = [];

  // ─── Stage 1: Developer Onboarding ───────────────────────────────────────

  public static onboardDeveloper(
    developerId: string,
    accountType: DeveloperAccountType,
    displayName: string,
    deviceId: string
  ): DeveloperOnboardingRecord {
    const licenseId = `lic_dev_${crypto.randomBytes(6).toString('hex')}`;
    const deviceIdHash = RealCryptoEngine.hashSha256(deviceId);

    const record: DeveloperOnboardingRecord = {
      developerId,
      accountType,
      displayName,
      licenseId,
      licenseState: 'ACTIVE',
      securityState: 'CLEARED',
      deviceIdHash,
      onboardedAt: new Date().toISOString(),
    };

    this.developerRecords.set(developerId, record);
    DeviceRegistrationContract.registerDevice(deviceId, developerId, 'DEVELOPER_DESKTOP', '3.2.0');
    return record;
  }

  public static getDeveloper(developerId: string): DeveloperOnboardingRecord | undefined {
    return this.developerRecords.get(developerId);
  }

  // ─── Stage 2 + 3: Sign Package & Register in Mother Core ─────────────────

  public static signAndRegisterPackage(
    _publishReq: DeveloperPublishRequest
  ): ArtifactRegistryRecord {
    // The legacy publisher accepts caller-controlled key material and does not
    // bind a V1 certification statement to the artifact digest. Do not register.
    throw new Error("MOTHER_CORE_V1_ARTIFACT_CERTIFICATION_REQUIRED");
  }

  // ─── Stage 4: Issue Customer Entitlement & Bind Deployment ───────────────

  public static entitleCustomer(
    tenantId: string,
    productId: string,
    artifactId: string,
    version: string,
    deploymentNodeId: string,
    grantedCapabilities: string[],
    offlineGracePeriodHours: number,
    validDays: number,
    distributionChannel: DistributionChannel,
    motherCoreKeyPair: Ed25519KeyPair
  ): { token: ClientEntitlementToken; binding: ProductDeploymentBinding } {
    const token = SignedClientEntitlementContract.issueEntitlementToken({
      tenantId,
      productId,
      grantedCapabilities,
      maxConcurrentSwarms: 10,
      offlineGracePeriodHours,
      commercialState: 'ACTIVE',
      securityState: 'CLEARED',
      validDays,
      motherCoreKeyPair,
    });

    MotherCoreSovereignStore.saveClientEntitlementToken(token);
    DesktopEntitlementContract.saveEncryptedToken(token);

    const binding = ProductDistributionDeploymentContract.bindProductDeployment(
      productId, artifactId, version, tenantId, deploymentNodeId, [distributionChannel]
    );
    MotherCoreSovereignStore.saveProductDeploymentBinding(binding);

    return { token, binding };
  }

  // ─── Stage 5: Offline Runtime Execution ──────────────────────────────────

  public static executeOffline(
    tenantId: string,
    artifactId: string,
    version: string,
    packageBuffer: Buffer,
    token: ClientEntitlementToken,
    requestedCapabilities: string[]
  ): HostExecutionOutcome {
    const outcome = ClientRuntimeHostEngine.executeClientTask({
      tenantId,
      artifactId,
      artifactVersion: version,
      packageBuffer,
      entitlementToken: token,
      requestedCapabilities,
      localIntegrity: {
        runtimeBuildHash: `hash_rt_v3.2_official`,
        secureConfigurationHash: `hash_cfg_locked`,
        artifactIntegrity: true,
        trustedRuntimeVersion: '3.2.0',
      },
      currentClientTime: new Date().toISOString(),
      isOnlineConnected: false,
    });
    return outcome;
  }

  // ─── Stage 6: Settlement ──────────────────────────────────────────────────

  public static recordSettlement(
    developerId: string,
    tenantId: string,
    artifactId: string,
    version: string,
    totalRevenue: number,
    currency: string = 'USD'
  ): CommercialSettlementRecord {
    const settlementId = `sett_${crypto.randomBytes(6).toString('hex')}`;
    const developerShare = Math.round(totalRevenue * 0.8 * 100) / 100; // 80%
    const motherCoreShare = Math.round(totalRevenue * 0.2 * 100) / 100; // 20%

    const settlement: CommercialSettlementRecord = {
      settlementId,
      developerId,
      tenantId,
      artifactId,
      version,
      totalRevenue,
      developerShare,
      motherCoreShare,
      currency,
      periodStart: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
      periodEnd: new Date().toISOString(),
      settledAt: new Date().toISOString(),
    };

    this.settlements.push(settlement);
    return settlement;
  }

  public static getSettlements(): CommercialSettlementRecord[] {
    return [...this.settlements];
  }

  // ─── Full Master Lifecycle Trace ──────────────────────────────────────────

  public static traceLifecycle(
    developerId: string,
    artifactId: string,
    version: string,
    tenantId: string,
    stagesCompleted: MasterLifecycleStage[]
  ): MasterLifecycleTrace {
    const traceId = `trace_${crypto.randomBytes(6).toString('hex')}`;
    const trace: MasterLifecycleTrace = {
      traceId,
      developerId,
      artifactId,
      version,
      tenantId,
      stagesCompleted,
      currentStage: stagesCompleted[stagesCompleted.length - 1],
      startedAt: new Date().toISOString(),
      status: stagesCompleted.length === 8 ? 'COMPLETED' : 'IN_PROGRESS',
    };
    if (trace.status === 'COMPLETED') {
      trace.completedAt = new Date().toISOString();
    }
    this.traces.set(traceId, trace);
    return trace;
  }

  // ─── Reset (for test isolation) ───────────────────────────────────────────

  public static resetAll(): void {
    this.traces.clear();
    this.developerRecords.clear();
    this.settlements.length = 0;
  }
}

// ============================================================================
// 5. MODEL GATEWAY ABSTRACTION CONTRACT
// ============================================================================

export type ModelProviderType =
  | 'OPENAI'
  | 'ANTHROPIC'
  | 'GOOGLE'
  | 'GROQ'
  | 'LOCAL_OLLAMA'
  | 'FUTURE_ZOON_MODEL';

export interface ModelProviderEndpoint {
  providerId: string;
  providerType: ModelProviderType;
  modelName: string;
  apiEndpoint: string;
  credentialVaultRef: string; // Vault reference ONLY — never raw API key
  maxTokensPerRequest: number;
  costPerMillionTokens: number;
  isActive: boolean;
}

export interface ModelPolicy {
  policyId: string;
  preferredProvider: ModelProviderType;
  fallbackProviders: ModelProviderType[];
  maxCostPerRequest: number;
  securityLevel: 'STANDARD' | 'STRICT' | 'SOVEREIGN';
  piiFilterEnabled: boolean;
  contextRetentionAllowed: boolean;
}

export interface ModelRoutingDecision {
  selectedProvider: ModelProviderType;
  selectedModelName: string;
  policyApplied: string;
  estimatedCostTokens: number;
  routedAt: string;
}

export interface ModelUsageMeteringEvent {
  sessionId: string;
  tenantIdHash: string;
  artifactId: string;
  providerType: ModelProviderType;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
  auditedAt: string;
  // NOTE: NO rawPrompt, NO responseContent — Zero-PII!
}

export class ModelGatewayAbstractionContract {
  private static providers: Map<string, ModelProviderEndpoint> = new Map();
  private static policies: Map<string, ModelPolicy> = new Map();
  private static meteringEvents: ModelUsageMeteringEvent[] = [];

  public static registerProvider(endpoint: ModelProviderEndpoint): void {
    if (endpoint.credentialVaultRef.startsWith('sk-') || endpoint.credentialVaultRef.startsWith('Bearer ')) {
      throw new Error('SECURITY_VIOLATION: Raw API key detected. Use Vault reference only!');
    }
    this.providers.set(endpoint.providerId, endpoint);
  }

  public static registerPolicy(policy: ModelPolicy): void {
    this.policies.set(policy.policyId, policy);
  }

  public static routeRequest(policyId: string): ModelRoutingDecision {
    const policy = this.policies.get(policyId);
    if (!policy) {
      throw new Error(`MODEL_GATEWAY_ERROR: Policy [${policyId}] not found.`);
    }

    const preferredProviders = [policy.preferredProvider, ...policy.fallbackProviders];
    const activeProvider = [...this.providers.values()].find(
      p => preferredProviders.includes(p.providerType) && p.isActive
    );

    if (!activeProvider) {
      throw new Error('MODEL_GATEWAY_ERROR: No active provider available for the specified policy.');
    }

    return {
      selectedProvider: activeProvider.providerType,
      selectedModelName: activeProvider.modelName,
      policyApplied: policyId,
      estimatedCostTokens: activeProvider.costPerMillionTokens,
      routedAt: new Date().toISOString(),
    };
  }

  public static meterUsage(event: ModelUsageMeteringEvent): void {
    // Assert NO prompt content or response content
    if ((event as any).rawPrompt || (event as any).responseContent) {
      throw new Error('ZERO_PII_VIOLATION: Model metering cannot contain rawPrompt or responseContent.');
    }
    this.meteringEvents.push(event);
  }

  public static getMeteringEvents(): ModelUsageMeteringEvent[] {
    return [...this.meteringEvents];
  }

  public static clearAll(): void {
    this.providers.clear();
    this.policies.clear();
    this.meteringEvents.length = 0;
  }
}
