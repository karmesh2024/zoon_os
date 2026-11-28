/**
 * Zoon Enterprise AI OS v3.2 — Phase D0: Desktop Constitutional Contract
 *
 * File: src/core/desktop/desktop-constitutional-contract.ts
 *
 * 🏛️ CONSTITUTIONAL MANDATE (ARCHITECTURE FREEZE):
 *
 * PRINCIPLE 1 — DESKTOP IS A DISTRIBUTION LAYER, NOT A SOVEREIGNTY LAYER.
 *   Desktop ≠ Authority.  Desktop = Interface to Mother Core Authority.
 *
 * PRINCIPLE 2 — MOTHER CORE IS THE SINGLE SOVEREIGN.
 *   Mother Core       → issues Identity, License, Entitlement, Distribution, Revocation.
 *   Developer Desktop → executes only what Mother Core authorises.
 *   Business Desktop  → executes only what Mother Core + Business/Connect approves.
 *   Connect Admin     → manages Connection Scope, does NOT grant sovereignty.
 *
 * PRINCIPLE 3 — LICENSE ≠ ENTITLEMENT ≠ RUNTIME AUTHORIZATION.
 *   LICENSE      = legal / commercial relationship with Zoon.
 *   ENTITLEMENT  = specific authorised capabilities.
 *   RUNTIME AUTH = per-command execution grant.
 *
 * PRINCIPLE 4 — UI HIDING ≠ SECURITY.
 *   Every command is authorised by the Authorization Layer before execution,
 *   regardless of UI visibility.
 *
 * PRINCIPLE 5 — ZERO CROSS-TENANT DATA SHARING.
 *   Developer Desktop A cannot see Developer Desktop B's workspace.
 *   Business Desktop X cannot see Business Desktop Y's operational data.
 *
 * PRINCIPLE 6 — ZERO OPERATIONAL PII IN MOTHER CORE.
 *   Customer operational data and PII stays within the customer's boundary.
 */

import crypto from 'node:crypto';
import { z } from 'zod';
import { RealCryptoEngine } from '../security/real-crypto-engine';

// ============================================================================
// 0. SEALED CONSTITUTIONAL MANDATE
// ============================================================================

export const DESKTOP_CONSTITUTIONAL_MANDATE = Object.freeze({
  version: 'D10-1.0.0',
  frozenAt: '2026-09-27T00:00:00Z',
  principles: Object.freeze([
    'Desktop is a Distribution Layer, NOT a Sovereignty Layer.',
    'Mother Core is the Single Sovereign — Identity, License, Entitlement, Revocation.',
    'LICENSE ≠ ENTITLEMENT ≠ RUNTIME AUTHORIZATION.',
    'UI Hiding ≠ Security. All commands pass Authorization Layer.',
    'Zero Cross-Tenant Data Sharing.',
    'Zero Operational PII in Mother Core.',
    'Developer License ≠ Customer Deployment License. Developer revocation blocks build/export rights, NOT active customer runtimes, UNLESS an explicit Artifact Revocation is issued by Mother Core.',
  ] as const),
} as const);

/**
 * 🏛️ OFFLINE-FIRST CONSTITUTIONAL MANDATE (Phase D1 Addition)
 *
 * Establishes the Offline operation boundary for all Zoon Desktop products.
 * Core Sovereignty remains centralised even when Product Runtime operates offline.
 */
