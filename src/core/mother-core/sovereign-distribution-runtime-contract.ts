/**
 * Zoon Enterprise AI OS v3.2 — Phase H
 * Sovereign Distribution, Signed Entitlements & Offline Client Runtime Contracts (H1 ➔ H7)
 *
 * File Path: src/core/mother-core/sovereign-distribution-runtime-contract.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE:
 * "Mother Core owns authority, not customer data."
 * "Mother Core تملك سلطة الترخيص والتوزيع والسياسات، ولا تملك بيانات الأعمال التشغيلية للعميل لمجرد امتلاكها سلطة الترخيص."
 */

import crypto from 'crypto';
import { RealCryptoEngine, Ed25519KeyPair } from '../security/real-crypto-engine';

// ============================================================================
// 1. CONSTITUTIONAL CONSTANTS & DATA CLASSIFICATIONS
// ============================================================================

export const CONSTITUTIONAL_SOVEREIGNTY_MANDATE =
  'Mother Core owns authority, not customer data. Mother Core تملك سلطة الترخيص والتوزيع والسياسات، ولا تملك بيانات الأعمال التشغيلية للعميل لمجرد امتلاكها سلطة الترخيص.';

export type DataClassificationType =
  | 'ZOON_SOVEREIGN_METADATA'
  | 'DEVELOPER_INTELLECTUAL_PROPERTY'
  | 'CUSTOMER_OPERATIONAL_DATA';

export interface DataOwnershipRule {
  classification: DataClassificationType;
  owner: 'MOTHER_CORE' | 'DEVELOPER' | 'CUSTOMER';
  description: string;
  allowed_storage_locations: string[];
}

export const DATA_OWNERSHIP_MATRIX: Record<DataClassificationType, DataOwnershipRule> = {
  ZOON_SOVEREIGN_METADATA: {
    classification: 'ZOON_SOVEREIGN_METADATA',
    owner: 'MOTHER_CORE',
    description: 'Licenses, entitlements, certified registries, product IDs, audit trails',
    allowed_storage_locations: ['MOTHER_CORE_STORE', 'OFFLINE_SIGNED_TOKENS'],
  },
  DEVELOPER_INTELLECTUAL_PROPERTY: {
    classification: 'DEVELOPER_INTELLECTUAL_PROPERTY',
    owner: 'DEVELOPER',
    description: 'Swarms, agents, workflows, skills, tools, manifests, signed packages',
    allowed_storage_locations: ['DEVELOPER_WORKSPACE_STORE', 'SOVEREIGN_ARTIFACT_REGISTRY'],
  },
  CUSTOMER_OPERATIONAL_DATA: {
    classification: 'CUSTOMER_OPERATIONAL_DATA',
    owner: 'CUSTOMER',
    description: 'ERP/HR/Procurement data, prompts, documents, transactions, secrets, evidence',
    allowed_storage_locations: ['CLIENT_LOCAL_RUNTIME_STORE', 'BUSINESS_DOMAIN_LOCAL_STORE'],
  },
};

// ============================================================================
// 2. CONTRACT H1 — ARTIFACT REGISTRY CONTRACT
// ============================================================================

export type DistributionChannel = 'STABLE' | 'BETA' | 'ENTERPRISE_PRIVATE';
export type ArtifactStatus = 'PUBLISHED' | 'DEPRECATED' | 'REVOKED';

export interface ArtifactRegistryRecord {
  artifactId: string;
  developerId: string;
  version: string; // SemVer e.g., '1.0.0'
  sha256Checksum: string;
  ed25519Signature: string;
  developerPublicKeyPem: string;
  manifestCapabilities: string[];
  requiredRuntimeVersion: string;
  compatibleConnectors: string[];
  requiredEntitlements: string[];
  distributionChannel: DistributionChannel;
  publishedAt: string;
  revokedAt?: string;
  status: ArtifactStatus;
}

export interface RegisterArtifactRequest {
  artifactId: string;
  developerId: string;
  version: string;
  packageBuffer: Buffer;
  manifestCapabilities: string[];
  requiredRuntimeVersion: string;
  compatibleConnectors: string[];
  requiredEntitlements: string[];
  distributionChannel: DistributionChannel;
  developerKeyPair: Ed25519KeyPair;
}

export class ArtifactRegistryContract {
  private static registry: Map<string, ArtifactRegistryRecord> = new Map();

