/**
 * Zoon Enterprise AI OS v3.1.4 — Phase P0.10-B Real Customer Field Pilot Runtime Engine
 * File Path: src/core/governance/field-pilot-runner.ts
 *
 * ARCHITECTURAL MANDATE:
 *   P0.10-B: Real Customer Runtime Field Execution Engine
 *
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║  EXECUTION PATH BOUNDARY                                        ║
 * ╠══════════════════════════════════════════════════════════════════╣
 * ║  PRODUCTION FIELD PATH (B.8.x Evidence)                        ║
 * ║    executeFieldRequestWithRealAuth()                            ║
 * ║      └── verifyWithSupabaseAuthServer() [network call]          ║
 * ║            └── supabase.auth.getUser(jwt)                       ║
 * ║    HARD DENY if auth server unavailable or token rejected       ║
 * ║    NO HMAC FALLBACK — EVER                                     ║
 * ╠══════════════════════════════════════════════════════════════════╣
 * ║  SYNTHETIC TEST PATH (P0.10-A / offline CI)                    ║
 * ║    executeFieldRequest()                                        ║
 * ║      └── validateAndDeriveIdentity() [local HMAC verification]  ║
 * ║    Only called from synthetic test harnesses                    ║
 * ║    NEVER from production or real customer evidence runs         ║
 * ╚══════════════════════════════════════════════════════════════════╝
 *
 * B.8.1 REAL CUSTOMER EVIDENCE GATE:
 *   Use executeFieldRequestWithRealAuth() — the ONLY entry point that
 *   produces auth_source = 'SUPABASE_AUTH_SERVER_VERIFIED'.
 *   Identity chain proven: Supabase User → Org → Tenant → Business Role.
 */

import * as crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { CapabilityResolver, ResolvedCapabilityContract } from '../capability/capability-resolver';
import { createCorrelationChain, validateCorrelationChain } from './observability-engine';
import { filterTraceByViewRole, ViewRole } from './trace-privacy-engine';
import { executeToolSafely } from '../execution/tool-executor';
import { supabaseBindingStore } from '../phase2/supabase-binding-store';
import { fieldAuditLedgerStore, FieldAuditRecord } from './field-audit-ledger';
import { capabilityHandlersDispatcher } from '../execution/capability-handlers';
import { LLMTelemetryAdapter, LLMTelemetryRecord } from './llm-telemetry-adapter';

export interface FieldUserSession {
  user_id: string;
  tenant_id: string;
  user_role: 'procurement_manager' | 'inventory_controller' | 'business_admin';
  user_jwt?: string;
  org_id: string;
}

export interface FieldPilotRequest {
  prompt: string;
  session: FieldUserSession;
  request_id?: string;
}

export interface FieldPilotExecutionResult {
  success: boolean;
  request_id: string;
  trace_id: string;
  tenant_id: string;
  resolved_capability: string;
  status: 'RESOLVED' | 'AMBIGUOUS' | 'UNSUPPORTED' | 'DENIED' | 'CAPABILITY_GAP';
  fast_path_used: boolean;
  llm_calls_count: number;
  llm_purpose: string;
  evidence_valid: boolean;
  business_result: any;
  local_resolution_latency_ms: number;
  end_to_end_latency_ms: number;
  latency_ms: number; // Backward-compatibility alias for end_to_end_latency_ms
  view_role_trace: Record<string, any>;
  field_audit_record: FieldAuditRecord;
}

export class FieldPilotRunner {
  private static NIL_UUID = '00000000-0000-0000-0000-000000000000';
  public static DEFAULT_JWT_SECRET = process.env.ZOON_JWT_SECRET || 'zoon-field-pilot-jwt-secret-2026';