export const OFFLINE_FIRST_CONSTITUTION = Object.freeze({
  version: 'D1-1.0.0',
  frozenAt: '2026-09-25T00:00:00Z',
  principles: Object.freeze([
    'Zoon Desktop Products MUST support controlled offline operation where applicable.',
    'Local project/business data MUST remain under the sovereignty of its owning plane.',
    'Mother Core MUST NOT become the operational datastore for customer/developer workloads.',
    'Licensing MUST be cryptographically verifiable offline through signed Entitlements.',
    'Offline operation MUST be bounded by policy and revalidation rules set by Mother Core.',
    'Revocation and entitlement changes MUST propagate when connectivity is restored.',
    'Customer Operational Data MUST NOT be sent to Mother Core for licensing or telemetry.',
    'Core Sovereignty remains centralised even when Product Runtime operates offline.',
  ] as const),
  planeOfflineCapabilities: Object.freeze({
    DEVELOPER_DESKTOP: Object.freeze([
      'Open existing projects',
      'Edit Agents, Workflows, Swarms, Skills, Tools',
      'Local Sandbox execution (within entitlement)',
      'Draft creation and local save',
      'Export Artifacts (within cached entitlement)',
    ] as const),
    BUSINESS_DESKTOP: Object.freeze([
      'Read local business workspace configuration',
      'View cached permitted metadata',
      'Read-only domain capability list',
    ] as const),
    CONNECT_ADMIN: Object.freeze([
      'View registered connections and their status',
      'Read-only connection policies',
    ] as const),
  }),
  planeSovereigntyBoundary: Object.freeze({
    MOTHER_CORE: 'Online Sovereign Authority — never goes offline.',
    DEVELOPER_DESKTOP: 'Offline-capable Development Plane — local data plane.',
    BUSINESS_DESKTOP: 'Offline-capable Business Plane — local workspace plane.',
    CONNECT_ADMIN: 'Offline-capable Integration Boundary — local connection plane.',
  }),
} as const);

/**
 * Offline Entitlement Policy — issued by Mother Core per license plan.
 * Grace period is NOT a hardcoded constant — it is a policy parameter.
 */
export interface OfflineEntitlementPolicy {
  /** Grace period in seconds — set by Mother Core per plan, NOT hardcoded */
  offline_grace_seconds: number;

  /** Whether write operations (Build/Export) are allowed during grace period */
  allow_write_during_grace: boolean;

  /** Whether sandbox execution is allowed during grace period */
  allow_sandbox_during_grace: boolean;

  /** Whether marketplace publish is allowed during grace period */
  allow_marketplace_during_grace: boolean;

  /** Maximum heartbeat interval in seconds before revalidation is required */
  max_heartbeat_interval_seconds: number;

  /** Policy version — changes force immediate revalidation */
  policy_version: string;

  /** Issued by Mother Core — immutable once signed */
  issued_by: 'ZOON_MOTHER_CORE';

  /** Policy expiry — allows Mother Core to rotate policies */
  policy_expires_at: string;
}

// ============================================================================
// 1. DESKTOP APPLICATION TYPES
// ============================================================================

export type DesktopApplicationType =
  | 'DEVELOPER_DESKTOP'   // ZDD — Zoon Developer Desktop
  | 'BUSINESS_DESKTOP'    // ZBD — Zoon Business Desktop
  | 'CONNECT_ADMIN';      // ZCA — Zoon Connect Administration

export type DesktopTrustState =
  | 'TRUSTED'               // Verified and active
  | 'PENDING_VERIFICATION'  // Awaiting first heartbeat or verification
  | 'SUSPENDED'             // Temporarily suspended by Mother Core
  | 'REVOKED';              // Permanently revoked

export type DesktopOfflineMode =
  | 'ONLINE'                // Full capabilities, live from Mother Core
  | 'OFFLINE_GRACE'         // Within grace period — cached entitlement allowed
  | 'OFFLINE_READ_ONLY'     // Grace period expired — no Build/Export/Publish
  | 'REVOKED_LOCKDOWN';     // Revoked state — all operations halted

// ============================================================================
// 2. DESKTOP LICENSE PLAN TYPES
// ============================================================================

export type DesktopLicensePlan =
  | 'STARTER'
  | 'PROFESSIONAL'
  | 'ENTERPRISE';

export type DesktopLicenseType =
  | 'DEVELOPER'
  | 'ENTERPRISE_DEVELOPER'
  | 'BUSINESS_USER'
  | 'ENTERPRISE_BUSINESS';

// ============================================================================
// 3. DEVELOPER DESKTOP ENTITLEMENTS (ZDD)
// ============================================================================

