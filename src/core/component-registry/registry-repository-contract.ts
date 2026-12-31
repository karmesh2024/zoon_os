import { z } from "zod";
import {
  ComponentIdentity,
  ComponentLifecycleState,
  ComponentReference,
  ComponentType,
  ReleaseIdentity,
  RightsScope,
  StateTransitionRecord,
  UuidSchema,
} from "./index";
import {
  ComponentLegalPayload,
  ComponentSignatureRecord,
  PublisherIdentity,
  SigningTrustLevel,
  VerifyComponentSignatureResult,
} from "./p2-index";

/**
 * ZOON — Component Registry v1.2 (P3-1 Repository Contracts & Resolve Types)
 *
 * Pure persistence boundary contracts reusing P1 and P2 definitions directly:
 * - Zero SQL, zero Supabase imports, zero `mc_*` legacy models.
 * - Authenticated caller context is brand-protected so untrusted input cannot
 *   forge caller identity into Resolve.
 * - Resolve strictly distinguishes:
 *     RESOLVED | UNRESOLVABLE_REFERENCE | CONTENT_UNAVAILABLE | DIGEST_MISMATCH
 * - Integrity failures clearly separate `CONTENT_INTEGRITY` diagnostics from
 *   `SIGNATURE_AND_TRUST` diagnostics with extensible structured metadata.
 */

const VERIFIED_RESOLVER_CONTEXT_BRAND = Symbol(
  "zoon.component_registry.verified_resolver_context"
);

export const AuthenticatedResolverPrincipalSchema = z
  .object({
    actorUserId: UuidSchema,
    organizationId: UuidSchema.nullable(),
    isPlatformOperator: z.boolean(),
    permissions: z.array(z.string().trim().min(1).max(120)).readonly(),
    authenticationSource: z.literal("ZOON_SERVER_AUTH"),
    authenticatedAt: z.string().datetime({ offset: true }),
  })
  .strict();

export type AuthenticatedResolverPrincipal = z.infer<
  typeof AuthenticatedResolverPrincipalSchema
>;

/**
 * Brand-protected context proving the principal was derived on the server by
 * Zoon Auth rather than supplied by untrusted client request fields.
 */
export interface VerifiedResolverContext {
  readonly [VERIFIED_RESOLVER_CONTEXT_BRAND]: true;
  readonly principal: AuthenticatedResolverPrincipal;
}

/**
 * Issues a VerifiedResolverContext strictly from a server-verified principal.
 * Callers MUST resolve `principal` from Zoon Auth and authoritative roles
 * before invoking this factory. Never pass raw client JSON directly here.
 */
export function issueVerifiedResolverContextFromTrustedServerPrincipal(
  principalInput: AuthenticatedResolverPrincipal
): VerifiedResolverContext {
  const parsed = AuthenticatedResolverPrincipalSchema.safeParse(principalInput);
  if (!parsed.success) {
    throw new Error(
      `INVALID_RESOLVER_PRINCIPAL: ${parsed.error.issues
        .map((i) => `${i.path.join(".") || "$root"}: ${i.message}`)
        .join("; ")}`
    );
  }
  const frozenPrincipal = Object.freeze({
    ...parsed.data,
    permissions: Object.freeze([...parsed.data.permissions]),
  });
  return Object.freeze({
    [VERIFIED_RESOLVER_CONTEXT_BRAND]: true as const,
    principal: frozenPrincipal,
  });
}

export function isVerifiedResolverContext(
  value: unknown
): value is VerifiedResolverContext {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as Record<PropertyKey, unknown>)[VERIFIED_RESOLVER_CONTEXT_BRAND] === true &&
    AuthenticatedResolverPrincipalSchema.safeParse(
      (value as { principal?: unknown }).principal
    ).success
  );
}

export interface StoredComponentRecord {
  readonly componentId: string;
  readonly componentIdentity: ComponentIdentity;
  readonly publisherIdentity: PublisherIdentity;
  readonly displayName: string;
  readonly description: string;
  readonly createdByUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StoredComponentReleaseRecord {
  readonly releaseId: string;
  readonly componentId: string;
  readonly componentIdentity: ComponentIdentity;
  readonly releaseIdentity: ReleaseIdentity;
  readonly publisherIdentity: PublisherIdentity;
  readonly lifecycleState: ComponentLifecycleState;
  readonly payloadFormat: string;
  readonly legalPayloadDigest: string | null;
  readonly contentStorageRef: string | null;
  readonly dependencyClosureStatus: "EMPTY" | "SEALED";
  readonly dependencyClosureDigest: string | null;
  readonly executableMode: "NOT_APPLICABLE" | "EXECUTABLE";
  readonly sourceDigest: string | null;
  readonly artifactDigest: string | null;
  readonly rightsScope: RightsScope;
  readonly validatedAt: string | null;
  readonly createdByUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type RepositoryReleaseLookupResult =
  | { readonly status: "FOUND"; readonly record: StoredComponentReleaseRecord }
  | { readonly status: "NOT_FOUND" }
  | { readonly status: "ACCESS_DENIED" };

export type RepositoryContentLoadResult =
  | {
      readonly status: "AVAILABLE";
      readonly canonicalPayloadJson: string;
      readonly contentStorageRef: string | null;
    }
  | { readonly status: "UNAVAILABLE"; readonly reason: string };

export interface RepositoryWriteError {
  readonly code:
    | "IDEMPOTENCY_CONFLICT"
    | "RELEASE_ALREADY_EXISTS"
    | "INVALID_STATE_TRANSITION"
    | "IMMUTABLE_POST_VALIDATION_MUTATION"
    | "AUTHORIZATION_DENIED"
    | "TRUST_ANCHOR_UNAVAILABLE"
    | "REPOSITORY_UNAVAILABLE";
  readonly message: string;
}

export type RepositoryWriteResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: RepositoryWriteError };

/**
 * Abstract persistence contract for P3 durable storage adapters.
 * Implementations (PostgreSQL 17 / Supabase in P3-2/P3-3) enforce RLS,
 * transactions, append-only transition ledgers, and post-VALIDATED immutability.
 */
export interface ComponentRegistryRepository {
  createDraft(input: {
    readonly context: VerifiedResolverContext;
    readonly idempotencyKey: string;
    readonly initialTransition: StateTransitionRecord;
    readonly payload: ComponentLegalPayload;
    readonly canonicalPayloadJson: string;
  }): Promise<RepositoryWriteResult<StoredComponentReleaseRecord>>;