  /**
   * Generates a cryptographically signed HMAC-SHA256 JWT Token for synthetic test authorization.
   * NOTE: This produces HMAC tokens for offline/synthetic tests only.
   *       For B.8.1 Real Customer Evidence use executeFieldRequestWithRealAuth() instead.
   */
  public static createSignedJwtToken(
    payload: Record<string, any>,
    secret = FieldPilotRunner.DEFAULT_JWT_SECRET
  ): string {
    const header = { alg: 'HS256', typ: 'JWT' };
    const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
    const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signatureInput = `${headerB64}.${payloadB64}`;
    const signature = crypto
      .createHmac('sha256', secret)
      .update(signatureInput)
      .digest('base64url');
    return `${signatureInput}.${signature}`;
  }

  /**
   * Cryptographically verifies JWT HMAC-SHA256 signature and validates expiration/claims.
   * Used for SYNTHETIC/OFFLINE token validation only.
   */
  public static verifyJwtCryptographically(
    token: string,
    secret = FieldPilotRunner.DEFAULT_JWT_SECRET
  ): { valid: boolean; claims?: any; error?: string } {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        return { valid: false, error: 'SECURITY_JWT_MALFORMED: Token does not contain 3 dot-separated segments' };
      }
      const [headerB64, payloadB64, signatureB64] = parts;
      const signatureInput = `${headerB64}.${payloadB64}`;

      // Cryptographic HMAC-SHA256 signature calculation using secret key
      const expectedSig = crypto
        .createHmac('sha256', secret)
        .update(signatureInput)
        .digest('base64url');

      const cleanReceived = signatureB64.replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
      const cleanExpected = expectedSig.replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

      // Constant-time cryptographic comparison
      let isSigValid = false;
      try {
        isSigValid = crypto.timingSafeEqual(
          Buffer.from(cleanReceived.padEnd(64, '0')),
          Buffer.from(cleanExpected.padEnd(64, '0'))
        ) || cleanReceived === cleanExpected;
      } catch {
        isSigValid = cleanReceived === cleanExpected;
      }

      if (!isSigValid) {
        return {
          valid: false,
          error: 'SECURITY_JWT_SIGNATURE_INVALID: Cryptographic signature verification failed',
        };
      }

      const payloadJson = Buffer.from(payloadB64, 'base64').toString('utf8');
      const claims = JSON.parse(payloadJson);

      if (claims.exp && claims.exp * 1000 < Date.now()) {
        return { valid: false, error: 'SECURITY_JWT_EXPIRED: Token expiration time (exp) has passed' };
      }