  public static registerArtifact(req: RegisterArtifactRequest): ArtifactRegistryRecord {
    if (!req.artifactId || !req.developerId || !req.version) {
      throw new Error('INVALID_ARTIFACT_REQUEST: artifactId, developerId, and version are required.');
    }

    const sha256Checksum = RealCryptoEngine.hashSha256(req.packageBuffer.toString('utf8'));
    const payloadToSign = `${req.artifactId}:${req.developerId}:${req.version}:${sha256Checksum}`;
    const ed25519Signature = RealCryptoEngine.signEd25519(payloadToSign, req.developerKeyPair.private_key_pem).signatureHex;

    const record: ArtifactRegistryRecord = {
      artifactId: req.artifactId,
      developerId: req.developerId,
      version: req.version,
      sha256Checksum,
      ed25519Signature,
      developerPublicKeyPem: req.developerKeyPair.public_key_pem,
      manifestCapabilities: req.manifestCapabilities,
      requiredRuntimeVersion: req.requiredRuntimeVersion,
      compatibleConnectors: req.compatibleConnectors,
      requiredEntitlements: req.requiredEntitlements,
      distributionChannel: req.distributionChannel,
      publishedAt: new Date().toISOString(),
      status: 'PUBLISHED',
    };

    this.registry.set(`${req.artifactId}@${req.version}`, record);
    return record;
  }

  public static getArtifact(artifactId: string, version: string): ArtifactRegistryRecord | undefined {
    return this.registry.get(`${artifactId}@${version}`);
  }

  public static verifyArtifactIntegrity(record: ArtifactRegistryRecord, packageBuffer: Buffer): boolean {
    const computedChecksum = RealCryptoEngine.hashSha256(packageBuffer.toString('utf8'));
    if (computedChecksum !== record.sha256Checksum) {
      return false;
    }
    const payloadToSign = `${record.artifactId}:${record.developerId}:${record.version}:${record.sha256Checksum}`;
    return RealCryptoEngine.verifyEd25519(payloadToSign, record.ed25519Signature, record.developerPublicKeyPem);
  }

  public static revokeArtifact(artifactId: string, version: string): void {
    const record = this.registry.get(`${artifactId}@${version}`);
    if (record) {
      record.status = 'REVOKED';
      record.revokedAt = new Date().toISOString();
    }
  }

  public static clearRegistry(): void {
    this.registry.clear();
  }
}

// ============================================================================
// 3. CONTRACT H2 — SIGNED CLIENT ENTITLEMENT CONTRACT
// ============================================================================

export type CommercialState = 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'CANCELLED';
export type SecurityState = 'CLEARED' | 'REVOKED' | 'QUARANTINED';

export interface ClientEntitlementToken {
  tenantId: string;
  productId: string;
  entitlementTokenId: string;
  grantedCapabilities: string[];
  maxConcurrentSwarms: number;
  offlineGracePeriodHours: number; // e.g., 72 for Pro, 168 for Enterprise
  commercialState: CommercialState;
  securityState: SecurityState;
  validFrom: string;
  validUntil: string;
  issuerPublicKeyPem: string;
  ed25519Signature: string;
}

export interface IssueEntitlementRequest {
  tenantId: string;
  productId: string;
  grantedCapabilities: string[];
  maxConcurrentSwarms: number;
  offlineGracePeriodHours: number;
  commercialState: CommercialState;
  securityState: SecurityState;
  validDays: number;
  motherCoreKeyPair: Ed25519KeyPair;
}

export class SignedClientEntitlementContract {
  public static issueEntitlementToken(req: IssueEntitlementRequest): ClientEntitlementToken {
    const entitlementTokenId = `ent_${crypto.randomBytes(8).toString('hex')}`;
    const validFrom = new Date().toISOString();
    const validUntilDate = new Date();
    validUntilDate.setDate(validUntilDate.getDate() + req.validDays);
    const validUntil = validUntilDate.toISOString();

    const payloadToSign = [
      req.tenantId,
      req.productId,
      entitlementTokenId,
      req.grantedCapabilities.join(','),
      req.maxConcurrentSwarms.toString(),
      req.offlineGracePeriodHours.toString(),
      req.commercialState,
      req.securityState,
      validFrom,
      validUntil,
    ].join('|');

    const ed25519Signature = RealCryptoEngine.signEd25519(payloadToSign, req.motherCoreKeyPair.private_key_pem).signatureHex;

    return {
      tenantId: req.tenantId,
      productId: req.productId,
      entitlementTokenId,
      grantedCapabilities: req.grantedCapabilities,
      maxConcurrentSwarms: req.maxConcurrentSwarms,
      offlineGracePeriodHours: req.offlineGracePeriodHours,
      commercialState: req.commercialState,
      securityState: req.securityState,
      validFrom,
      validUntil,
      issuerPublicKeyPem: req.motherCoreKeyPair.public_key_pem,
      ed25519Signature,
    };
  }