export interface DeveloperDesktopEntitlementMatrix {
  // Build capabilities
  agent_builder: boolean;
  skill_builder: boolean;
  tool_builder: boolean;
  workflow_builder: boolean;
  swarm_builder: boolean;

  // Execution & Testing
  sandbox_execution: boolean;
  advanced_debugger: boolean;

  // Model access
  model_gateway_access: boolean;
  byok_configuration: boolean;     // Bring Your Own Key
  model_provider_limit: number;    // Max number of model providers

  // Distribution
  marketplace_publish: boolean;
  artifact_export: boolean;
  enterprise_export: boolean;
  advanced_signing: boolean;       // Enterprise signing keys

  // Resource limits
  max_workspaces: number;
  max_agents_per_workspace: number;
  max_monthly_tokens: number;
}

export const DEVELOPER_STARTER_ENTITLEMENTS: DeveloperDesktopEntitlementMatrix = Object.freeze({
  agent_builder: true,
  skill_builder: true,
  tool_builder: false,
  workflow_builder: false,
  swarm_builder: false,
  sandbox_execution: true,
  advanced_debugger: false,
  model_gateway_access: true,
  byok_configuration: false,
  model_provider_limit: 2,
  marketplace_publish: false,
  artifact_export: false,
  enterprise_export: false,
  advanced_signing: false,
  max_workspaces: 3,
  max_agents_per_workspace: 5,
  max_monthly_tokens: 1_000_000,
});

export const DEVELOPER_PROFESSIONAL_ENTITLEMENTS: DeveloperDesktopEntitlementMatrix = Object.freeze({
  agent_builder: true,
  skill_builder: true,
  tool_builder: true,
  workflow_builder: true,
  swarm_builder: false,
  sandbox_execution: true,
  advanced_debugger: true,
  model_gateway_access: true,
  byok_configuration: true,
  model_provider_limit: 10,
  marketplace_publish: true,
  artifact_export: true,
  enterprise_export: false,
  advanced_signing: false,
  max_workspaces: 20,
  max_agents_per_workspace: 50,
  max_monthly_tokens: 50_000_000,
});

export const DEVELOPER_ENTERPRISE_ENTITLEMENTS: DeveloperDesktopEntitlementMatrix = Object.freeze({
  agent_builder: true,
  skill_builder: true,
  tool_builder: true,
  workflow_builder: true,
  swarm_builder: true,
  sandbox_execution: true,
  advanced_debugger: true,
  model_gateway_access: true,
  byok_configuration: true,
  model_provider_limit: -1,        // Unlimited
  marketplace_publish: true,
  artifact_export: true,
  enterprise_export: true,
  advanced_signing: true,
  max_workspaces: -1,              // Unlimited
  max_agents_per_workspace: -1,    // Unlimited
  max_monthly_tokens: -1,          // Unlimited (metered separately)
});

// ============================================================================
// 4. BUSINESS DESKTOP ENTITLEMENTS (ZBD)
// ============================================================================

export interface BusinessDesktopEntitlementMatrix {
  // Chat & Interaction
  business_chat: boolean;
  domain_interface: boolean;
  advanced_analytics_dashboard: boolean;

  // Capabilities
  max_concurrent_agents: number;
  max_monthly_invocations: number;
  data_export: boolean;            // Export results (not agents)
  audit_log_access: boolean;

  // Governance
  business_approval_authority: boolean;  // Can approve/reject connection requests
  connection_admin_panel: boolean;       // ZCA panel access
}

// ============================================================================
// 5. DESKTOP LICENSE CONTRACT (Zod-validated)
// ============================================================================

export const DesktopLicenseSchema = z.object({
  license_id: z.string().min(1),
  owner_id: z.string().min(1),                    // developer_id or org_id
  license_type: z.enum(['DEVELOPER', 'ENTERPRISE_DEVELOPER', 'BUSINESS_USER', 'ENTERPRISE_BUSINESS']),
  desktop_type: z.enum(['DEVELOPER_DESKTOP', 'BUSINESS_DESKTOP', 'CONNECT_ADMIN']),
  plan: z.enum(['STARTER', 'PROFESSIONAL', 'ENTERPRISE']),
  valid_from: z.string().datetime(),
  valid_until: z.string().datetime(),
  grace_period_days: z.number().int().nonnegative().default(7),
  max_devices: z.number().int().positive().default(1),
  issued_at: z.string().datetime(),
  issued_by: z.literal('ZOON_MOTHER_CORE'),
  signature: z.string().min(1),                   // Ed25519 hex signature from Mother Core
  signature_key_id: z.string().min(1),
}).strict();

