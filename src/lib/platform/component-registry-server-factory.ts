import "server-only";

import type { NextRequest } from "next/server";
import { resolveCurrentPlatformPrincipal } from "@/lib/auth/resolve-current-platform-principal";
import { ComponentSigningService } from "@/core/component-registry/p2-index";
import {
  ComponentReleaseResolver,
  type ComponentSignatureVerifier,
  issueVerifiedResolverContextFromTrustedServerPrincipal,
  type VerifiedResolverContext,
} from "@/core/component-registry/p3-index";
import { ArtifactCertificationServiceV1 } from "@/core/mother-core/artifact-certification-v1-service";
import type {
  CryptoEnvironment,
  CryptoProvider,
} from "@/core/security/crypto-provider-contract";
import { PgComponentRegistryRepository } from "./pg-component-registry-repository";
import { PgTrustAnchorResolver } from "./pg-trust-anchor-resolver";

/**
 * Trusted server-only composition root for ZOON Component Registry (P3-3).
 *
 * Security invariants:
 * - Never exports a factory that accepts an arbitrary `authUserId` UUID.
 * - Always resolves identity through `resolveCurrentPlatformPrincipal(request)`
 *   (Zoon Auth session -> canonical `identity.users.id`).
 * - Stores the verified `authUserId` inside a module-private `WeakMap` keyed by
 *   the brand-protected `VerifiedResolverContext`, so any forged or foreign
 *   context fails closed (`AUTHORIZATION_DENIED`) before reaching PostgreSQL.
 * - `organizationId` is an optional scope hint only; PostgreSQL RLS and
 *   SECURITY DEFINER functions independently re-verify membership and authority.
 */

const verifiedAuthSubjects = new WeakMap<VerifiedResolverContext, string>();

export interface AuthenticatedComponentRegistrySession {
  readonly context: VerifiedResolverContext;
  readonly repository: PgComponentRegistryRepository;
  readonly trustAnchorResolver: PgTrustAnchorResolver;
  readonly certificationService?: ArtifactCertificationServiceV1;
  readonly signingService?: ComponentSigningService;
  readonly resolver: ComponentReleaseResolver;
}

export interface CreateComponentRegistrySessionOptions {
  /**
   * Optional organization scope hint for organization-level operations.
   * Does NOT grant authorization; database RLS/functions always re-verify.
   */
  readonly organizationId?: string | null;
  /**
   * Target cryptographic environment for trust-anchor lookups.
   * Defaults to `cryptoProvider.environment` when provided, otherwise `"test"`
   * only outside production or `"production"` when `NODE_ENV === "production"`.
   */
  readonly environment?: CryptoEnvironment;
  /**
   * Optional server-side CryptoProvider for signing and cryptographic verification.
   */
  readonly cryptoProvider?: CryptoProvider;
  /**
   * Optional explicit signature verifier when resolving without a signing provider.
   */
  readonly signatureVerifier?: ComponentSignatureVerifier;
  /**
   * Optional deterministic timestamp injected for server-side audit metadata.
   */
  readonly authenticatedAt?: string;
}

const FAIL_CLOSED_SIGNATURE_VERIFIER: ComponentSignatureVerifier = {
  async verifySignatureRecord() {
    return {
      valid: false,
      code: "CRYPTOGRAPHIC_VERIFICATION_FAILED",
      reason: "NO_CRYPTO_PROVIDER_CONFIGURED_FOR_SIGNATURE_VERIFICATION",
    };
  },
};

function resolveDefaultEnvironment(
  explicit?: CryptoEnvironment,
  provider?: CryptoProvider
): CryptoEnvironment {
  if (explicit) {
    return explicit;
  }
  if (provider) {
    return provider.environment;
  }
  return process.env.NODE_ENV === "production" ? "production" : "test";
}

/**
 * Authenticates the incoming HTTP request via Zoon Auth and constructs a
 * session-bound persistent Component Registry toolchain.
 *
 * Returns `null` when the request is unauthenticated.
 */
export async function createComponentRegistrySessionFromRequest(
  request: NextRequest,
  options?: CreateComponentRegistrySessionOptions
): Promise<AuthenticatedComponentRegistrySession | null> {
  const resolved = await resolveCurrentPlatformPrincipal(request);
  if (!resolved) {
    return null;
  }

  const { principal, verifiedAuthUserId } = resolved;
  const authenticatedAt = options?.authenticatedAt ?? new Date().toISOString();

  const context = issueVerifiedResolverContextFromTrustedServerPrincipal({
    actorUserId: principal.userId,
    organizationId: options?.organizationId ?? null,
    isPlatformOperator: principal.platformRoles.length > 0,
    permissions: principal.permissions.map((perm) => perm.key),
    authenticationSource: "ZOON_SERVER_AUTH",
    authenticatedAt,
  });

  // Bind the verified Zoon Auth UUID exclusively to this issued context object.
  verifiedAuthSubjects.set(context, verifiedAuthUserId);

  const repository = new PgComponentRegistryRepository({
    resolveVerifiedAuthUserId: async (ctx) =>
      verifiedAuthSubjects.get(ctx) ?? null,
  });

  const environment = resolveDefaultEnvironment(
    options?.environment,
    options?.cryptoProvider
  );
  const trustAnchorResolver = new PgTrustAnchorResolver(
    environment,
    verifiedAuthUserId
  );

  let certificationService: ArtifactCertificationServiceV1 | undefined;
  let signingService: ComponentSigningService | undefined;
  let activeVerifier: ComponentSignatureVerifier =
    options?.signatureVerifier ?? FAIL_CLOSED_SIGNATURE_VERIFIER;

  if (options?.cryptoProvider) {
    certificationService = new ArtifactCertificationServiceV1(
      options.cryptoProvider,
      trustAnchorResolver
    );
    signingService = new ComponentSigningService(
      options.cryptoProvider,
      certificationService
    );
    activeVerifier = signingService;
  }

  const resolver = new ComponentReleaseResolver(repository, activeVerifier);

  return Object.freeze({
    context,
    repository,
    trustAnchorResolver,
    ...(certificationService ? { certificationService } : {}),
    ...(signingService ? { signingService } : {}),
    resolver,
  });
}