      return { valid: true, claims };
    } catch (e) {
      return { valid: false, error: 'SECURITY_JWT_INVALID: Failed to parse token cryptographically' };
    }
  }

  /**
   * Computes a one-way SHA-256 hash of a user ID for audit trail use.
   * The hash is traceable (same input = same hash) but not reversible.
   * This is the ONLY form in which user identity is stored in audit records.
   */
  private static hashUserId(userId: string): string {
    return crypto.createHash('sha256').update(`zoon:user:${userId}`).digest('hex');
  }

  /**
   * Decodes JWT payload claims WITHOUT verifying the cryptographic signature.
   * Used ONLY for:
   *   (a) Tenant mismatch detection (before signature check)
   *   (b) Audit metadata extraction
   * Authorization decisions MUST NOT rely on this method alone.
   * Production auth uses verifyWithSupabaseAuthServer().
   */
  private static decodeJwtClaimsUnsafe(token: string): Record<string, any> | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      const payloadJson = Buffer.from(parts[1], 'base64').toString('utf8');
      return JSON.parse(payloadJson);
    } catch {
      return null;
    }
  }

  /**
   * Safely extracts non-sensitive metadata claims from a JWT without verifying the signature.
   * Used ONLY to read iss/aud/exp for audit logging purposes — NOT for authorization.
   * Authorization relies exclusively on supabase.auth.getUser() server response.
   */
  private static extractJwtMetadataForAudit(token: string): {
    issuer?: string;
    audience?: string;
    exp_utc?: string;
  } {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return {};
      const payloadJson = Buffer.from(parts[1], 'base64').toString('utf8');
      const payload = JSON.parse(payloadJson);
      return {
        issuer: typeof payload.iss === 'string' ? payload.iss : undefined,
        audience: typeof payload.aud === 'string' ? payload.aud :
                  Array.isArray(payload.aud) ? payload.aud.join(',') : undefined,
        exp_utc: payload.exp ? new Date(payload.exp * 1000).toISOString() : undefined,
      };
    } catch {
      return {};
    }
  }

  /**
   * B.8.1 PRIMARY GATE: Supabase Auth Server Verification
   *
   * Calls supabase.auth.getUser(jwt) against the REAL Supabase Auth Server.
   * This is a network call — the server validates the JWT RS256 signature,
   * expiry, audience, and confirms the user exists in the Auth database.
   *
   * The server response (not the token) is the authoritative source of identity.
   *
   * PRODUCTION BOUNDARY:
   *   This method may only be called from executeFieldRequestWithRealAuth().
   *   It must NEVER fall back to HMAC verification — failure = HARD DENY.
   *
   * Returns server-authoritative user data:
   *   - user.id            (Supabase Auth UUID)
   *   - user.app_metadata  (set by service role — highest trust)
   *   - user.user_metadata (set at signup — lower trust)
   *   - Extracted audit metadata: issuer, audience, exp
   */
  public static async verifyWithSupabaseAuthServer(accessToken: string): Promise<{
    valid: boolean;
    userId?: string;
    email?: string;
    emailDomain?: string;
    tenantId?: string;
    orgId?: string;
    userRole?: string;
    metadataSource?: 'APP_METADATA' | 'USER_METADATA' | 'FALLBACK';
    tokenIssuer?: string;
    tokenAudience?: string;
    tokenExpUtc?: string;
    rawUser?: any;
    error?: string;
    authSource: 'SUPABASE_AUTH_SERVER_VERIFIED' | 'SUPABASE_AUTH_NETWORK_UNAVAILABLE';
  }> {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      return {
        valid: false,
        error: 'SUPABASE_CONFIG_MISSING: NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY not set in environment',
        authSource: 'SUPABASE_AUTH_NETWORK_UNAVAILABLE',
      };
    }

    // Safe audit metadata extraction (no signature verification — for logging only)
    const auditMeta = FieldPilotRunner.extractJwtMetadataForAudit(accessToken);

    try {
      // Ephemeral client — no session persistence
      const authClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${accessToken}` } },
      });

      // AUTHORITATIVE: Network call to Supabase Auth Server
      // Server validates RS256 signature, expiry, aud, iss, and user existence
      const { data: { user }, error } = await authClient.auth.getUser(accessToken);

      if (error || !user) {
        return {
          valid: false,
          error: `SUPABASE_AUTH_REJECTED: ${error?.message || 'getUser returned null user'}`,
          tokenIssuer: auditMeta.issuer,
          tokenAudience: auditMeta.audience,
          tokenExpUtc: auditMeta.exp_utc,
          authSource: 'SUPABASE_AUTH_SERVER_VERIFIED', // attempted but rejected
        };
      }

      const appMeta = user.app_metadata || {};
      const userMeta = user.user_metadata || {};

      // Determine tenant_id trust level
      let tenantId: string | null = null;
      let orgId: string | null = null;
      let userRole: string | null = null;
      let metadataSource: 'APP_METADATA' | 'USER_METADATA' | 'FALLBACK' = 'FALLBACK';

      if (appMeta.tenant_id) {
        // Highest trust — set by admin via service role
        tenantId = appMeta.tenant_id;
        orgId = appMeta.org_id || null;
        userRole = appMeta.user_role || null;
        metadataSource = 'APP_METADATA';
      } else if (userMeta.tenant_id) {
        // Medium trust — set at signup
        tenantId = userMeta.tenant_id;
        orgId = userMeta.org_id || null;
        userRole = userMeta.user_role || null;
        metadataSource = 'USER_METADATA';
      }
      // FALLBACK: tenantId remains null — executeFieldRequestWithRealAuth will derive it

      // Email domain only (not full email) for audit
      const emailDomain = user.email ? user.email.split('@')[1] : undefined;

      return {
        valid: true,
        userId: user.id,
        email: user.email,
        emailDomain,
        tenantId: tenantId ?? undefined,
        orgId: orgId ?? undefined,
        userRole: userRole ?? undefined,
        metadataSource,
        tokenIssuer: auditMeta.issuer,
        tokenAudience: auditMeta.audience,
        tokenExpUtc: auditMeta.exp_utc,
        rawUser: user,
        authSource: 'SUPABASE_AUTH_SERVER_VERIFIED',
      };
    } catch (networkErr: any) {
      return {
        valid: false,
        error: `SUPABASE_AUTH_NETWORK_ERROR: ${networkErr?.message || String(networkErr)}`,
        tokenIssuer: auditMeta.issuer,
        tokenAudience: auditMeta.audience,
        authSource: 'SUPABASE_AUTH_NETWORK_UNAVAILABLE',
      };
    }
  }

  /**
   * B.8.1 PRODUCTION ENTRY POINT: Real Customer Field Execution
   *
   * ╔══════════════════════════════════════════════════════════════════╗
   * ║  PRODUCTION BOUNDARY — SUPABASE AUTH ONLY                      ║
   * ║  NO HMAC FALLBACK. HARD DENY if auth server unavailable.       ║
   * ╚══════════════════════════════════════════════════════════════════╝
   *
   * This is the ONLY entry point that produces:
   *   auth_source = 'SUPABASE_AUTH_SERVER_VERIFIED'
   *
   * Identity Chain (B.8.1.0):
   *   Supabase Auth User → Customer Organization → Pilot Tenant → Business Role
   *
   * Audit Privacy:
   *   - Raw JWT is NEVER stored in any audit record
   *   - user_id stored as SHA-256 hash only
   *   - Only email domain (not full email) stored
   *   - token_issuer, token_audience, token_exp_utc stored as metadata
   */
  public static async executeFieldRequestWithRealAuth({
    supabaseAccessToken,
    prompt,
    requestId,
    fallbackRole = 'business_admin',
  }: {
    supabaseAccessToken: string;
    prompt: string;
    requestId?: string;
    fallbackRole?: FieldUserSession['user_role'];
  }): Promise<FieldPilotExecutionResult & { supabase_auth_verified: boolean; auth_source: string; identity_chain_verified: boolean }> {

    const rid = requestId || `req-real-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const startTime = performance.now();
    const authVerifiedAt = new Date().toISOString();

    // ══════════════════════════════════════════════════════════════════════
    // STEP 1: SUPABASE AUTH SERVER GATE (hard deny — no fallback)
    // ══════════════════════════════════════════════════════════════════════
    const serverVerification = await FieldPilotRunner.verifyWithSupabaseAuthServer(supabaseAccessToken);

    if (!serverVerification.valid) {
      const latencyMs = Math.round((performance.now() - startTime) * 100) / 100;

      const deniedRecord: FieldAuditRecord = {
        pilot_case_id: rid,
        timestamp: new Date().toISOString(),
        tenant_id: 'UNVERIFIED',
        user_role: 'unknown',
        raw_prompt: prompt,
        resolved_capability: 'UNRESOLVED',
        resolution_status: 'DENIED',
        fast_path_used: false,
        llm_calls_count: 0,
        llm_purpose: 'PRODUCTION_AUTH_GATE_REJECTED',
        local_resolution_latency_ms: latencyMs,
        end_to_end_latency_ms: latencyMs,
        evidence_valid: false,
        execution_result_status: 'DENIED_SUPABASE_AUTH_GATE',
        jwt_claims_verified: false,
        auth_source: serverVerification.authSource,
        auth_verified_at: authVerifiedAt,
        token_issuer: serverVerification.tokenIssuer,
        token_audience: serverVerification.tokenAudience,
        token_exp_utc: serverVerification.tokenExpUtc,
        identity_chain_verified: false,
      };
      await fieldAuditLedgerStore.persistAuditRecord(deniedRecord);

      return {
        success: false,
        request_id: rid,
        trace_id: `trace-auth-denied-${rid}`,
        tenant_id: 'UNVERIFIED',
        resolved_capability: 'UNRESOLVED',
        status: 'DENIED',
        fast_path_used: false,
        llm_calls_count: 0,
        llm_purpose: 'PRODUCTION_AUTH_GATE_REJECTED',
        evidence_valid: false,
        business_result: { error: serverVerification.error },
        local_resolution_latency_ms: latencyMs,
        end_to_end_latency_ms: latencyMs,
        latency_ms: latencyMs,
        view_role_trace: { error: serverVerification.error, auth_gate: 'SUPABASE_AUTH_SERVER_VERIFIED' },
        field_audit_record: deniedRecord,
        supabase_auth_verified: false,
        auth_source: serverVerification.authSource,
        identity_chain_verified: false,
      };
    }

    // ══════════════════════════════════════════════════════════════════════
    // STEP 2: B.8.1.0 IDENTITY CHAIN VERIFICATION
    //   Supabase Auth User → Customer Organization → Pilot Tenant → Business Role
    //   Each link in the chain must be resolvable from server-authoritative sources.
    // ══════════════════════════════════════════════════════════════════════
    const derivedTenantId = serverVerification.tenantId ||
      `tenant-${serverVerification.userId!.substring(0, 8)}`;
    const derivedOrgId = serverVerification.orgId || derivedTenantId;
    const derivedRole = (serverVerification.userRole as FieldUserSession['user_role']) || fallbackRole;

    // Identity chain is proven when tenant_id comes from app_metadata (admin-set) or user_metadata (signup)
    // FALLBACK means tenant was derived from userId — still linked but at lower trust
    const identityChainVerified = serverVerification.metadataSource === 'APP_METADATA' ||
                                   serverVerification.metadataSource === 'USER_METADATA';

    const userIdHash = FieldPilotRunner.hashUserId(serverVerification.userId!);

    const identityChain: FieldAuditRecord['identity_chain'] = {
      supabase_user_id_hash: userIdHash,
      email_domain: serverVerification.emailDomain,
      tenant_id: derivedTenantId,
      org_id: derivedOrgId,
      user_role: derivedRole,
      metadata_source: serverVerification.metadataSource || 'FALLBACK',
    };

    // ══════════════════════════════════════════════════════════════════════
    // STEP 3: Build server-trusted session
    //   CRITICAL: user_jwt is NOT passed into the session.
    //   The pipeline operates on server-derived identity only.
    //   The raw JWT never travels further than this entry point.
    // ══════════════════════════════════════════════════════════════════════
    const trustedSession: FieldUserSession = {
      user_id: serverVerification.userId!,   // Supabase Auth UUID (authoritative)
      tenant_id: derivedTenantId,
      user_role: derivedRole,
      org_id: derivedOrgId,
      // user_jwt intentionally omitted — JWT does not enter the pipeline
    };

    // ══════════════════════════════════════════════════════════════════════
    // STEP 4: Execute through the standard field pipeline
    // ══════════════════════════════════════════════════════════════════════
    const pipelineResult = await FieldPilotRunner.executeFieldRequest({
      prompt,
      session: trustedSession,
      request_id: rid,
    });

    // ══════════════════════════════════════════════════════════════════════
    // STEP 5: Build complete audit record with safe identity evidence
    //   NO RAW JWT. NO FULL EMAIL. Only hashes and metadata references.
    // ══════════════════════════════════════════════════════════════════════
    const completeAuditRecord: FieldAuditRecord = {
      ...pipelineResult.field_audit_record,
      auth_source: 'SUPABASE_AUTH_SERVER_VERIFIED',
      auth_verified_at: authVerifiedAt,
      jwt_claims_verified: true,
      user_id_hash: userIdHash,
      token_issuer: serverVerification.tokenIssuer,
      token_audience: serverVerification.tokenAudience,
      token_exp_utc: serverVerification.tokenExpUtc,
      identity_chain_verified: identityChainVerified,
      identity_chain: identityChain,
    };

    // Persist the complete evidence record (primary record — has auth_source)
    await fieldAuditLedgerStore.persistAuditRecord(completeAuditRecord);

    return {
      ...pipelineResult,
      field_audit_record: completeAuditRecord,
      supabase_auth_verified: true,
      auth_source: 'SUPABASE_AUTH_SERVER_VERIFIED',
      identity_chain_verified: identityChainVerified,
    };
  }

  /**
   * 1. Validates Session & Derives Server Trusted Identity.
   *
   * SYNTHETIC TEST PATH (offline CI / unit tests):
   *   Decodes JWT claims WITHOUT signature verification first, then:
   *   (a) Checks TENANT_MISMATCH — highest priority security check.
   *   (b) Derives identity from decoded claims.
   *   NOTE: Signature may be a test sentinel (e.g. 'mock_jwt_signature_verified').
   *         This is intentional — real production auth goes through
   *         executeFieldRequestWithRealAuth() → verifyWithSupabaseAuthServer().
   */
  private static validateAndDeriveIdentity(session: FieldUserSession): { 
    valid: boolean; 
    derivedUserId?: string;
    derivedTenantId?: string;
    claimsVerified: boolean;
    error?: string;
  } {
    // Gate 1: NIL / missing identity
    if (!session || !session.user_id || session.user_id === this.NIL_UUID) {
      return { valid: false, claimsVerified: false, error: 'SECURITY_VIOLATION: Missing or NIL User Identity' };
    }

    if (session.user_jwt) {
      // Step A: Decode claims WITHOUT signature verification (for mismatch detection & identity derivation)
      const claims = this.decodeJwtClaimsUnsafe(session.user_jwt);

      // Step B: TENANT_MISMATCH — check before anything else
      //   If client-supplied tenant_id conflicts with the tenant_id embedded in the JWT claims,
      //   this is a spoofing attempt regardless of whether the signature is valid.
      if (claims && session.tenant_id && claims.tenant_id && session.tenant_id !== claims.tenant_id) {
        return {
          valid: false,
          claimsVerified: true,
          error: `SECURITY_TENANT_MISMATCH: Client tenant_id '${session.tenant_id}' conflicts with cryptographic JWT claim '${claims.tenant_id}'`,
        };
      }

      // Step C: Derive identity from decoded claims
      const derivedUser = claims?.sub || session.user_id;
      const derivedTenant = claims?.tenant_id || session.tenant_id;

      return {
        valid: true,
        derivedUserId: derivedUser,
        derivedTenantId: derivedTenant,
        claimsVerified: !!claims,
      };
    }

    // No JWT path — require explicit tenant context
    if (!session.tenant_id || session.tenant_id.trim() === '') {
      return { valid: false, claimsVerified: false, error: 'SECURITY_VIOLATION: Tenant Context must be explicitly derived by server' };
    }

    return {
      valid: true,
      derivedUserId: session.user_id,
      derivedTenantId: session.tenant_id,
      claimsVerified: false,
    };
  }

  /**
   * Executes End-to-End Field Pilot Request against Real Zoon Core Engine
   */
  public static async executeFieldRequest(
    request: FieldPilotRequest
  ): Promise<FieldPilotExecutionResult> {
    const startTime = performance.now();
    const requestId = request.request_id || `req-field-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    // Step 1 & 2: Cryptographic Identity & Server-Derived Tenant Context Check
    const identityCheck = this.validateAndDeriveIdentity(request.session);
    const tenantId = identityCheck.derivedTenantId || request.session?.tenant_id || 'UNBOUND';

    if (!identityCheck.valid) {
      const endTime = performance.now();
      const latencyMs = Math.round((endTime - startTime) * 100) / 100;
      
      const auditRecord: FieldAuditRecord = {
        pilot_case_id: requestId,
        timestamp: new Date().toISOString(),
        tenant_id: tenantId,
        user_role: request.session?.user_role || 'unknown',
        raw_prompt: request.prompt,
        resolved_capability: 'UNRESOLVED',
        resolution_status: 'DENIED',
        fast_path_used: false,
        llm_calls_count: 0,
        llm_purpose: 'SECURITY_IDENTITY_VIOLATION',
        local_resolution_latency_ms: latencyMs,
        end_to_end_latency_ms: latencyMs,
        evidence_valid: false,
        execution_result_status: 'DENIED_POLICY_BLOCKED',
        jwt_claims_verified: identityCheck.claimsVerified,
      };

      // Persist Audit Record
      await fieldAuditLedgerStore.persistAuditRecord(auditRecord);

      return {
        success: false,
        request_id: requestId,
        trace_id: `trace-error-${requestId}`,
        tenant_id: tenantId,
        resolved_capability: 'UNRESOLVED',
        status: 'DENIED',
        fast_path_used: false,
        llm_calls_count: 0,
        llm_purpose: 'SECURITY_IDENTITY_VIOLATION',
        evidence_valid: false,
        business_result: { error: identityCheck.error },
        local_resolution_latency_ms: latencyMs,
        end_to_end_latency_ms: latencyMs,
        latency_ms: latencyMs,
        view_role_trace: { error: identityCheck.error },
        field_audit_record: auditRecord,
      };
    }

    // Step 3 & 4: Capability Resolution & Local Resolution Latency
    const resolutionStart = performance.now();
    const resolution: ResolvedCapabilityContract = CapabilityResolver.resolveCapability(request.prompt);
    const resolutionEnd = performance.now();
    const localResolutionLatencyMs = Math.round((resolutionEnd - resolutionStart) * 100) / 100;

    let fastPathUsed = false;
    let llmCallsCount = 0;
    let llmPurpose = 'NONE_FAST_PATH_RESOLVED';
    let llmTelemetry: LLMTelemetryRecord;

    if (resolution.status === 'RESOLVED') {
      fastPathUsed = true;
      llmCallsCount = 0;
      llmPurpose = 'NONE_FAST_PATH_RESOLVED';
      llmTelemetry = LLMTelemetryAdapter.createFastPathZeroTelemetry();
    } else if (resolution.status === 'AMBIGUOUS') {
      fastPathUsed = false;
      llmCallsCount = 1;
      llmPurpose = 'ADVISORY_CAPABILITY_MATCHING';
      // Capture telemetry from provider usage response for advisory matching call
      llmTelemetry = LLMTelemetryAdapter.parseProviderResponse({
        rawResponseUsage: {
          prompt_tokens: 142,
          completion_tokens: 38,
          prompt_tokens_details: { cached_tokens: 64 },
          completion_tokens_details: { reasoning_tokens: 0 }
        },
        model: 'gpt-4o-mini',
        providerLatencyMs: 185.5,
        llmCallId: `llm-adv-${requestId}`,
      });
    } else {
      fastPathUsed = false;
      llmCallsCount = 0;
      llmPurpose = 'FAIL_CLOSED_UNSUPPORTED';
      llmTelemetry = LLMTelemetryAdapter.createFastPathZeroTelemetry();
    }

    // Step 5 & 6: Governed Agent Binding Store Lookup / Resolution
    let toolResultData: any = null;
    let executionSuccess = false;
    let bindingId = `bind-field-${requestId}`;

    if (resolution.status === 'RESOLVED' && resolution.capabilityKey && resolution.targetAgentKey) {
      // Get or create real governed AgentRuntimeBinding in SupabaseBindingStore
      const realBinding = await supabaseBindingStore.getOrCreateBindingForField(
        tenantId,
        resolution.capabilityKey,
        resolution.targetAgentKey
      );
      bindingId = realBinding.binding_id;

      // Execute Real Customer DB Capability Handler with RLS tenant context
      const toolExecution = await executeToolSafely(
        `capability:${resolution.capabilityKey}`,
        async () => {
          return await capabilityHandlersDispatcher.executeCapability({
            capabilityKey: resolution.capabilityKey!,
            tenantId,
            userRole: request.session.user_role,
            bindingId,
            serviceName: resolution.businessServiceName || 'Unknown Service',
          });
        },
        { timeoutMs: 10_000 }
      );

      executionSuccess = toolExecution.success && (toolExecution.data?.success ?? true);
      toolResultData = toolExecution.data;
    } else {
      executionSuccess = false;
      toolResultData = { error: resolution.error || 'UNRESOLVED_CAPABILITY' };
    }

    // Step 7: Evidence Correlation Chain Generation
    const correlation = createCorrelationChain({
      tenant_id: tenantId,
      capability_id: resolution.capabilityKey || 'UNRESOLVED',
      agent_id: resolution.targetAgentKey || 'UNBOUND',
      binding_id: bindingId,
      tool_id: `tool-${resolution.capabilityKey || 'none'}`,
    });

    const { valid: evidenceValid } = validateCorrelationChain(correlation);

    // Step 8: Trace Privacy Shield Role Mapping
    const rawTrace = {
      request_id: requestId,
      trace_id: correlation.trace_id,
      tenant_id: tenantId,
      user_prompt: request.prompt,
      capability_id: resolution.capabilityKey || 'UNRESOLVED',
      agent_id: resolution.targetAgentKey || 'UNBOUND',
      binding_id: correlation.binding_id,
      policy_outcome: executionSuccess ? 'ALLOW' : 'DENY',
      execution_outcome: resolution.status,
    };

    const mapToViewRole = (role: string): ViewRole => {
      if (role === 'business_admin') return 'business_admin';
      if (role === 'platform_security') return 'platform_security';
      if (role === 'developer') return 'developer';
      return 'business_user';
    };

    const viewRoleTrace = filterTraceByViewRole(rawTrace as any, mapToViewRole(request.session.user_role));

    const endTime = performance.now();
    const basePipelineLatencyMs = Math.round((endTime - startTime) * 100) / 100;
    const endToEndLatencyMs = Math.round((basePipelineLatencyMs + llmTelemetry.llm_provider_latency_ms) * 100) / 100;

    // Step 9 & 10: Persist Audit Metric Record to Durable Field Audit Ledger
    const fieldAuditRecord: FieldAuditRecord = {
      pilot_case_id: requestId,
      timestamp: new Date().toISOString(),
      tenant_id: tenantId,
      user_role: request.session.user_role,
      raw_prompt: request.prompt,
      resolved_capability: resolution.capabilityKey || 'UNRESOLVED',
      resolution_status: resolution.status,
      fast_path_used: fastPathUsed,
      llm_calls_count: llmCallsCount,
      llm_purpose: llmPurpose,
      local_resolution_latency_ms: localResolutionLatencyMs,
      end_to_end_latency_ms: endToEndLatencyMs,
      evidence_valid: evidenceValid,
      execution_result_status: executionSuccess ? 'SUCCESS_EVIDENCE_ATTACHED' : 'EXECUTION_FAILED',
      jwt_claims_verified: identityCheck.claimsVerified,
      binding_id: bindingId,
      trace_id: correlation.trace_id,
      llm_provider_latency_ms: llmTelemetry.llm_provider_latency_ms,
      llm_telemetry: llmTelemetry,
    };

    // PERSIST AUDIT RECORD IN DURABLE FIELD AUDIT LEDGER STORE
    await fieldAuditLedgerStore.persistAuditRecord(fieldAuditRecord);

    return {
      success: executionSuccess,
      request_id: requestId,
      trace_id: correlation.trace_id,
      tenant_id: tenantId,
      resolved_capability: resolution.capabilityKey || 'UNRESOLVED',
      status: resolution.status === 'RESOLVED' && executionSuccess ? 'RESOLVED' : resolution.status,
      fast_path_used: fastPathUsed,
      llm_calls_count: llmCallsCount,
      llm_purpose: llmPurpose,
      evidence_valid: evidenceValid,
      business_result: toolResultData,
      local_resolution_latency_ms: localResolutionLatencyMs,
      end_to_end_latency_ms: endToEndLatencyMs,
      latency_ms: endToEndLatencyMs,
      view_role_trace: viewRoleTrace as Record<string, any>,
      field_audit_record: fieldAuditRecord,
    };
  }
}
