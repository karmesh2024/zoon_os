/**
 * Zoon Enterprise AI OS v3.2 — Sovereign Repository Service (E1-E4)
 * Provides isolated persistent repositories for the 4 Sovereign Planes:
 * - Mother Core Sovereign Store (Strict Zero-PII)
 * - Developer Workspace Store (Drafts & Workspace Objects)
 * - Business Domain Store (Domain Intent & Capabilities Needed)
 * - Connect Integration Store (Connection Metadata & Vault References ONLY)
 *
 * Path: src/core/mother-core/sovereign-repository-service.ts
 */

import {
  assertZeroPIIBoundary,
  validateDomainOwnershipBoundary,
  SovereignDataDomain,
} from './sovereign-data-ownership-contract';
import {
  DeveloperCompanyRecord,
  DeveloperIdentityRecord,
  ProductRegistryRecord,
  ProductReleaseRecord,
  CustomerOrganizationRecord,
  CustomerDeploymentAuthority,
  ConnectionStoreRecord,
  validateConnectionStoreRecord,
} from './sovereign-store-schema';
import { DeveloperLicenseRecord, DeveloperEntitlementRecord, ArtifactLicenseRecord } from './constitutional-contracts';

export class MotherCoreSovereignStore {
  private static companies: Map<string, DeveloperCompanyRecord> = new Map();
  private static identities: Map<string, DeveloperIdentityRecord> = new Map();
  private static devLicenses: Map<string, DeveloperLicenseRecord> = new Map();
  private static devEntitlements: Map<string, DeveloperEntitlementRecord> = new Map();
  private static products: Map<string, ProductRegistryRecord> = new Map();
  private static releases: Map<string, ProductReleaseRecord> = new Map();
  private static artifactLicenses: Map<string, ArtifactLicenseRecord> = new Map();
  private static customerOrgs: Map<string, CustomerOrganizationRecord> = new Map();
  private static deploymentAuthorities: Map<string, CustomerDeploymentAuthority> = new Map();

  /**
   * Saves a Developer License Record in Mother Core Store.
   * Enforces Zero-PII & Domain Boundary checks.
   */
  public static saveDeveloperLicense(record: DeveloperLicenseRecord): void {
    const boundaryCheck = validateDomainOwnershipBoundary('MOTHER_CORE_SOVEREIGN', 'mother_core_sovereign_store');
    if (!boundaryCheck.allowed) throw new Error(boundaryCheck.reason);

    const piiCheck = assertZeroPIIBoundary(record);
    if (!piiCheck.allowed) throw new Error(piiCheck.violationReason);

    this.devLicenses.set(record.license_id, record);
  }

  public static getDeveloperLicense(licenseId: string): DeveloperLicenseRecord | undefined {
    return this.devLicenses.get(licenseId);
  }

  /**
   * Saves a Developer Entitlement Record in Mother Core Store.
   */
  public static saveDeveloperEntitlement(record: DeveloperEntitlementRecord): void {
    const piiCheck = assertZeroPIIBoundary(record);
    if (!piiCheck.allowed) throw new Error(piiCheck.violationReason);

    this.devEntitlements.set(record.entitlement_id, record);
  }

  public static getDeveloperEntitlement(entitlementId: string): DeveloperEntitlementRecord | undefined {
    return this.devEntitlements.get(entitlementId);
  }

  /**
   * Saves a Product Release Record in Mother Core Store.
   */
  public static saveProductRelease(record: ProductReleaseRecord): void {
    const piiCheck = assertZeroPIIBoundary(record);
    if (!piiCheck.allowed) throw new Error(piiCheck.violationReason);

    this.releases.set(record.release_id, record);
  }

  /**
   * Saves an Artifact License Record in Mother Core Store.
   */
  public static saveArtifactLicense(record: ArtifactLicenseRecord): void {
    const piiCheck = assertZeroPIIBoundary(record);
    if (!piiCheck.allowed) throw new Error(piiCheck.violationReason);

    this.artifactLicenses.set(record.artifact_license_id, record);
  }

  public static getArtifactLicense(artifactLicenseId: string): ArtifactLicenseRecord | undefined {
    return this.artifactLicenses.get(artifactLicenseId);
  }

  /**
   * Saves Customer Deployment Authority in Mother Core Store.
   */
  public static saveCustomerDeploymentAuthority(record: CustomerDeploymentAuthority): void {
    const piiCheck = assertZeroPIIBoundary(record);
    if (!piiCheck.allowed) throw new Error(piiCheck.violationReason);

    this.deploymentAuthorities.set(record.deployment_id, record);
  }

  public static getCustomerDeploymentAuthority(deploymentId: string): CustomerDeploymentAuthority | undefined {
    return this.deploymentAuthorities.get(deploymentId);
  }

  private static artifactRegistryRecords: Map<string, any> = new Map();
  private static clientEntitlements: Map<string, any> = new Map();
  private static signedCRLs: Map<string, any> = new Map();
  private static operationalTelemetryEvents: any[] = [];
  private static productDeploymentBindings: Map<string, any> = new Map();

  /**
   * Saves an Artifact Registry Record in Mother Core Store.
   */
  public static saveArtifactRegistryRecord(record: any): void {
    const piiCheck = assertZeroPIIBoundary(record);
    if (!piiCheck.allowed) throw new Error(piiCheck.violationReason);
    this.artifactRegistryRecords.set(`${record.artifactId}@${record.version}`, record);
  }