export type DesktopLicense = z.infer<typeof DesktopLicenseSchema>;

// ============================================================================
// 6. DESKTOP ENTITLEMENT TOKEN (Zod-validated)
// ============================================================================

export const DesktopEntitlementTokenSchema = z.object({
  token_id: z.string().uuid(),
  license_id: z.string().min(1),
  owner_id: z.string().min(1),
  desktop_type: z.enum(['DEVELOPER_DESKTOP', 'BUSINESS_DESKTOP', 'CONNECT_ADMIN']),
  entitlements: z.record(z.string(), z.unknown()),            // DeveloperDesktopEntitlementMatrix | BusinessDesktopEntitlementMatrix
  issued_at: z.string().datetime(),
  expires_at: z.string().datetime(),
  issuer: z.literal('ZOON_MOTHER_CORE_ENTITLEMENT_ENGINE'),
  signature: z.string().min(1),
  signature_key_id: z.string().min(1),
}).strict();

export type DesktopEntitlementToken = z.infer<typeof DesktopEntitlementTokenSchema>;

// ============================================================================
// 6.1 ARTIFACT REVOCATION NOTICE (Phase D10 Sovereign Revocation Engine)
// ============================================================================

export type ArtifactRevocationReason =
  | 'SECURITY_REVOCATION'
  | 'MALICIOUS_ARTIFACT'
  | 'COMPROMISED_KEY'
  | 'CRITICAL_VULNERABILITY'
  | 'FRAUDULENT_DEPLOYMENT';

export const ArtifactRevocationNoticeSchema = z.object({
  revocation_id: z.string().uuid(),
  artifact_id: z.string().min(1),
  artifact_hash: z.string().min(1),
  developer_id: z.string().min(1),
  reason: z.enum([
    'SECURITY_REVOCATION',
    'MALICIOUS_ARTIFACT',
    'COMPROMISED_KEY',
    'CRITICAL_VULNERABILITY',
    'FRAUDULENT_DEPLOYMENT',
  ]),
  description: z.string().min(1),
  revoked_at: z.string().datetime(),
  issued_by: z.literal('ZOON_MOTHER_CORE_SECURITY_SOVEREIGN'),
  signature: z.string().min(1),
}).strict();

export type ArtifactRevocationNotice = z.infer<typeof ArtifactRevocationNoticeSchema>;

// ============================================================================
// 6.2 ZOON PRODUCT IDENTITY & CHANNEL SCHEMAS (Phase D10)
// ============================================================================

export const ZoonProductChannelSchema = z.enum([
  'ALPHA',
  'BETA',
  'STABLE',
  'CONTROLLED',
]);

export type ZoonProductChannel = z.infer<typeof ZoonProductChannelSchema>;

export const ZoonProductIdentitySchema = z.object({
  product_type: z.enum(['DEVELOPER', 'BUSINESS']),
  organization_id: z.string().min(1),
  tenant_id: z.string().min(1),
  device_id: z.string().min(1),
  license_id: z.string().min(1),
  entitlement_token_id: z.string().min(1),
  release_version: z.string().min(1),
  product_channel: ZoonProductChannelSchema,
  capability_pack_ids: z.array(z.string()),
  policy_version: z.string().min(1),
}).strict();

export type ZoonProductIdentity = z.infer<typeof ZoonProductIdentitySchema>;

// ============================================================================
// 6.3 ZOON MODEL PROVIDER CONTRACT (Phase D10 Abstraction Interface)
// ============================================================================

