import {
  ComponentReference,
  formatReleaseCompositeKey,
} from "@/core/component-registry";
import {
  computeCanonicalSha256,
  DependencyClosureRepresentation,
  serializeCanonicalJsonV12,
} from "@/core/component-registry/p2-index";
import type {
  ResolveComponentPolicy,
  VerifiedResolverContext,
} from "@/core/component-registry/p3-index";
import {
  buildDependencyClosureRepresentation,
  closeComponentDependencyGraph,
  ComponentDependencyResolverPort,
  PinnedComponentReference,
  verifyDeclaredDependencyClosure,
} from "@/core/component-registry/p3-4-index";
import {
  ComponentBindingVerificationItem,
  EMPLOYEE_RELEASE_PAYLOAD_FORMAT,
  EmployeeReleaseLegalPayload,
  EmployeeReleaseVerificationEvidence,
  validateEmployeeReleaseLegalPayload,
} from "./employee-release-contracts";

/**
 * ZOON OS — Employee Release Package Service (Pure Domain Verification)
 *
 * Reuses P2 canonicalization/SHA-256 and P3-1/P3-4 resolver/closure logic
 * WITHOUT duplicating cryptographic or component verification algorithms.
 *
 * Strictly enforces:
 * - Only `PUBLISHED` Component Registry releases are eligible for an employee package.
 * - Every direct binding and transitive dependency must resolve and match its pinned digest.
 * - `CONTENT_UNAVAILABLE` stays explicitly distinct from `DIGEST_MISMATCH`.
 * - Issued packages are verified by recomputing SHA-256 on exact canonical UTF-8 text.
 */

export function canonicalizeEmployeeReleasePayload(payloadInput: unknown): string {
  const validated = validateEmployeeReleaseLegalPayload(payloadInput);
  if (!validated.ok) {
    throw new Error(
      `EMPLOYEE_RELEASE_PAYLOAD_INVALID: ${validated.issues
        .map((i) => `${i.path}: ${i.message}`)
        .join("; ")}`
    );
  }
  return serializeCanonicalJsonV12(validated.data);
}

export function computeEmployeeReleaseDigest(payloadInput: unknown): {
  readonly canonicalJson: string;
  readonly sha256: string;
} {
  const validated = validateEmployeeReleaseLegalPayload(payloadInput);
  if (!validated.ok) {
    throw new Error(
      `EMPLOYEE_RELEASE_PAYLOAD_INVALID: ${validated.issues
        .map((i) => `${i.path}: ${i.message}`)
        .join("; ")}`
    );
  }
  const result = computeCanonicalSha256(validated.data);
  return Object.freeze({
    canonicalJson: result.canonicalJson,
    sha256: result.sha256,
  });
}

export interface VerifyEmployeeReleaseCompositionInput {
  readonly payload: EmployeeReleaseLegalPayload;
  readonly context: VerifiedResolverContext;
  readonly resolver: ComponentDependencyResolverPort;
  readonly verifiedAt: string;
  readonly requireProductionTrust?: boolean;
  readonly enforceDeclaredClosureMatch?: boolean;
}

export type VerifyEmployeeReleaseCompositionResult =
  | {
      readonly ok: true;
      readonly canonicalPayloadJson: string;
      readonly packageDigest: string;
      readonly sealedPayload: EmployeeReleaseLegalPayload;
      readonly computedClosure: DependencyClosureRepresentation;
      readonly allPinnedReferences: readonly PinnedComponentReference[];
      readonly evidence: EmployeeReleaseVerificationEvidence;
    }
  | {
      readonly ok: false;
      readonly code:
        | "INVALID_EMPLOYEE_PAYLOAD"
        | "COMPONENT_VERIFICATION_FAILED"
        | "DEPENDENCY_CONFLICT_DETECTED"
        | "DECLARED_CLOSURE_MISMATCH";
      readonly message: string;
      readonly evidence: EmployeeReleaseVerificationEvidence;
    };

function formatIdentityKey(ref: ComponentReference): string {
  return `${ref.organizationId}:${ref.componentType}:${ref.componentKey}`;
}