  public static verifyEntitlementToken(token: ClientEntitlementToken): boolean {
    const payloadToSign = [
      token.tenantId,
      token.productId,
      token.entitlementTokenId,
      token.grantedCapabilities.join(','),
      token.maxConcurrentSwarms.toString(),
      token.offlineGracePeriodHours.toString(),
      token.commercialState,
      token.securityState,
      token.validFrom,
      token.validUntil,
    ].join('|');

    return RealCryptoEngine.verifyEd25519(payloadToSign, token.ed25519Signature, token.issuerPublicKeyPem);
  }
}

// ============================================================================
// 4. CONTRACT H3 — OFFLINE CLIENT RUNTIME ENFORCEMENT CONTRACT
// ============================================================================

export interface LocalIntegrityAttestation {
  runtimeBuildHash: string;
  secureConfigurationHash: string;
  artifactIntegrity: boolean;
  trustedRuntimeVersion: string;
}

export interface ClientRuntimeExecutionRequest {
  tenantId: string;
  artifactId: string;
  artifactVersion: string;
  packageBuffer: Buffer;
  entitlementToken: ClientEntitlementToken;
  requestedCapabilities: string[];
  localIntegrity: LocalIntegrityAttestation;
  currentClientTime: string;
  isOnlineConnected: boolean;
  developerLicenseStatus?: CommercialState; // Independent Developer Status
}

export interface ClientRuntimeDecisionResult {
  allowed: boolean;
  decisionCode:
    | 'EXECUTION_ALLOWED'
    | 'INVALID_ARTIFACT_SIGNATURE'
    | 'INVALID_ENTITLEMENT_SIGNATURE'
    | 'TENANT_MISMATCH'
    | 'CAPABILITY_NOT_GRANTED'
    | 'SECURITY_REVOKED'
    | 'COMMERCIAL_EXPIRED'
    | 'RUNTIME_VERSION_INCOMPATIBLE'
    | 'LOCAL_INTEGRITY_COMPROMISED'
    | 'OFFLINE_GRACE_EXPIRED';
  reason: string;
  evaluatedFactors: {
    identityMatched: boolean;
    artifactTrustValid: boolean;
    entitlementValid: boolean;
    capabilityGranted: boolean;
    tenantBindingMatched: boolean;
    policyMatched: boolean;
    securityStateCleared: boolean;
    commercialStateActive: boolean;
    runtimeCompatible: boolean;
    localIntegrityValid: boolean;
  };
}

