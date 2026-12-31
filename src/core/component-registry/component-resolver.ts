import {
  ComponentLifecycleState,
  ComponentReference,
  validateComponentReference,
} from "./index";
import {
  computeComponentLegalDigest,
  validateComponentLegalPayload,
} from "./p2-index";
import {
  AuthenticatedResolverPrincipal,
  ComponentRegistryRepository,
  ComponentResolveResult,
  ComponentSignatureVerifier,
  isVerifiedResolverContext,
  ResolveComponentPolicy,
  SignatureTrustReasonCode,
  StoredComponentReleaseRecord,
  VerifiedResolverContext,
} from "./registry-repository-contract";

/**
 * ZOON — Component Registry v1.2 (P3-1 Resolve Foundation)
 *
 * Resolves a pinned ComponentReference under a verified server-side caller
 * context (`VerifiedResolverContext`) and strictly separates:
 * - `RESOLVED`
 * - `UNRESOLVABLE_REFERENCE` (invalid ref, unauthenticated context, missing,
 *   unauthorized scope, or disallowed lifecycle state)
 * - `CONTENT_UNAVAILABLE` (release record exists, content bytes unavailable)
 * - `DIGEST_MISMATCH` (integrity failure with explicit diagnostic category:
 *   `CONTENT_INTEGRITY` vs `SIGNATURE_AND_TRUST`)
 */

const DEFAULT_ALLOWED_STATES: readonly ComponentLifecycleState[] = [
  "PUBLISHED",
  "DEPRECATED",
];

const SIGNATURE_REQUIRED_STATES: ReadonlySet<ComponentLifecycleState> =
  new Set<ComponentLifecycleState>(["SIGNED", "PUBLISHED", "DEPRECATED", "REVOKED", "RETIRED"]);

function canAccessRightsScope(
  record: StoredComponentReleaseRecord,
  principal: AuthenticatedResolverPrincipal,
  policy: ResolveComponentPolicy
): boolean {
  const scope = record.rightsScope;
  if (scope.visibility === "MARKETPLACE_LISTED") {
    return true;
  }
  if (scope.visibility === "PLATFORM_INTERNAL") {
    if (principal.isPlatformOperator) {
      return true;
    }
    if (
      principal.organizationId !== null &&
      (principal.organizationId === record.componentIdentity.organizationId ||
        scope.allowedOrganizationIds.includes(principal.organizationId))
    ) {
      return true;
    }
    return false;
  }
  // PRIVATE_ORG
  if (
    principal.organizationId !== null &&
    (principal.organizationId === record.componentIdentity.organizationId ||
      scope.allowedOrganizationIds.includes(principal.organizationId))
  ) {
    return true;
  }
  if (
    policy.allowPrivateOrgCrossAccessForPlatform === true &&
    principal.isPlatformOperator
  ) {
    return true;
  }
  return false;
}

function identitiesMatchRecord(
  record: StoredComponentReleaseRecord,
  reference: ComponentReference
): boolean {
  return (
    record.componentIdentity.organizationId === reference.organizationId &&
    record.componentIdentity.componentType === reference.componentType &&
    record.componentIdentity.componentKey === reference.componentKey &&
    record.releaseIdentity.version === reference.version
  );
}

function mapSignatureFailureCode(
  code: string
): SignatureTrustReasonCode {
  switch (code) {
    case "PRODUCTION_TRUST_REQUIRED":
      return "PRODUCTION_TRUST_REQUIRED";
    case "PROVIDER_METADATA_MISMATCH":
      return "PROVIDER_METADATA_MISMATCH";
    case "IDENTITY_MISMATCH":
      return "SIGNATURE_IDENTITY_MISMATCH";
    case "CRYPTOGRAPHIC_VERIFICATION_FAILED":
      return "TRUST_ANCHOR_INVALID_OR_REVOKED";
    default:
      return "SIGNATURE_VERIFICATION_FAILED";
  }
}

export class ComponentReleaseResolver {
  constructor(
    private readonly repository: ComponentRegistryRepository,
    private readonly signatureVerifier: ComponentSignatureVerifier
  ) {}