export async function verifyEmployeeReleaseComposition(
  input: VerifyEmployeeReleaseCompositionInput
): Promise<VerifyEmployeeReleaseCompositionResult> {
  const validated = validateEmployeeReleaseLegalPayload(input.payload);
  if (!validated.ok) {
    const evidence: EmployeeReleaseVerificationEvidence = {
      format: "ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1",
      verifiedAt: input.verifiedAt,
      overallStatus: "FAILED",
      bindingResults: [],
      dependencyClosureDigest: null,
      transitiveReferenceCount: 0,
      computedPackageDigest: null,
    };
    return {
      ok: false,
      code: "INVALID_EMPLOYEE_PAYLOAD",
      message: validated.issues.map((i) => `${i.path}: ${i.message}`).join("; "),
      evidence,
    };
  }

  const payload = validated.data;
  const resolvePolicy: ResolveComponentPolicy = {
    allowedStates: ["PUBLISHED"],
    requireSignature: true,
    requireProductionTrust: input.requireProductionTrust ?? false,
  };

  const bindingResults: ComponentBindingVerificationItem[] = [];
  const combinedPinnedByIdentity = new Map<string, PinnedComponentReference>();
  let anyFailure = false;
  let conflictError: string | null = null;

  for (const binding of payload.componentBindings) {
    const ref = binding.componentRef;
    const referenceKey = formatReleaseCompositeKey(ref);

    const resolved = await input.resolver.resolve({
      reference: ref,
      context: input.context,
      policy: resolvePolicy,
    });

    if (resolved.status === "UNRESOLVABLE_REFERENCE") {
      anyFailure = true;
      bindingResults.push({
        slotKey: binding.slotKey,
        referenceKey,
        pinnedDigest: ref.digest,
        status: "UNRESOLVABLE_REFERENCE",
        reasonCode: resolved.reasonCode,
        message: resolved.message,
      });
      continue;
    }

    if (resolved.status === "CONTENT_UNAVAILABLE") {
      anyFailure = true;
      bindingResults.push({
        slotKey: binding.slotKey,
        referenceKey,
        pinnedDigest: ref.digest,
        status: "CONTENT_UNAVAILABLE",
        message: resolved.message,
        resolvedReleaseId: resolved.releaseId,
      });
      continue;
    }

    if (resolved.status === "DIGEST_MISMATCH") {
      anyFailure = true;
      bindingResults.push({
        slotKey: binding.slotKey,
        referenceKey,
        pinnedDigest: ref.digest,
        status: "DIGEST_MISMATCH",
        reasonCode: resolved.diagnostic.reasonCode,
        diagnosticCategory: resolved.diagnostic.category,
        message: resolved.diagnostic.message,
        resolvedReleaseId: resolved.releaseId,
      });
      continue;
    }

    // Track direct pinned reference in the employee's combined closure
    const directPin: PinnedComponentReference = {
      organizationId: ref.organizationId,
      componentType: ref.componentType,
      componentKey: ref.componentKey,
      version: ref.version,
      digest: ref.digest,
    };
    const directIdKey = formatIdentityKey(directPin);
    const existingDirect = combinedPinnedByIdentity.get(directIdKey);
    if (
      existingDirect &&
      (existingDirect.version !== directPin.version ||
        existingDirect.digest !== directPin.digest)
    ) {
      anyFailure = true;
      conflictError = `Conflicting component pin for '${directIdKey}': '${existingDirect.version}#${existingDirect.digest}' vs '${directPin.version}#${directPin.digest}'`;
      bindingResults.push({
        slotKey: binding.slotKey,
        referenceKey,
        pinnedDigest: ref.digest,
        status: "DEPENDENCY_CLOSURE_FAILED",
        reasonCode: "DEPENDENCY_CONFLICT_DETECTED",
        message: conflictError,
        resolvedReleaseId: resolved.record.releaseId,
      });
      continue;
    }
    combinedPinnedByIdentity.set(directIdKey, directPin);

    // Close transitive dependencies through P3-4 engine
    const closureRes = await closeComponentDependencyGraph({
      rootPayload: resolved.payload,
      context: input.context,
      resolver: input.resolver,
      options: { resolvePolicy },
    });

    if (!closureRes.ok) {
      anyFailure = true;
      bindingResults.push({
        slotKey: binding.slotKey,
        referenceKey,
        pinnedDigest: ref.digest,
        status: "DEPENDENCY_CLOSURE_FAILED",
        reasonCode: closureRes.code,
        message: closureRes.message,
        resolvedReleaseId: resolved.record.releaseId,
      });
      continue;
    }

    let transitiveConflict = false;
    for (const tRef of closureRes.result.pinnedReferences) {
      const tIdKey = formatIdentityKey(tRef);
      const existing = combinedPinnedByIdentity.get(tIdKey);
      if (
        existing &&
        (existing.version !== tRef.version || existing.digest !== tRef.digest)
      ) {
        anyFailure = true;
        transitiveConflict = true;
        conflictError = `Conflicting transitive dependency for '${tIdKey}': '${existing.version}#${existing.digest}' vs '${tRef.version}#${tRef.digest}'`;
        bindingResults.push({
          slotKey: binding.slotKey,
          referenceKey,
          pinnedDigest: ref.digest,
          status: "DEPENDENCY_CLOSURE_FAILED",
          reasonCode: "DEPENDENCY_CONFLICT_DETECTED",
          message: conflictError,
          resolvedReleaseId: resolved.record.releaseId,
        });
        break;
      }
      combinedPinnedByIdentity.set(tIdKey, tRef);
    }

    if (transitiveConflict) {
      continue;
    }

    bindingResults.push({
      slotKey: binding.slotKey,
      referenceKey,
      pinnedDigest: ref.digest,
      status: "VERIFIED",
      message: "Published component and transitive dependency closure verified",
      resolvedReleaseId: resolved.record.releaseId,
      resolvedLifecycleState: resolved.record.lifecycleState,
      trustLevel: resolved.trustLevel,
    });
  }

  if (anyFailure) {
    const evidence: EmployeeReleaseVerificationEvidence = Object.freeze({
      format: "ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1",
      verifiedAt: input.verifiedAt,
      overallStatus: "FAILED",
      bindingResults: Object.freeze(bindingResults),
      dependencyClosureDigest: null,
      transitiveReferenceCount: combinedPinnedByIdentity.size,
      computedPackageDigest: null,
    });
    return {
      ok: false,
      code: conflictError ? "DEPENDENCY_CONFLICT_DETECTED" : "COMPONENT_VERIFICATION_FAILED",
      message:
        conflictError ??
        "One or more component bindings or transitive dependencies failed verification",
      evidence,
    };
  }

  const allPinnedReferences = [...combinedPinnedByIdentity.values()].sort((a, b) => {
    const ka = formatReleaseCompositeKey(a);
    const kb = formatReleaseCompositeKey(b);
    return ka < kb ? -1 : ka > kb ? 1 : a.digest < b.digest ? -1 : a.digest > b.digest ? 1 : 0;
  });

  const computedClosure = buildDependencyClosureRepresentation(allPinnedReferences);

  if (input.enforceDeclaredClosureMatch) {
    const closureCheck = verifyDeclaredDependencyClosure(
      payload.dependencyClosure,
      computedClosure
    );
    if (!closureCheck.valid) {
      const evidence: EmployeeReleaseVerificationEvidence = Object.freeze({
        format: "ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1",
        verifiedAt: input.verifiedAt,
        overallStatus: "FAILED",
        bindingResults: Object.freeze(bindingResults),
        dependencyClosureDigest:
          computedClosure.status === "SEALED" ? computedClosure.closureDigest : null,
        transitiveReferenceCount: allPinnedReferences.length,
        computedPackageDigest: null,
      });
      return {
        ok: false,
        code: "DECLARED_CLOSURE_MISMATCH",
        message: closureCheck.message,
        evidence,
      };
    }
  }

  const sealedPayload: EmployeeReleaseLegalPayload = {
    ...payload,
    payloadFormat: EMPLOYEE_RELEASE_PAYLOAD_FORMAT,
    dependencyClosure: computedClosure,
  };

  const digestResult = computeEmployeeReleaseDigest(sealedPayload);
  const evidence: EmployeeReleaseVerificationEvidence = Object.freeze({
    format: "ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1",
    verifiedAt: input.verifiedAt,
    overallStatus: "VERIFIED",
    bindingResults: Object.freeze(bindingResults),
    dependencyClosureDigest:
      computedClosure.status === "SEALED" ? computedClosure.closureDigest : null,
    transitiveReferenceCount: allPinnedReferences.length,
    computedPackageDigest: digestResult.sha256,
  });

  return {
    ok: true,
    canonicalPayloadJson: digestResult.canonicalJson,
    packageDigest: digestResult.sha256,
    sealedPayload,
    computedClosure,
    allPinnedReferences: Object.freeze(allPinnedReferences),
    evidence,
  };
}