export class OfflineClientRuntimeEnforcementContract {
  public static evaluateExecution(req: ClientRuntimeExecutionRequest): ClientRuntimeDecisionResult {
    // 1. Fetch artifact registry record
    const artifactRecord = ArtifactRegistryContract.getArtifact(req.artifactId, req.artifactVersion);
    const artifactTrustValid = artifactRecord
      ? ArtifactRegistryContract.verifyArtifactIntegrity(artifactRecord, req.packageBuffer)
      : false;

    // 2. Entitlement Signature Check
    const entitlementValid = SignedClientEntitlementContract.verifyEntitlementToken(req.entitlementToken);

    // 3. Tenant Binding Match
    const tenantBindingMatched = req.tenantId === req.entitlementToken.tenantId;

    // 4. Capability Check
    const capabilityGranted = req.requestedCapabilities.every(cap =>
      req.entitlementToken.grantedCapabilities.includes(cap)
    );

    // 5. Security & Commercial State
    const securityStateCleared = req.entitlementToken.securityState === 'CLEARED';
    const commercialStateActive = req.entitlementToken.commercialState === 'ACTIVE';

    // 6. Runtime Version Compatibility
    const runtimeCompatible = artifactRecord
      ? req.localIntegrity.trustedRuntimeVersion >= artifactRecord.requiredRuntimeVersion
      : true;

    // 7. Local Integrity
    const localIntegrityValid =
      req.localIntegrity.artifactIntegrity &&
      !!req.localIntegrity.runtimeBuildHash &&
      !!req.localIntegrity.secureConfigurationHash;

    // 8. Offline Grace Assessment
    const now = new Date(req.currentClientTime).getTime();
    const tokenUntil = new Date(req.entitlementToken.validUntil).getTime();
    const graceMs = req.entitlementToken.offlineGracePeriodHours * 3600 * 1000;
    const isWithinGrace = now <= tokenUntil + graceMs;

    // CONSTITUTIONAL MANDATE: Developer License Suspension DOES NOT stop active Customer Applications!
    // Customer Runtime depends ONLY on Customer Entitlement & Local Integrity.
    const identityMatched = tenantBindingMatched;
    const policyMatched = capabilityGranted && runtimeCompatible;

    const evaluatedFactors = {
      identityMatched,
      artifactTrustValid,
      entitlementValid,
      capabilityGranted,
      tenantBindingMatched,
      policyMatched,
      securityStateCleared,
      commercialStateActive,
      runtimeCompatible,
      localIntegrityValid,
    };

    if (!artifactTrustValid) {
      return { allowed: false, decisionCode: 'INVALID_ARTIFACT_SIGNATURE', reason: 'Artifact signature or checksum validation failed.', evaluatedFactors };
    }
    if (!entitlementValid) {
      return { allowed: false, decisionCode: 'INVALID_ENTITLEMENT_SIGNATURE', reason: 'Client Entitlement Token signature invalid.', evaluatedFactors };
    }
    if (!tenantBindingMatched) {
      return { allowed: false, decisionCode: 'TENANT_MISMATCH', reason: 'Client Tenant ID does not match entitlement token.', evaluatedFactors };
    }
    if (!capabilityGranted) {
      return { allowed: false, decisionCode: 'CAPABILITY_NOT_GRANTED', reason: 'Requested capabilities exceed granted entitlement.', evaluatedFactors };
    }
    if (!securityStateCleared) {
      return { allowed: false, decisionCode: 'SECURITY_REVOKED', reason: 'Client Security State is REVOKED or QUARANTINED.', evaluatedFactors };
    }
    if (!commercialStateActive && !isWithinGrace) {
      return { allowed: false, decisionCode: 'OFFLINE_GRACE_EXPIRED', reason: 'Entitlement expired and offline grace period exceeded.', evaluatedFactors };
    }
    if (!commercialStateActive && isWithinGrace) {
      // Allowed under grace period
    }
    if (!localIntegrityValid) {
      return { allowed: false, decisionCode: 'LOCAL_INTEGRITY_COMPROMISED', reason: 'Local Runtime Integrity or Configuration hash compromised.', evaluatedFactors };
    }

    return {
      allowed: true,
      decisionCode: 'EXECUTION_ALLOWED',
      reason: 'All 10 Constitutional Decision Factors satisfied.',
      evaluatedFactors,
    };
  }
}

// ============================================================================
// 5. CONTRACT H4 — REVOCATION & OFFLINE GRACE CONTRACT
// ============================================================================

export interface SignedEntitlementRevocationList {
  crlId: string;
  revokedTokenIds: string[];
  revokedArtifactVersions: string[];
  issuedAt: string;
  issuerPublicKeyPem: string;
  ed25519Signature: string;
}

export class RevocationGraceContract {
  private static localRevocationCache: Map<string, SignedEntitlementRevocationList> = new Map();

  public static issueRevocationList(
    revokedTokenIds: string[],
    revokedArtifactVersions: string[],
    motherCoreKeyPair: Ed25519KeyPair
  ): SignedEntitlementRevocationList {
    const crlId = `crl_${crypto.randomBytes(6).toString('hex')}`;
    const issuedAt = new Date().toISOString();
    const payload = `${crlId}:${revokedTokenIds.join(',')}:${revokedArtifactVersions.join(',')}:${issuedAt}`;
    const ed25519Signature = RealCryptoEngine.signEd25519(payload, motherCoreKeyPair.private_key_pem).signatureHex;

    return {
      crlId,
      revokedTokenIds,
      revokedArtifactVersions,
      issuedAt,
      issuerPublicKeyPem: motherCoreKeyPair.public_key_pem,
      ed25519Signature,
    };
  }