export const ZoonModelProviderContractSchema = z.object({
  id: z.string().min(1),
  model_id: z.string().min(1),
  capabilities: z.array(z.string()),
  context_window: z.number().int().positive(),
  pricing: z.object({
    input_cost_per_token: z.number().nonnegative(),
    output_cost_per_token: z.number().nonnegative(),
    currency: z.string().default('USD'),
  }),
  latency_class: z.enum(['ULTRA_LOW', 'LOW', 'STANDARD', 'BATCH']),
  privacy_class: z.enum(['ZERO_RETENTION', 'CUSTOMER_ISOLATED', 'PUBLIC_HOSTED', 'LOCAL_DESKTOP']),
  endpoint: z.string().url().or(z.literal('local://embedded')),
  authentication_type: z.enum(['ZOON_SOVEREIGN_GATEWAY', 'CUSTOMER_BYOK', 'LOCAL_EMBEDDED']),
}).strict();

export type ZoonModelProviderContract = z.infer<typeof ZoonModelProviderContractSchema>;

// ============================================================================
// 7. DESKTOP CONSTITUTIONAL CONTRACT ENGINE
// ============================================================================

/**
 * DesktopConstitutionalContract — Sealed engine enforcing all D0 rules.
 *
 * CANNOT be bypassed. Every Desktop operation must pass through this gate.
 * Violation throws a DesktopConstitutionalViolationError.
 */
export class DesktopConstitutionalContract {

  // ── 7.1 Boundary Enforcement ────────────────────────────────────────────

  /**
   * PRINCIPLE 4: Asserts that Developer Desktop CANNOT hold or request:
   * - Customer operational data
   * - Business domain state
   * - Raw connection credentials
   * - Business approval authority (unless explicitly granted)
   */
  public static assertDeveloperDesktopBoundary(operation: {
    requestsCustomerData?: boolean;
    requestsBusinessState?: boolean;
    requestsRawCredentials?: boolean;
    requestsBusinessApproval?: boolean;
  }): void {
    if (operation.requestsCustomerData) {
      throw new DesktopConstitutionalViolationError(
        'BOUNDARY_VIOLATION',
        'Developer Desktop CANNOT access customer operational data. Customer data stays in customer environment.'
      );
    }
    if (operation.requestsBusinessState) {
      throw new DesktopConstitutionalViolationError(
        'BOUNDARY_VIOLATION',
        'Developer Desktop CANNOT access Business Desktop domain state.'
      );
    }
    if (operation.requestsRawCredentials) {
      throw new DesktopConstitutionalViolationError(
        'BOUNDARY_VIOLATION',
        'Developer Desktop CANNOT access raw credentials. Use Credential Broker only.'
      );
    }
    if (operation.requestsBusinessApproval) {
      throw new DesktopConstitutionalViolationError(
        'BOUNDARY_VIOLATION',
        'Developer Desktop CANNOT grant Business Approval. This is Business Owner authority.'
      );
    }
  }

  /**
   * PRINCIPLE 4: Asserts that Business Desktop CANNOT:
   * - Build or modify Zoon assets (Agents, Skills, Workflows, Swarms)
   * - Access Developer Workspace
   * - Publish to Marketplace
   * - Modify Connection Scopes (ZCA authority only)
   */
  public static assertBusinessDesktopBoundary(operation: {
    buildOrModifyZoonAsset?: boolean;
    accessDeveloperWorkspace?: boolean;
    publishToMarketplace?: boolean;
    modifyConnectionScope?: boolean;
  }): void {
    if (operation.buildOrModifyZoonAsset) {
      throw new DesktopConstitutionalViolationError(
        'BOUNDARY_VIOLATION',
        'Business Desktop CANNOT build or modify Zoon assets. Use Developer Desktop.'
      );
    }
    if (operation.accessDeveloperWorkspace) {
      throw new DesktopConstitutionalViolationError(
        'BOUNDARY_VIOLATION',
        'Business Desktop CANNOT access Developer Workspace. Tenant isolation enforced.'
      );
    }
    if (operation.publishToMarketplace) {
      throw new DesktopConstitutionalViolationError(
        'BOUNDARY_VIOLATION',
        'Business Desktop CANNOT publish to Marketplace. Developer Desktop authority only.'
      );
    }
    if (operation.modifyConnectionScope) {
      throw new DesktopConstitutionalViolationError(
        'BOUNDARY_VIOLATION',
        'Business Desktop CANNOT modify Connection Scopes. Use Connect Administration (ZCA).'
      );
    }
  }