export type StoredPackageIntegrityStatus =
  | { readonly status: "VALID"; readonly recomputedDigest: string }
  | { readonly status: "TAMPERED"; readonly expectedDigest: string; readonly recomputedDigest: string }
  | { readonly status: "INVALID_PAYLOAD"; readonly message: string };

/**
 * Recomputes the canonical SHA-256 digest of a stored canonical payload text
 * to detect any post-verification or post-issuance tampering.
 */
export function verifyStoredEmployeePackageIntegrity(input: {
  readonly canonicalPayloadText: string;
  readonly expectedDigest: string;
}): StoredPackageIntegrityStatus {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.canonicalPayloadText);
  } catch {
    return {
      status: "INVALID_PAYLOAD",
      message: "Stored canonical package payload is not valid JSON",
    };
  }

  let digestResult: { canonicalJson: string; sha256: string };
  try {
    digestResult = computeEmployeeReleaseDigest(parsed);
  } catch (err) {
    return {
      status: "INVALID_PAYLOAD",
      message: err instanceof Error ? err.message : "Stored package payload failed validation",
    };
  }

  if (digestResult.sha256 !== input.expectedDigest) {
    return {
      status: "TAMPERED",
      expectedDigest: input.expectedDigest,
      recomputedDigest: digestResult.sha256,
    };
  }

  return {
    status: "VALID",
    recomputedDigest: digestResult.sha256,
  };
}