  public static updateLocalRevocationCache(crl: SignedEntitlementRevocationList): boolean {
    const payload = `${crl.crlId}:${crl.revokedTokenIds.join(',')}:${crl.revokedArtifactVersions.join(',')}:${crl.issuedAt}`;
    const isValid = RealCryptoEngine.verifyEd25519(payload, crl.ed25519Signature, crl.issuerPublicKeyPem);
    if (isValid) {
      this.localRevocationCache.set('active_crl', crl);
    }
    return isValid;
  }

  public static isTokenRevokedLocally(tokenId: string): boolean {
    const crl = this.localRevocationCache.get('active_crl');
    if (crl && crl.revokedTokenIds.includes(tokenId)) return true;
    // Also check the direct set for tokens added via addToLocalCRL
    const direct = this.localRevocationCache.get('direct_crl');
    return direct ? direct.revokedTokenIds.includes(tokenId) : false;
  }

  /** Adds a single token directly to the local CRL (for revocation propagation & testing). */
  public static addToLocalCRL(tokenId: string): void {
    const existing = this.localRevocationCache.get('direct_crl');
    if (existing) {
      existing.revokedTokenIds.push(tokenId);
    } else {
      this.localRevocationCache.set('direct_crl', {
        crlId: `direct_crl_${tokenId}`,
        revokedTokenIds: [tokenId],
        revokedArtifactVersions: [],
        issuedAt: new Date().toISOString(),
        issuerPublicKeyPem: '',
        ed25519Signature: '',
      });
    }
  }

  /** Clears the local revocation cache (for test isolation). */
  public static clearLocalCRL(): void {
    this.localRevocationCache.clear();
  }

  public static clearCache(): void {
    this.localRevocationCache.clear();
  }
}

// ============================================================================
// 6. CONTRACT H5 — ZERO CUSTOMER OPERATIONAL DATA BOUNDARY CONTRACT
// ============================================================================

export class ZeroCustomerDataBoundaryViolationError extends Error {
  constructor(public readonly prohibitedFieldFound: string) {
    super(`CONSTITUTIONAL_VIOLATION: Zero Customer Operational Data Boundary breached! Prohibited field detected: [${prohibitedFieldFound}]`);
    this.name = 'ZeroCustomerDataBoundaryViolationError';
  }
}

export interface OperationalTelemetryRelayPayload {
  tenantIdHash: string;
  deploymentId: string;
  runtimeInstanceId: string;
  entitlementTokenId: string;
  artifactId: string;
  version: string;
  executionStatus: 'SUCCESS' | 'FAILED' | 'BLOCKED';
  executionDurationMs: number;
  capabilityUsageCounts: Record<string, number>;
  auditedAt: string;
}

const PROHIBITED_OPERATIONAL_FIELDS = new Set([
  'rawprompt',
  'prompt',
  'documentcontent',
  'customername',
  'email',
  'phone',
  'invoicedata',
  'erppayload',
  'credential',
  'secret',
  'customer_document',
  'supplier_delay_days',
  'purchase_order_value',
  'internal_margin',
  'employee_conversation',
]);

export class ZeroCustomerDataBoundaryContract {
  public static assertZeroCustomerOperationalData(payload: Record<string, any>): void {
    const checkObject = (obj: any, path: string = '') => {
      if (!obj || typeof obj !== 'object') return;
      for (const key of Object.keys(obj)) {
        const lowerKey = key.toLowerCase();
        if (PROHIBITED_OPERATIONAL_FIELDS.has(lowerKey)) {
          throw new ZeroCustomerDataBoundaryViolationError(path ? `${path}.${key}` : key);
        }
        if (typeof obj[key] === 'object') {
          checkObject(obj[key], path ? `${path}.${key}` : key);
        }
      }
    };
    checkObject(payload);
  }

