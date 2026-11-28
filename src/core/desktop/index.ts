/**
 * Zoon Enterprise AI OS v3.2 — Phase D0: Desktop Layer Public API
 *
 * File: src/core/desktop/index.ts
 *
 * Central export for all Desktop Constitutional contracts.
 * Import from this file only — do not import individual files directly.
 */

// Constitutional Contract (Principles + Boundaries + Capability Gate)
export {
  DESKTOP_CONSTITUTIONAL_MANDATE,
  OFFLINE_FIRST_CONSTITUTION,
  DESKTOP_DATA_BOUNDARY,
  DESKTOP_CAPABILITY_SEPARATION,
  DesktopConstitutionalContract,
  DesktopConstitutionalViolationError,
  DesktopLicenseSchema,
  DesktopEntitlementTokenSchema,
  ArtifactRevocationNoticeSchema,
  ZoonProductChannelSchema,
  ZoonProductIdentitySchema,
  ZoonModelProviderContractSchema,
  DEVELOPER_STARTER_ENTITLEMENTS,
  DEVELOPER_PROFESSIONAL_ENTITLEMENTS,
  DEVELOPER_ENTERPRISE_ENTITLEMENTS,
} from './desktop-constitutional-contract';

export type {
  DesktopApplicationType,
  DesktopTrustState,
  DesktopOfflineMode,
  DesktopLicensePlan,
  DesktopLicenseType,
  DesktopLicense,
  DesktopEntitlementToken,
  ArtifactRevocationReason,
  ArtifactRevocationNotice,
  ZoonProductChannel,
  ZoonProductIdentity,
  ZoonModelProviderContract,
  DeveloperDesktopEntitlementMatrix,
  BusinessDesktopEntitlementMatrix,
  DesktopViolationCode,
  OfflineEntitlementPolicy,
} from './desktop-constitutional-contract';

// Device Identity Engine
export {
  DeviceIdentityEngine,
} from './device-identity-engine';

export type {
  DeviceIdentityRecord,
  DeviceRegistrationRequest,
  DeviceHeartbeatPayload,
  MotherCoreHeartbeatResponse,
} from './device-identity-engine';

// Entitlement Cache Engine
export {
  DesktopEntitlementCacheEngine,
} from './desktop-entitlement-cache';

export type {
  CachedEntitlementEntry,
  EntitlementCacheValidationResult,
} from './desktop-entitlement-cache';

// Mother Core Auth & Entitlement Bridge (Phase D1)
export {
  MotherCoreAuthBridge,
  MotherCoreSovereignServiceMock,
  DEFAULT_OFFLINE_ENTITLEMENT_POLICY,
} from './mother-core-auth-bridge';

export type {
  DeviceTrustEstablishmentResult,
  EntitlementSyncResult,
  CapabilityAccessDecision,
} from './mother-core-auth-bridge';

// Local Workspace Storage Engine (Phase D2)
export {
  DesktopWorkspaceStorageEngine,
  LocalAgentDraftSchema,
  LocalWorkflowDraftSchema,
  LocalSwarmDraftSchema,
} from './desktop-workspace-storage';

export type {
  LocalAgentDraft,
  LocalWorkflowDraft,
  LocalSwarmDraft,
  DesktopWorkspaceProject,
} from './desktop-workspace-storage';

// Sandbox Execution Engine (Phase D2)
export {
  DesktopSandboxExecutionEngine,
} from './desktop-sandbox-engine';

export type {
  SandboxExecutionRequest,
  SandboxExecutionResult,
} from './desktop-sandbox-engine';

// Artifact Compiler & Signing Engine (Phase D2)
export {
  DesktopArtifactCompiler,
  ZoonArtifactManifestSchema,
} from './desktop-artifact-compiler';

export type {
  ZoonArtifactManifest,
  CompiledZoonPackage,
} from './desktop-artifact-compiler';

// Model Gateway & Evaluation Engine (Phase D3)
export {
  DesktopModelGateway,
  DesktopLocalEvaluationEngine,
  SUPPORTED_MODEL_REGISTRY,
} from './desktop-model-gateway';