  // ── 7.2 License Validation ────────────────────────────────────────────────

  /**
   * Validates a DesktopLicense against constitutional rules.
   * Does NOT contact Mother Core — uses the embedded signature.
   */
  public static validateLicense(
    license: DesktopLicense,
    motherCorePublicKeyPem: string
  ): { valid: boolean; reason: string } {
    // Schema validation
    const parsed = DesktopLicenseSchema.safeParse(license);
    if (!parsed.success) {
      return { valid: false, reason: `SCHEMA_INVALID: ${parsed.error.message}` };
    }

    // Temporal validation
    const now = Date.now();
    if (now < new Date(license.valid_from).getTime()) {
      return { valid: false, reason: 'LICENSE_NOT_YET_VALID' };
    }
    if (now > new Date(license.valid_until).getTime()) {
      return { valid: false, reason: 'LICENSE_EXPIRED' };
    }

    // Cryptographic signature verification
    const payload = `${license.license_id}:${license.owner_id}:${license.plan}:${license.valid_until}`;
    const sigValid = RealCryptoEngine.verifyEd25519(payload, license.signature, motherCorePublicKeyPem);
    if (!sigValid) {
      return { valid: false, reason: 'SIGNATURE_INVALID: License signature failed Ed25519 verification.' };
    }

    return { valid: true, reason: 'LICENSE_VALID' };
  }

  // ── 7.3 Offline Mode Determination ──────────────────────────────────────

  /**
   * PRINCIPLE: Determines the Offline Mode of the Desktop based on
   * connectivity status, license validity, and revocation state.
   */
  public static determineOfflineMode(params: {
    isConnectedToMotherCore: boolean;
    license: DesktopLicense;
    isRevoked: boolean;
    lastSuccessfulHeartbeatAt: string;
  }): DesktopOfflineMode {
    if (params.isRevoked) {
      return 'REVOKED_LOCKDOWN';
    }

    if (params.isConnectedToMotherCore) {
      return 'ONLINE';
    }

    // Offline path — check grace period
    const now = Date.now();
    const licenseExpiry = new Date(params.license.valid_until).getTime();
    const gracePeriodMs = params.license.grace_period_days * 24 * 60 * 60 * 1000;
    const gracePeriodExpiry = licenseExpiry + gracePeriodMs;

    if (now <= gracePeriodExpiry) {
      return 'OFFLINE_GRACE';
    }

    return 'OFFLINE_READ_ONLY';
  }

  // ── 7.4 Capability Gate ──────────────────────────────────────────────────

  /**
   * PRINCIPLE 3: Final capability authorization check.
   * Offline + read-only mode blocks write/build/export operations.
   * This is the execution gate regardless of UI state.
   */
  public static authorizeCapability(params: {
    capability: keyof DeveloperDesktopEntitlementMatrix | keyof BusinessDesktopEntitlementMatrix;
    entitlements: DeveloperDesktopEntitlementMatrix | BusinessDesktopEntitlementMatrix;
    offlineMode: DesktopOfflineMode;
    isWriteOperation: boolean;
  }): { allowed: boolean; reason: string } {
    // Revoked → block everything
    if (params.offlineMode === 'REVOKED_LOCKDOWN') {
      return { allowed: false, reason: 'REVOKED_LOCKDOWN: All operations halted due to revocation.' };
    }

    // Offline read-only → block write/build operations
    if (params.offlineMode === 'OFFLINE_READ_ONLY' && params.isWriteOperation) {
      return {
        allowed: false,
        reason: 'OFFLINE_READ_ONLY: Write/Build/Export operations blocked. Grace period expired. Reconnect to Mother Core.',
      };
    }

    // Check entitlement
    const entitlementValue = (params.entitlements as unknown as Record<string, unknown>)[params.capability as string];
    if (entitlementValue === false || entitlementValue === 0) {
      return {
        allowed: false,
        reason: `ENTITLEMENT_DENIED: Capability [${params.capability}] is not in your active entitlement matrix.`,
      };
    }

    return { allowed: true, reason: 'CAPABILITY_AUTHORIZED' };
  }