  public static getArtifactRegistryRecord(artifactId: string, version: string): any {
    return this.artifactRegistryRecords.get(`${artifactId}@${version}`);
  }

  /**
   * Saves a Signed Client Entitlement Token in Mother Core Store.
   */
  public static saveClientEntitlementToken(token: any): void {
    const piiCheck = assertZeroPIIBoundary(token);
    if (!piiCheck.allowed) throw new Error(piiCheck.violationReason);
    this.clientEntitlements.set(token.entitlementTokenId, token);
  }

  public static getClientEntitlementToken(tokenId: string): any {
    return this.clientEntitlements.get(tokenId);
  }

  /**
   * Saves a Signed CRL in Mother Core Store.
   */
  public static saveSignedCRL(crl: any): void {
    const piiCheck = assertZeroPIIBoundary(crl);
    if (!piiCheck.allowed) throw new Error(piiCheck.violationReason);
    this.signedCRLs.set(crl.crlId, crl);
  }

  public static getLatestSignedCRL(): any {
    const values = Array.from(this.signedCRLs.values());
    return values.length > 0 ? values[values.length - 1] : undefined;
  }

  /**
   * Saves a Zero-PII Operational Telemetry Event in Mother Core Store.
   */
  public static saveOperationalTelemetryEvent(event: any): void {
    const piiCheck = assertZeroPIIBoundary(event);
    if (!piiCheck.allowed) throw new Error(piiCheck.violationReason);
    this.operationalTelemetryEvents.push(event);
  }

  public static getOperationalTelemetryEvents(): any[] {
    return [...this.operationalTelemetryEvents];
  }

  /**
   * Saves a Product Deployment Binding in Mother Core Store.
   */
  public static saveProductDeploymentBinding(binding: any): void {
    const piiCheck = assertZeroPIIBoundary(binding);
    if (!piiCheck.allowed) throw new Error(piiCheck.violationReason);
    this.productDeploymentBindings.set(binding.bindingId, binding);
  }

  public static getProductDeploymentBinding(bindingId: string): any {
    return this.productDeploymentBindings.get(bindingId);
  }

  /**
   * Rejects any operational payload attempt.
   */
  public static saveGenericSovereignRecord(record: unknown): void {
    const piiCheck = assertZeroPIIBoundary(record);
    if (!piiCheck.allowed) throw new Error(piiCheck.violationReason);
  }

  /** Returns a snapshot of all sovereign metadata for audit purposes. */
  public static getAll(): {
    artifactRegistryRecords: any[];
    clientEntitlements: any[];
    operationalTelemetryEvents: any[];
    productDeploymentBindings: any[];
  } {
    return {
      artifactRegistryRecords: Array.from(this.artifactRegistryRecords.values()),
      clientEntitlements: Array.from(this.clientEntitlements.values()),
      operationalTelemetryEvents: [...this.operationalTelemetryEvents],
      productDeploymentBindings: Array.from(this.productDeploymentBindings.values()),
    };
  }

  /** Clears all in-memory state for test isolation. */
  public static clearAll(): void {
    this.companies.clear();
    this.identities.clear();
    this.devLicenses.clear();
    this.devEntitlements.clear();
    this.products.clear();
    this.releases.clear();
    this.artifactLicenses.clear();
    this.customerOrgs.clear();
    this.deploymentAuthorities.clear();
    this.artifactRegistryRecords.clear();
    this.clientEntitlements.clear();
    this.signedCRLs.clear();
    this.operationalTelemetryEvents.length = 0;
    this.productDeploymentBindings.clear();
  }
}

// ── E2: DEVELOPER WORKSPACE STORE ──────────────────────────────────────
export class DeveloperWorkspaceStore {
  private static drafts: Map<string, any> = new Map();

  public static saveDraft(developerId: string, draftId: string, draft: any): void {
    const key = `${developerId}:${draftId}`;
    this.drafts.set(key, { ...draft, developer_id: developerId, saved_at: new Date().toISOString() });
  }

  public static getDraft(developerId: string, draftId: string): any {
    return this.drafts.get(`${developerId}:${draftId}`);
  }
}

// ── E3: BUSINESS DOMAIN STORE ──────────────────────────────────────────
export class BusinessDomainStore {
  private static domainIntents: Map<string, any> = new Map();

  public static saveBusinessRequirement(domainId: string, requirement: any): void {
    // Rejects ERP transactions
    const piiCheck = assertZeroPIIBoundary(requirement);
    if (!piiCheck.allowed) throw new Error(`BUSINESS_STORE_DENIED: Operational transactions must remain in customer systems. ${piiCheck.violationReason}`);

    this.domainIntents.set(domainId, requirement);
  }

  public static getBusinessRequirement(domainId: string): any {
    return this.domainIntents.get(domainId);
  }
}

// ── E4: CONNECT INTEGRATION STORE (SECRET ISOLATION) ───────────────────
export class ConnectIntegrationStore {
  private static connections: Map<string, ConnectionStoreRecord> = new Map();

  /**
   * Saves a Connection Record in Connect Store.
   * Enforces Vault reference isolation — rejects raw passwords or API keys!
   */
  public static saveConnection(connection: ConnectionStoreRecord): void {
    const validation = validateConnectionStoreRecord(connection);
    if (!validation.success) {
      throw new Error(`CONNECT_STORE_DENIED: Secret Vault isolation violation: ${validation.error}`);
    }

    this.connections.set(connection.connection_id, connection);
  }

  public static getConnection(connectionId: string): ConnectionStoreRecord | undefined {
    return this.connections.get(connectionId);
  }
}