export type {
  ModelProviderType,
  ModelDescriptor,
  ModelDispatchOptions,
  ModelDispatchResult,
  ModelEvaluationReport,
} from './desktop-model-gateway';

// Product Lifecycle & File Persistence (Phase D4)
export {
  DesktopProductLifecycleEngine,
  DesktopProductRecordSchema,
} from './desktop-product-lifecycle';

export type {
  DesktopProductState,
  DesktopProductRecord,
} from './desktop-product-lifecycle';

export {
  DesktopFilePersistenceEngine,
} from './desktop-file-persistence';

export type {
  LocalFileMetadata,
} from './desktop-file-persistence';

export {
  DesktopArtifactLifecycleController,
} from './desktop-artifact-lifecycle';

export type {
  UpgradeCheckResult,
} from './desktop-artifact-lifecycle';

// Customer Business Runtime & Enforcement Boundary (Phase D5)
export {
  CustomerArtifactInstaller,
  BusinessUserProvisioningEngine,
  CustomerRuntimeEnforcementPipeline,
} from './desktop-business-runtime';

export type {
  EnterpriseBusinessDomain,
  BusinessUserRole,
  BusinessUserProvisioningRecord,
  InstalledCustomerArtifact,
  CustomerExecutionRequest,
  CustomerExecutionEvidence,
} from './desktop-business-runtime';

// Marketplace Publishing & Commercial Settlement (Phase D6)
export {
  DesktopMarketplacePublisher,
  MarketplaceCatalogItemSchema,
} from './desktop-marketplace-publisher';

export type {
  MarketplaceCategory,
  CommercialPricingTier,
  MarketplaceCatalogItem,
  PublishArtifactOptions,
} from './desktop-marketplace-publisher';

export {
  DesktopCommercialSettlementEngine,
  CommercialSettlementRecordSchema,
} from './desktop-commercial-settlement';

export type {
  CommercialSettlementRecord,
} from './desktop-commercial-settlement';

// Commercial Entitlements, Metering & Fleet Enforcement (Phase D7)
export {
  DesktopCommercialPlanController,
  COMMERCIAL_PLAN_REGISTRY,
} from './desktop-commercial-plan-controller';

export type {
  CommercialPlanTier,
  CommercialPlanDescriptor,
} from './desktop-commercial-plan-controller';

export {
  DesktopUsageMeteringEngine,
} from './desktop-usage-metering-engine';

export type {
  UsageMeteringState,
  ZeroPiiMeteringTelemetry,
} from './desktop-usage-metering-engine';

export {
  DesktopFleetEnforcementEngine,
} from './desktop-fleet-enforcement-engine';

export type {
  FleetNodeRecord,
} from './desktop-fleet-enforcement-engine';

// Desktop Installer Packaging & Product Shell Profiles (Phase D9)
export {
  DesktopInstallerPackagingEngine,
  InstallerPackageManifestSchema,
  ZOON_DEVELOPER_PRODUCT_PROFILE,
  ZOON_BUSINESS_PRODUCT_PROFILE,
} from './desktop-installer-packaging';

export type {
  DesktopTargetPlatform,
  InstallerPackageManifest,
  DesktopProductShellProfile,
  FirstLaunchInitializationResult,
  CrashRecoveryResult,
  DeviceTransferResult,
} from './desktop-installer-packaging';

// Update Channel & Release Controller (Phase D9)
export {
  DesktopUpdateChannelController,
  UpdatePayloadManifestSchema,
} from './desktop-update-channel-controller';

export type {
  ReleaseChannel,
  UpdatePayloadManifest,
  UpdateCheckResult,
  AutoUpdateExecutionResult,
  RollbackExecutionResult,
} from './desktop-update-channel-controller';

// Desktop Shell Bridge & IPC Native Adapter (Phase D10 v0.1)
export {
  DesktopShellBridge,
} from './desktop-shell-bridge';

export type {
  DesktopShellResponse,
  DesktopLoginResult,
  LocalRunResult,
} from './desktop-shell-bridge';