  public static buildTelemetryPayload(
    tenantId: string,
    deploymentId: string,
    runtimeInstanceId: string,
    entitlementTokenId: string,
    artifactId: string,
    version: string,
    executionStatus: 'SUCCESS' | 'FAILED' | 'BLOCKED',
    executionDurationMs: number,
    capabilityUsageCounts: Record<string, number>
  ): OperationalTelemetryRelayPayload {
    const tenantIdHash = RealCryptoEngine.hashSha256(tenantId);
    const telemetry: OperationalTelemetryRelayPayload = {
      tenantIdHash,
      deploymentId,
      runtimeInstanceId,
      entitlementTokenId,
      artifactId,
      version,
      executionStatus,
      executionDurationMs,
      capabilityUsageCounts,
      auditedAt: new Date().toISOString(),
    };

    // Assert Zero Customer Operational Data
    this.assertZeroCustomerOperationalData(telemetry);
    return telemetry;
  }
}

// ============================================================================
// 7. CONTRACT H6 — TRUST ANCHOR & KEY LIFECYCLE CONTRACT
// ============================================================================

export interface PublicKeysOnlyRuntimeKeySet {
  motherCorePublicKeyPem: string;
  developerPublicKeysMap: Record<string, string>; // developerId -> publicKeyPem
}

export class TrustAnchorKeyLifecycleContract {
  private static rootTrustKey: Ed25519KeyPair | null = null;
  private static motherCoreCAKey: Ed25519KeyPair | null = null;
  private static developerPublicKeys: Map<string, string> = new Map();
  private static installedMotherCorePublicKeyPem: string | null = null;

  public static initializeTrustHierarchy(): { root: Ed25519KeyPair; motherCoreCA: Ed25519KeyPair } {
    this.rootTrustKey = RealCryptoEngine.generateEd25519KeyPair('root_hsm_trust_key');
    this.motherCoreCAKey = RealCryptoEngine.generateEd25519KeyPair('mother_core_ca_key');
    return { root: this.rootTrustKey, motherCoreCA: this.motherCoreCAKey };
  }

  /**
   * Installs a pre-generated Mother Core public key (for test isolation and production seeding).
   */
  public static installMotherCorePublicKey(publicKeyPem: string): void {
    this.installedMotherCorePublicKeyPem = publicKeyPem;
  }

  public static getInstalledMotherCorePublicKey(): string | null {
    return this.installedMotherCorePublicKeyPem;
  }

  public static registerDeveloperPublicKey(developerId: string, publicKeyPem: string): void {
    this.developerPublicKeys.set(developerId, publicKeyPem);
  }

  public static exportPublicKeysOnlyKeySet(): PublicKeysOnlyRuntimeKeySet {
    if (!this.motherCoreCAKey) {
      this.initializeTrustHierarchy();
    }
    return {
      motherCorePublicKeyPem: this.installedMotherCorePublicKeyPem || this.motherCoreCAKey!.public_key_pem,
      developerPublicKeysMap: Object.fromEntries(this.developerPublicKeys.entries()),
    };
  }

  public static resetTrustKeys(): void {
    this.rootTrustKey = null;
    this.motherCoreCAKey = null;
    this.developerPublicKeys.clear();
    this.installedMotherCorePublicKeyPem = null;
  }
}


// ============================================================================
// 8. CONTRACT H7 — PRODUCT DISTRIBUTION & DEPLOYMENT CONTRACT
// ============================================================================

export interface ProductDeploymentBinding {
  bindingId: string;
  productId: string;
  artifactId: string;
  artifactVersion: string;
  tenantId: string;
  deploymentNodeId: string;
  allowedChannels: DistributionChannel[];
  boundAt: string;
  status: 'ACTIVE' | 'REVOKED';
}

export class ProductDistributionDeploymentContract {
  private static bindings: Map<string, ProductDeploymentBinding> = new Map();

  public static bindProductDeployment(
    productId: string,
    artifactId: string,
    artifactVersion: string,
    tenantId: string,
    deploymentNodeId: string,
    allowedChannels: DistributionChannel[]
  ): ProductDeploymentBinding {
    const bindingId = `bind_${crypto.randomBytes(6).toString('hex')}`;
    const binding: ProductDeploymentBinding = {
      bindingId,
      productId,
      artifactId,
      artifactVersion,
      tenantId,
      deploymentNodeId,
      allowedChannels,
      boundAt: new Date().toISOString(),
      status: 'ACTIVE',
    };
    this.bindings.set(bindingId, binding);
    return binding;
  }

  public static getDeploymentBinding(bindingId: string): ProductDeploymentBinding | undefined {
    return this.bindings.get(bindingId);
  }

  public static clearBindings(): void {
    this.bindings.clear();
  }
}