  public async resolve(input: {
    readonly reference: unknown;
    readonly context: VerifiedResolverContext;
    readonly policy?: ResolveComponentPolicy;
  }): Promise<ComponentResolveResult> {
    if (!isVerifiedResolverContext(input.context)) {
      return {
        status: "UNRESOLVABLE_REFERENCE",
        reasonCode: "UNAUTHENTICATED_CONTEXT",
        message:
          "Resolve requires a brand-protected VerifiedResolverContext derived from Zoon server auth",
      };
    }

    const refParsed = validateComponentReference(input.reference);
    if (!refParsed.ok) {
      return {
        status: "UNRESOLVABLE_REFERENCE",
        reasonCode: "INVALID_REFERENCE",
        message: refParsed.issues.map((i) => `${i.path}: ${i.message}`).join("; "),
      };
    }

    const reference = refParsed.data;
    const policy = input.policy ?? {};

    if (
      policy.requiredComponentType &&
      reference.componentType !== policy.requiredComponentType
    ) {
      return {
        status: "UNRESOLVABLE_REFERENCE",
        reasonCode: "INVALID_REFERENCE",
        message: `Expected componentType '${policy.requiredComponentType}', got '${reference.componentType}'`,
      };
    }

    const lookup = await this.repository.getReleaseForResolve({
      context: input.context,
      reference,
    });

    if (lookup.status === "NOT_FOUND") {
      return {
        status: "UNRESOLVABLE_REFERENCE",
        reasonCode: "NOT_FOUND",
        message: "Referenced component release does not exist",
      };
    }

    if (lookup.status === "ACCESS_DENIED") {
      return {
        status: "UNRESOLVABLE_REFERENCE",
        reasonCode: "ACCESS_DENIED",
        message: "Caller is not authorized to resolve the referenced component release",
      };
    }

    const record = lookup.record;
    if (!canAccessRightsScope(record, input.context.principal, policy)) {
      return {
        status: "UNRESOLVABLE_REFERENCE",
        reasonCode: "ACCESS_DENIED",
        message: "Caller is outside the component release rightsScope",
      };
    }

    const allowedStates = policy.allowedStates ?? DEFAULT_ALLOWED_STATES;
    if (!allowedStates.includes(record.lifecycleState)) {
      return {
        status: "UNRESOLVABLE_REFERENCE",
        reasonCode: "STATE_NOT_RESOLVABLE",
        message: `Release lifecycle state '${record.lifecycleState}' is not allowed by resolve policy`,
      };
    }

    if (!identitiesMatchRecord(record, reference)) {
      return {
        status: "DIGEST_MISMATCH",
        releaseId: record.releaseId,
        reference,
        diagnostic: {
          category: "CONTENT_INTEGRITY",
          reasonCode: "STORED_IDENTITY_MISMATCH",
          message: "Stored release record identity does not match requested reference",
        },
      };
    }

    if (
      reference.digest !== undefined &&
      record.legalPayloadDigest !== null &&
      reference.digest !== record.legalPayloadDigest
    ) {
      return {
        status: "DIGEST_MISMATCH",
        releaseId: record.releaseId,
        reference,
        diagnostic: {
          category: "CONTENT_INTEGRITY",
          reasonCode: "EXPECTED_DIGEST_MISMATCH",
          message: "Requested expected digest does not match stored release legalPayloadDigest",
          details: {
            expectedDigest: reference.digest,
            storedDigest: record.legalPayloadDigest,
          },
        },
      };
    }

    let contentResult;
    try {
      contentResult = await this.repository.loadReleaseContent({
        context: input.context,
        releaseId: record.releaseId,
        contentStorageRef: record.contentStorageRef,
      });
    } catch (error) {
      return {
        status: "CONTENT_UNAVAILABLE",
        releaseId: record.releaseId,
        reference,
        contentStorageRef: record.contentStorageRef,
        message:
          error instanceof Error
            ? `Content store read failed: ${error.message}`
            : "Content store read failed",
      };
    }

    if (contentResult.status !== "AVAILABLE") {
      return {
        status: "CONTENT_UNAVAILABLE",
        releaseId: record.releaseId,
        reference,
        contentStorageRef: record.contentStorageRef,
        message: contentResult.reason,
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(contentResult.canonicalPayloadJson);
    } catch {
      return {
        status: "DIGEST_MISMATCH",
        releaseId: record.releaseId,
        reference,
        diagnostic: {
          category: "CONTENT_INTEGRITY",
          reasonCode: "CONTENT_PARSE_FAILED",
          message: "Stored canonical payload content is not valid JSON",
        },
      };
    }

    const validatedPayload = validateComponentLegalPayload(parsedJson);
    if (!validatedPayload.ok) {
      return {
        status: "DIGEST_MISMATCH",
        releaseId: record.releaseId,
        reference,
        diagnostic: {
          category: "CONTENT_INTEGRITY",
          reasonCode: "PAYLOAD_SCHEMA_INVALID",
          message: validatedPayload.issues
            .map((i) => `${i.path}: ${i.message}`)
            .join("; "),
        },
      };
    }

    const payload = validatedPayload.data;
    if (
      payload.componentIdentity.organizationId !== record.componentIdentity.organizationId ||
      payload.componentIdentity.componentType !== record.componentIdentity.componentType ||
      payload.componentIdentity.componentKey !== record.componentIdentity.componentKey ||
      payload.releaseIdentity.version !== record.releaseIdentity.version ||
      payload.publisherIdentity.organizationId !== record.publisherIdentity.organizationId ||
      payload.publisherIdentity.publisherKey !== record.publisherIdentity.publisherKey
    ) {
      return {
        status: "DIGEST_MISMATCH",
        releaseId: record.releaseId,
        reference,
        diagnostic: {
          category: "CONTENT_INTEGRITY",
          reasonCode: "STORED_IDENTITY_MISMATCH",
          message: "Loaded payload identity does not match stored release record identity",
        },
      };
    }

    let computedDigest: string;
    try {
      computedDigest = computeComponentLegalDigest(payload).sha256;
    } catch (error) {
      return {
        status: "DIGEST_MISMATCH",
        releaseId: record.releaseId,
        reference,
        diagnostic: {
          category: "CONTENT_INTEGRITY",
          reasonCode: "PAYLOAD_CANONICALIZATION_FAILED",
          message:
            error instanceof Error
              ? error.message
              : "Failed to canonicalize loaded legal payload",
        },
      };
    }

    if (record.legalPayloadDigest !== null && computedDigest !== record.legalPayloadDigest) {
      return {
        status: "DIGEST_MISMATCH",
        releaseId: record.releaseId,
        reference,
        diagnostic: {
          category: "CONTENT_INTEGRITY",
          reasonCode: "CONTENT_DIGEST_MISMATCH",
          message:
            "Recomputed canonical SHA-256 digest of loaded content does not match stored legalPayloadDigest",
          details: {
            computedDigest,
            storedDigest: record.legalPayloadDigest,
          },
        },
      };
    }

    if (reference.digest !== undefined && computedDigest !== reference.digest) {
      return {
        status: "DIGEST_MISMATCH",
        releaseId: record.releaseId,
        reference,
        diagnostic: {
          category: "CONTENT_INTEGRITY",
          reasonCode: "EXPECTED_DIGEST_MISMATCH",
          message:
            "Recomputed canonical SHA-256 digest does not match caller expected digest",
          details: {
            computedDigest,
            expectedDigest: reference.digest,
          },
        },
      };
    }

    const requireSignature =
      policy.requireSignature ?? SIGNATURE_REQUIRED_STATES.has(record.lifecycleState);

    const signatureRecord = await this.repository.getSignatureRecord({
      context: input.context,
      releaseId: record.releaseId,
    });

    if (requireSignature && !signatureRecord) {
      return {
        status: "DIGEST_MISMATCH",
        releaseId: record.releaseId,
        reference,
        diagnostic: {
          category: "SIGNATURE_AND_TRUST",
          reasonCode: "SIGNATURE_RECORD_MISSING",
          message: `Lifecycle state '${record.lifecycleState}' requires a verified signature record`,
        },
      };
    }

    if (signatureRecord) {
      const verifyResult = await this.signatureVerifier.verifySignatureRecord({
        payload,
        signatureRecord,
        requireProductionTrust: policy.requireProductionTrust,
      });

      if (!verifyResult.valid) {
        return {
          status: "DIGEST_MISMATCH",
          releaseId: record.releaseId,
          reference,
          diagnostic: {
            category: "SIGNATURE_AND_TRUST",
            reasonCode: mapSignatureFailureCode(verifyResult.code),
            message: verifyResult.reason,
            details: {
              verifierCode: verifyResult.code,
            },
          },
        };
      }

      return {
        status: "RESOLVED",
        record,
        payload,
        legalPayloadDigest: computedDigest,
        signatureRecord,
        trustLevel: verifyResult.trustLevel,
      };
    }

    return {
      status: "RESOLVED",
      record,
      payload,
      legalPayloadDigest: computedDigest,
      signatureRecord: null,
      trustLevel: null,
    };
  }
}