  // ── 7.4.1 Customer Runtime Artifact Authorization (Principle 7) ─────────

  /**
   * PRINCIPLE 7: Authorizes execution of a deployed capability/artifact for a Customer Business Runtime.
   * Asserts that Developer License revocation DOES NOT stop active Customer Deployment Runtimes,
   * UNLESS there is an explicit ArtifactRevocationNotice issued by Mother Core.
   */
  public static authorizeCustomerRuntimeArtifact(params: {
    artifactId: string;
    artifactHash: string;
    developerId: string;
    isDeveloperLicenseRevoked: boolean;
    activeArtifactRevocations: ArtifactRevocationNotice[];
    customerLicenseValid: boolean;
  }): { allowed: boolean; reason: string } {
    // 1. Check if customer's own deployment license is valid
    if (!params.customerLicenseValid) {
      return {
        allowed: false,
        reason: 'CUSTOMER_LICENSE_INVALID: Customer deployment license is expired or invalid.',
      };
    }

    // 2. Check explicit artifact revocations (Security breach, malicious artifact, compromised key)
    const revokedNotice = params.activeArtifactRevocations.find(
      (r) => r.artifact_id === params.artifactId || r.artifact_hash === params.artifactHash
    );

    if (revokedNotice) {
      return {
        allowed: false,
        reason: `ARTIFACT_REVOKED[${revokedNotice.reason}]: ${revokedNotice.description}`,
      };
    }

    // 3. Principle 7: If developer license is revoked, but artifact is NOT revoked, customer runtime STAYS ALIVE!
    if (params.isDeveloperLicenseRevoked) {
      return {
        allowed: true,
        reason: 'CUSTOMER_RUNTIME_ALLOWED_UNDER_PRINCIPLE_7: Developer license revocation does not affect deployed customer runtime when artifact is unrevoked.',
      };
    }

    return { allowed: true, reason: 'CUSTOMER_RUNTIME_AUTHORIZED' };
  }

  // ── 7.5 Zero-PII Assertion ───────────────────────────────────────────────

  /**
   * PRINCIPLE 6: Asserts that any payload destined for Mother Core
   * contains ZERO operational customer PII.
   */
  public static assertZeroPIIForMotherCore(payload: Record<string, unknown>): void {
    const forbidden = ['rawPrompt', 'responseContent', 'customerData', 'pii', 'customerEmail', 'customerName'];
    for (const key of forbidden) {
      if (key in payload) {
        throw new DesktopConstitutionalViolationError(
          'ZERO_PII_VIOLATION',
          `Payload contains forbidden PII field [${key}]. Mother Core NEVER receives operational customer data.`
        );
      }
    }
  }

  // ── 7.6 Cross-Tenant Isolation ───────────────────────────────────────────

  /**
   * PRINCIPLE 5: Asserts that a data access request is within tenant scope.
   */
  public static assertTenantIsolation(requestingOwnerId: string, dataOwnerId: string): void {
    if (requestingOwnerId !== dataOwnerId) {
      throw new DesktopConstitutionalViolationError(
        'CROSS_TENANT_VIOLATION',
        `Cross-tenant access denied. Requesting owner [${requestingOwnerId}] attempted to access data owned by [${dataOwnerId}].`
      );
    }
  }
}

// ============================================================================
// 8. CONSTITUTIONAL VIOLATION ERROR
// ============================================================================

export type DesktopViolationCode =
  | 'BOUNDARY_VIOLATION'
  | 'ZERO_PII_VIOLATION'
  | 'CROSS_TENANT_VIOLATION'
  | 'SIGNATURE_VIOLATION'
  | 'REVOCATION_VIOLATION'
  | 'OFFLINE_OPERATION_BLOCKED';