  updateDraft(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
    readonly idempotencyKey: string;
    readonly payload: ComponentLegalPayload;
    readonly canonicalPayloadJson: string;
  }): Promise<RepositoryWriteResult<StoredComponentReleaseRecord>>;

  transitionReleaseState(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
    readonly idempotencyKey: string;
    readonly transition: StateTransitionRecord;
    readonly legalPayloadDigest?: string;
    readonly validatedAt?: string;
  }): Promise<RepositoryWriteResult<StoredComponentReleaseRecord>>;

  attachSignatureRecord(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
    readonly idempotencyKey: string;
    readonly signatureRecord: ComponentSignatureRecord;
    readonly transition: StateTransitionRecord;
  }): Promise<RepositoryWriteResult<StoredComponentReleaseRecord>>;

  getReleaseById(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
  }): Promise<RepositoryReleaseLookupResult>;

  getReleaseForResolve(input: {
    readonly context: VerifiedResolverContext;
    readonly reference: ComponentReference;
  }): Promise<RepositoryReleaseLookupResult>;

  loadReleaseContent(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
    readonly contentStorageRef: string | null;
  }): Promise<RepositoryContentLoadResult>;

  getSignatureRecord(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
  }): Promise<ComponentSignatureRecord | null>;

  listTransitionHistory(input: {
    readonly context: VerifiedResolverContext;
    readonly releaseId: string;
  }): Promise<readonly StateTransitionRecord[]>;
}

/**
 * Abstraction over P2 ComponentSigningService verification so Resolve stays
 * pure and testable without forcing `server-only` crypto setup in unit tests.
 */
export interface ComponentSignatureVerifier {
  verifySignatureRecord(input: {
    readonly payload: unknown;
    readonly signatureRecord: ComponentSignatureRecord;
    readonly requireProductionTrust?: boolean;
  }): Promise<VerifyComponentSignatureResult>;
}

export type ContentIntegrityReasonCode =
  | "CONTENT_PARSE_FAILED"
  | "PAYLOAD_SCHEMA_INVALID"
  | "PAYLOAD_CANONICALIZATION_FAILED"
  | "STORED_IDENTITY_MISMATCH"
  | "CONTENT_DIGEST_MISMATCH"
  | "EXPECTED_DIGEST_MISMATCH";

export type SignatureTrustReasonCode =
  | "SIGNATURE_RECORD_MISSING"
  | "SIGNATURE_VERIFICATION_FAILED"
  | "SIGNATURE_IDENTITY_MISMATCH"
  | "TRUST_ANCHOR_INVALID_OR_REVOKED"
  | "PRODUCTION_TRUST_REQUIRED"
  | "PROVIDER_METADATA_MISMATCH";

export type IntegrityFailureDiagnostic =
  | {
      readonly category: "CONTENT_INTEGRITY";
      readonly reasonCode: ContentIntegrityReasonCode;
      readonly message: string;
      readonly details?: Readonly<Record<string, string | number | boolean | null>>;
    }
  | {
      readonly category: "SIGNATURE_AND_TRUST";
      readonly reasonCode: SignatureTrustReasonCode;
      readonly message: string;
      readonly details?: Readonly<Record<string, string | number | boolean | null>>;
    };

export type UnresolvableReasonCode =
  | "INVALID_REFERENCE"
  | "UNAUTHENTICATED_CONTEXT"
  | "NOT_FOUND"
  | "ACCESS_DENIED"
  | "STATE_NOT_RESOLVABLE";

export interface ResolveComponentPolicy {
  readonly allowedStates?: readonly ComponentLifecycleState[];
  readonly requireSignature?: boolean;
  readonly requireProductionTrust?: boolean;
  readonly allowPrivateOrgCrossAccessForPlatform?: boolean;
  readonly requiredComponentType?: ComponentType;
}

export type ComponentResolveResult =
  | {
      readonly status: "RESOLVED";
      readonly record: StoredComponentReleaseRecord;
      readonly payload: ComponentLegalPayload;
      readonly legalPayloadDigest: string;
      readonly signatureRecord: ComponentSignatureRecord | null;
      readonly trustLevel: SigningTrustLevel | null;
    }
  | {
      readonly status: "UNRESOLVABLE_REFERENCE";
      readonly reasonCode: UnresolvableReasonCode;
      readonly message: string;
    }
  | {
      readonly status: "CONTENT_UNAVAILABLE";
      readonly releaseId: string;
      readonly reference: ComponentReference;
      readonly message: string;
      readonly contentStorageRef: string | null;
    }
  | {
      readonly status: "DIGEST_MISMATCH";
      readonly releaseId: string;
      readonly reference: ComponentReference;
      readonly diagnostic: IntegrityFailureDiagnostic;
    };