export class DesktopConstitutionalViolationError extends Error {
  public readonly code: DesktopViolationCode;
  public readonly principle: string;
  public readonly timestamp: string;

  constructor(code: DesktopViolationCode, message: string) {
    super(`[DESKTOP_CONSTITUTIONAL_VIOLATION][${code}] ${message}`);
    this.name = 'DesktopConstitutionalViolationError';
    this.code = code;
    this.principle = message;
    this.timestamp = new Date().toISOString();
  }
}

// ============================================================================
// 9. DATA BOUNDARY SPECIFICATION (Static Registry)
// ============================================================================

export const DESKTOP_DATA_BOUNDARY = Object.freeze({
  MOTHER_CORE_STORES: Object.freeze([
    'Developer Identity (hash only)',
    'License Records',
    'Entitlement Records',
    'Product Registry & Manifests',
    'Release Metadata',
    'Deployment Bindings',
    'Revocation Records (CRL)',
    'Commercial Settlement Records',
    'Telemetry Metadata (Zero-PII: tokens, duration, status only)',
  ] as const),

  DEVELOPER_DESKTOP_LOCAL: Object.freeze([
    'Developer Workspace (Agents/Skills/Workflows/Swarms — Draft)',
    'Local Sandbox State',
    'Build Artifacts (before upload to Mother Core)',
    'Cached Entitlement (temporary — refreshed from Mother Core)',
    'Local CRL Cache',
    'BYOK Keys (in local SecretVaultEngine — NEVER sent to Core)',
  ] as const),

  CUSTOMER_RUNTIME_LOCAL: Object.freeze([
    'Customer Operational Data & PII (NEVER sent to any party)',
    'Business Domain State',
    'ERP / Database Data',
    'Connection Credentials (via local SecretVaultEngine)',
    'Execution History (local forensic only)',
  ] as const),
} as const);

// ============================================================================
// 10. DESKTOP CAPABILITY IMMUTABLE SEPARATION TABLE
// ============================================================================

export const DESKTOP_CAPABILITY_SEPARATION = Object.freeze({
  DEVELOPER_DESKTOP_CAN: Object.freeze([
    'Build Agents, Skills, Tools, Workflows, Swarms',
    'Run Sandbox Execution',
    'Configure BYOK (local vault only)',
    'Sign and Export Artifacts',
    'Publish to Marketplace (if entitled)',
    'Access Model Gateway',
    'View own Workspace only',
  ] as const),

  DEVELOPER_DESKTOP_CANNOT: Object.freeze([
    'Access customer operational data',
    'Bypass Business Approval',
    'Self-grant Entitlements',
    'Access Enterprise systems directly (raw)',
    'Access other developer workspaces (cross-tenant)',
  ] as const),

  BUSINESS_DESKTOP_CAN: Object.freeze([
    'Access Business Chat Interface',
    'Use Domain Capabilities (within entitlement)',
    'View own organisation data only',
    'Export result data (not agent artifacts)',
    'Approve/Reject Connection requests (if authority granted)',
  ] as const),

  BUSINESS_DESKTOP_CANNOT: Object.freeze([
    'Build or modify Zoon assets (Agents/Skills/etc.)',
    'Access Developer Workspace',
    'Publish to Marketplace',
    'Modify Connection Scopes (ZCA authority only)',
    'Access other organisation data (cross-tenant)',
  ] as const),

  CONNECT_ADMIN_CAN: Object.freeze([
    'Register and manage external system connections',
    'Define Connection Scopes and policies',
    'Approve or reject Integration Requests',
    'View connection status and health',
  ] as const),

  CONNECT_ADMIN_CANNOT: Object.freeze([
    'Decide what the business needs (Business Owner authority)',
    'Build or modify Zoon assets',
    'Access Credential raw values (proxied via Credential Broker)',
    'Grant Licenses or Entitlements (Mother Core only)',
  ] as const),
} as const);
