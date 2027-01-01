import {
  ComponentIdentity,
  ComponentReference,
  formatReleaseCompositeKey,
  ReleaseIdentity,
  validateComponentReference,
} from "./index";
import {
  ComponentLegalPayload,
  computeCanonicalSha256,
  DependencyClosureRepresentation,
} from "./p2-index";
import {
  ComponentResolveResult,
  IntegrityFailureDiagnostic,
  ResolveComponentPolicy,
  UnresolvableReasonCode,
  VerifiedResolverContext,
} from "./p3-index";

/**
 * ZOON — Component Registry v1.2 (P3-4 Transitive Dependency Closure)
 *
 * Pure, deterministic dependency closure builder and verifier built strictly
 * on top of P1/P2/P3-1 contracts:
 * - Every direct and transitive dependency MUST be pinned to
 *   `(organizationId, componentType, componentKey, version, digest)`.
 * - Detects self-cycles and multi-hop transitive cycles deterministically.
 * - Detects version and digest conflicts for the same component identity.
 * - Enforces bounded graph depth and total node count.
 * - Computes a canonical SHA-256 `closureDigest` independent of input order.
 * - Preserves exact resolve failure categories: missing/unauthorized vs
 *   content unavailable vs integrity/signature failure (never collapsed).
 *
 * Explicitly OUT of P3-4 scope:
 * - No Usage Index or revocation notification propagation.
 * - No retention or deletion management.
 * - No Trust Anchor lifecycle expansion.
 * - No Digital Employee / EmployeeReleasePackage or Runtime execution.
 */

export const DEPENDENCY_CLOSURE_FORMAT =
  "ZOON_DEPENDENCY_CLOSURE_V1.2" as const;

export const DEFAULT_MAX_CLOSURE_DEPTH = 16;
export const DEFAULT_MAX_CLOSURE_NODES = 256;

export interface PinnedComponentReference extends ComponentReference {
  readonly digest: string;
}

export interface DependencyClosureOptions {
  readonly maxDepth?: number;
  readonly maxNodes?: number;
  readonly resolvePolicy?: ResolveComponentPolicy;
}

export interface ComponentDependencyResolverPort {
  resolve(input: {
    readonly reference: unknown;
    readonly context: VerifiedResolverContext;
    readonly policy?: ResolveComponentPolicy;
  }): Promise<ComponentResolveResult>;
}

export interface DependencyEdge {
  readonly fromKey: string;
  readonly toKey: string;
}

export interface ComputedDependencyClosure {
  readonly format: typeof DEPENDENCY_CLOSURE_FORMAT;
  readonly rootReleaseKey: string;
  readonly closure: DependencyClosureRepresentation;
  readonly pinnedReferences: readonly PinnedComponentReference[];
  readonly edges: readonly DependencyEdge[];
  readonly maxDepthReached: number;
}

export type DependencyClosureFailure =
  | {
      readonly ok: false;
      readonly code: "UNPINNED_DEPENDENCY_REFERENCE";
      readonly referenceKey: string;
      readonly declaredBy: string;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly code: "INVALID_DEPENDENCY_REFERENCE";
      readonly declaredBy: string;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly code: "DEPENDENCY_CYCLE_DETECTED";
      readonly cyclePath: readonly string[];
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly code: "DEPENDENCY_CONFLICT_DETECTED";
      readonly componentIdentityKey: string;
      readonly existing: PinnedComponentReference;
      readonly incoming: PinnedComponentReference;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly code: "DEPENDENCY_LIMIT_EXCEEDED";
      readonly limitKind: "MAX_DEPTH" | "MAX_NODES";
      readonly limit: number;
      readonly observed: number;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly code: "DEPENDENCY_UNRESOLVABLE";
      readonly referenceKey: string;
      readonly reasonCode: UnresolvableReasonCode;
      readonly declaredBy: string;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly code: "DEPENDENCY_CONTENT_UNAVAILABLE";
      readonly referenceKey: string;
      readonly releaseId: string;
      readonly declaredBy: string;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly code: "DEPENDENCY_INTEGRITY_FAILED";
      readonly referenceKey: string;
      readonly releaseId: string;
      readonly declaredBy: string;
      readonly diagnostic: IntegrityFailureDiagnostic;
      readonly message: string;
    };

export type DependencyClosureResult =
  | { readonly ok: true; readonly result: ComputedDependencyClosure }
  | DependencyClosureFailure;

export type VerifyDeclaredClosureResult =
  | { readonly valid: true }
  | {
      readonly valid: false;
      readonly code: "CLOSED_CLOSURE_MISMATCH";
      readonly message: string;
    };

function formatComponentIdentityKey(identity: ComponentIdentity): string {
  return `${identity.organizationId}:${identity.componentType}:${identity.componentKey}`;
}

function compareStringsCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function normalizePinnedReference(ref: ComponentReference): PinnedComponentReference {
  if (!ref.digest) {
    throw new Error("EXPECTED_PINNED_REFERENCE_DIGEST");
  }
  return Object.freeze({
    organizationId: ref.organizationId,
    componentType: ref.componentType,
    componentKey: ref.componentKey,
    version: ref.version,
    digest: ref.digest,
  });
}

function comparePinnedReferences(
  a: PinnedComponentReference,
  b: PinnedComponentReference
): number {
  const keyA = formatReleaseCompositeKey(a);
  const keyB = formatReleaseCompositeKey(b);
  const keyCmp = compareStringsCodeUnits(keyA, keyB);
  if (keyCmp !== 0) return keyCmp;
  return compareStringsCodeUnits(a.digest, b.digest);
}

/**
 * Extracts all direct dependency references declared by a ComponentLegalPayload
 * across `capabilityContract.declaredDependencyRefs` and its typed manifest spec.
 */
export function extractDirectDependencyReferences(
  payload: ComponentLegalPayload
): ComponentReference[] {
  const refs: ComponentReference[] = [
    ...payload.capabilityContract.declaredDependencyRefs,
  ];

  const manifest = payload.manifest;
  if (manifest.componentType === "Agent") {
    refs.push(...manifest.spec.allowedToolRefs, ...manifest.spec.allowedSkillRefs);
  } else if (manifest.componentType === "Skill") {
    refs.push(...manifest.spec.requiredToolRefs);
  } else if (manifest.componentType === "Workflow") {
    refs.push(...manifest.spec.referencedComponentRefs);
  } else if (manifest.componentType === "Swarm") {
    refs.push(...manifest.spec.participantAgentRefs);
  }

  // Deduplicate exact (org, type, key, version, digest) declarations while
  // preserving distinct conflicting entries so conflict detection catches them.
  const seen = new Set<string>();
  const unique: ComponentReference[] = [];
  for (const ref of refs) {
    const token = `${formatReleaseCompositeKey(ref)}#${ref.digest ?? "UNPINNED"}`;
    if (!seen.has(token)) {
      seen.add(token);
      unique.push(ref);
    }
  }

  return unique.sort((a, b) => {
    const kc = compareStringsCodeUnits(
      formatReleaseCompositeKey(a),
      formatReleaseCompositeKey(b)
    );
    if (kc !== 0) return kc;
    return compareStringsCodeUnits(a.digest ?? "", b.digest ?? "");
  });
}

/**
 * Computes the canonical SHA-256 digest of a sealed set of pinned references.
 * Order-independent: references are sorted deterministically before hashing.
 */
export function computeDependencyClosureDigest(
  pinnedReferences: readonly PinnedComponentReference[]
): string {
  const sorted = [...pinnedReferences]
    .map(normalizePinnedReference)
    .sort(comparePinnedReferences);

  return computeCanonicalSha256({
    format: DEPENDENCY_CLOSURE_FORMAT,
    pinnedReferences: sorted.map((ref) => ({
      organizationId: ref.organizationId,
      componentType: ref.componentType,
      componentKey: ref.componentKey,
      version: ref.version,
      digest: ref.digest,
    })),
  }).sha256;
}

/**
 * Builds the `DependencyClosureRepresentation` matching P2's legal payload contract.
 */
export function buildDependencyClosureRepresentation(
  pinnedReferences: readonly PinnedComponentReference[]
): DependencyClosureRepresentation {
  if (pinnedReferences.length === 0) {
    return Object.freeze({
      status: "EMPTY" as const,
      pinnedReferences: Object.freeze([]) as unknown as ComponentReference[],
    });
  }

  const sorted = [...pinnedReferences]
    .map(normalizePinnedReference)
    .sort(comparePinnedReferences);

  return Object.freeze({
    status: "SEALED" as const,
    closureDigest: computeDependencyClosureDigest(sorted),
    pinnedReferences: Object.freeze(sorted) as unknown as ComponentReference[],
  });
}

/**
 * Verifies that a payload's declared `dependencyClosure` matches the resolved
 * transitive closure exactly (status, pinned references, versions, digests, and closureDigest).
 */
export function verifyDeclaredDependencyClosure(
  declared: DependencyClosureRepresentation,
  computed: DependencyClosureRepresentation
): VerifyDeclaredClosureResult {
  if (declared.status !== computed.status) {
    return {
      valid: false,
      code: "CLOSED_CLOSURE_MISMATCH",
      message: `Declared dependencyClosure status '${declared.status}' does not match computed status '${computed.status}'`,
    };
  }

  if (declared.status === "EMPTY" && computed.status === "EMPTY") {
    return { valid: true };
  }

  if (declared.status !== "SEALED" || computed.status !== "SEALED") {
    return {
      valid: false,
      code: "CLOSED_CLOSURE_MISMATCH",
      message: "Invalid dependencyClosure status comparison",
    };
  }

  if (declared.pinnedReferences.length !== computed.pinnedReferences.length) {
    return {
      valid: false,
      code: "CLOSED_CLOSURE_MISMATCH",
      message: `Declared pinnedReferences count (${declared.pinnedReferences.length}) does not match computed count (${computed.pinnedReferences.length})`,
    };
  }

  for (const ref of declared.pinnedReferences) {
    if (!ref.digest) {
      return {
        valid: false,
        code: "CLOSED_CLOSURE_MISMATCH",
        message: `Declared pinned reference '${formatReleaseCompositeKey(ref)}' is missing digest`,
      };
    }
  }

  const sortedDeclared = [...declared.pinnedReferences]
    .map(normalizePinnedReference)
    .sort(comparePinnedReferences);
  const sortedComputed = [...computed.pinnedReferences]
    .map(normalizePinnedReference)
    .sort(comparePinnedReferences);

  for (let i = 0; i < sortedDeclared.length; i += 1) {
    const a = sortedDeclared[i];
    const b = sortedComputed[i];
    if (
      formatReleaseCompositeKey(a) !== formatReleaseCompositeKey(b) ||
      a.digest !== b.digest
    ) {
      return {
        valid: false,
        code: "CLOSED_CLOSURE_MISMATCH",
        message: `Declared pinned reference mismatch at index ${i}: '${formatReleaseCompositeKey(a)}#${a.digest}' vs '${formatReleaseCompositeKey(b)}#${b.digest}'`,
      };
    }
  }

  if (declared.closureDigest !== computed.closureDigest) {
    return {
      valid: false,
      code: "CLOSED_CLOSURE_MISMATCH",
      message: `Declared closureDigest (${declared.closureDigest}) does not match computed closureDigest (${computed.closureDigest})`,
    };
  }

  return { valid: true };
}

/**
 * Resolves and closes the complete transitive dependency graph for `rootPayload`.
 * Fails closed on unpinned references, cycles, version/digest conflicts, limits,
 * missing/unauthorized dependencies, unavailable content, or integrity failures.
 */
export async function closeComponentDependencyGraph(input: {
  readonly rootPayload: ComponentLegalPayload;
  readonly context: VerifiedResolverContext;
  readonly resolver: ComponentDependencyResolverPort;
  readonly options?: DependencyClosureOptions;
}): Promise<DependencyClosureResult> {
  const maxDepth = input.options?.maxDepth ?? DEFAULT_MAX_CLOSURE_DEPTH;
  const maxNodes = input.options?.maxNodes ?? DEFAULT_MAX_CLOSURE_NODES;
  const resolvePolicy = input.options?.resolvePolicy;

  const rootReleaseIdentity: ReleaseIdentity = input.rootPayload.releaseIdentity;
  const rootReleaseKey = formatReleaseCompositeKey(rootReleaseIdentity);
  const rootIdentityKey = formatComponentIdentityKey(input.rootPayload.componentIdentity);

  const resolvedByIdentity = new Map<string, PinnedComponentReference>();
  const resolvedPayloadsByRelease = new Map<string, ComponentLegalPayload>();
  const edgeSet = new Set<string>();
  const edges: DependencyEdge[] = [];
  let maxDepthReached = 0;

  async function visitDependencies(
    ownerPayload: ComponentLegalPayload,
    ownerReleaseKey: string,
    ownerStack: readonly string[],
    depth: number
  ): Promise<DependencyClosureFailure | null> {
    const directRefs = extractDirectDependencyReferences(ownerPayload);
    if (directRefs.length === 0) {
      return null;
    }

    const nextDepth = depth + 1;
    if (nextDepth > maxDepth) {
      return {
        ok: false,
        code: "DEPENDENCY_LIMIT_EXCEEDED",
        limitKind: "MAX_DEPTH",
        limit: maxDepth,
        observed: nextDepth,
        message: `Dependency depth (${nextDepth}) exceeds maximum allowed depth (${maxDepth})`,
      };
    }

    for (const rawRef of directRefs) {
      const refCheck = validateComponentReference(rawRef);
      if (!refCheck.ok) {
        return {
          ok: false,
          code: "INVALID_DEPENDENCY_REFERENCE",
          declaredBy: ownerReleaseKey,
          message: refCheck.issues.map((i) => `${i.path}: ${i.message}`).join("; "),
        };
      }

      const ref = refCheck.data;
      const refKey = formatReleaseCompositeKey(ref);

      if (!ref.digest) {
        return {
          ok: false,
          code: "UNPINNED_DEPENDENCY_REFERENCE",
          referenceKey: refKey,
          declaredBy: ownerReleaseKey,
          message: `Dependency '${refKey}' declared by '${ownerReleaseKey}' must pin a SHA-256 digest`,
        };
      }

      const pinned = normalizePinnedReference(ref);
      const identityKey = formatComponentIdentityKey(pinned);

      // Cycle detection (including self-dependency root -> root and deep cycles)
      const cycleIndex = ownerStack.indexOf(refKey);
      if (cycleIndex !== -1) {
        const cyclePath = [...ownerStack.slice(cycleIndex), refKey];
        return {
          ok: false,
          code: "DEPENDENCY_CYCLE_DETECTED",
          cyclePath,
          message: `Dependency cycle detected: ${cyclePath.join(" -> ")}`,
        };
      }

      // Root identity conflict (e.g. root@1.0.0 depending on root@2.0.0)
      if (identityKey === rootIdentityKey) {
        return {
          ok: false,
          code: "DEPENDENCY_CYCLE_DETECTED",
          cyclePath: [...ownerStack, refKey],
          message: `Dependency '${refKey}' conflicts with or cycles back to root component '${rootReleaseKey}'`,
        };
      }

      // Diamond / version / digest conflict check
      const existing = resolvedByIdentity.get(identityKey);
      if (existing) {
        if (existing.version !== pinned.version || existing.digest !== pinned.digest) {
          return {
            ok: false,
            code: "DEPENDENCY_CONFLICT_DETECTED",
            componentIdentityKey: identityKey,
            existing,
            incoming: pinned,
            message: `Conflicting dependency pin for '${identityKey}': '${existing.version}#${existing.digest}' vs '${pinned.version}#${pinned.digest}'`,
          };
        }
        const edgeToken = `${ownerReleaseKey}->${refKey}`;
        if (!edgeSet.has(edgeToken)) {
          edgeSet.add(edgeToken);
          edges.push({ fromKey: ownerReleaseKey, toKey: refKey });
        }
        continue;
      }

      // Enforce node limit before resolving new dependency
      if (resolvedByIdentity.size + 1 > maxNodes) {
        return {
          ok: false,
          code: "DEPENDENCY_LIMIT_EXCEEDED",
          limitKind: "MAX_NODES",
          limit: maxNodes,
          observed: resolvedByIdentity.size + 1,
          message: `Dependency node count (${resolvedByIdentity.size + 1}) exceeds maximum allowed (${maxNodes})`,
        };
      }

      // Resolve and cryptographically verify through P3-1 ComponentReleaseResolver
      const resolved = await input.resolver.resolve({
        reference: pinned,
        context: input.context,
        policy: resolvePolicy,
      });

      if (resolved.status === "UNRESOLVABLE_REFERENCE") {
        return {
          ok: false,
          code: "DEPENDENCY_UNRESOLVABLE",
          referenceKey: refKey,
          reasonCode: resolved.reasonCode,
          declaredBy: ownerReleaseKey,
          message: resolved.message,
        };
      }

      if (resolved.status === "CONTENT_UNAVAILABLE") {
        return {
          ok: false,
          code: "DEPENDENCY_CONTENT_UNAVAILABLE",
          referenceKey: refKey,
          releaseId: resolved.releaseId,
          declaredBy: ownerReleaseKey,
          message: resolved.message,
        };
      }

      if (resolved.status === "DIGEST_MISMATCH") {
        return {
          ok: false,
          code: "DEPENDENCY_INTEGRITY_FAILED",
          referenceKey: refKey,
          releaseId: resolved.releaseId,
          declaredBy: ownerReleaseKey,
          diagnostic: resolved.diagnostic,
          message: resolved.diagnostic.message,
        };
      }

      // Double-check returned digest equals requested pinned digest
      if (resolved.legalPayloadDigest !== pinned.digest) {
        return {
          ok: false,
          code: "DEPENDENCY_INTEGRITY_FAILED",
          referenceKey: refKey,
          releaseId: resolved.record.releaseId,
          declaredBy: ownerReleaseKey,
          diagnostic: {
            category: "CONTENT_INTEGRITY",
            reasonCode: "EXPECTED_DIGEST_MISMATCH",
            message: "Resolved dependency digest does not match pinned reference digest",
            details: {
              expectedDigest: pinned.digest,
              computedDigest: resolved.legalPayloadDigest,
            },
          },
          message: "Resolved dependency digest does not match pinned reference digest",
        };
      }

      resolvedByIdentity.set(identityKey, pinned);
      resolvedPayloadsByRelease.set(refKey, resolved.payload);
      if (nextDepth > maxDepthReached) {
        maxDepthReached = nextDepth;
      }

      const edgeToken = `${ownerReleaseKey}->${refKey}`;
      if (!edgeSet.has(edgeToken)) {
        edgeSet.add(edgeToken);
        edges.push({ fromKey: ownerReleaseKey, toKey: refKey });
      }

      const childFailure = await visitDependencies(
        resolved.payload,
        refKey,
        [...ownerStack, refKey],
        nextDepth
      );
      if (childFailure) {
        return childFailure;
      }
    }

    return null;
  }

  const failure = await visitDependencies(
    input.rootPayload,
    rootReleaseKey,
    [rootReleaseKey],
    0
  );
  if (failure) {
    return failure;
  }

  const sortedRefs = [...resolvedByIdentity.values()].sort(comparePinnedReferences);
  const sortedEdges = [...edges].sort((a, b) => {
    const fc = compareStringsCodeUnits(a.fromKey, b.fromKey);
    if (fc !== 0) return fc;
    return compareStringsCodeUnits(a.toKey, b.toKey);
  });
  const closure = buildDependencyClosureRepresentation(sortedRefs);

  return {
    ok: true,
    result: Object.freeze({
      format: DEPENDENCY_CLOSURE_FORMAT,
      rootReleaseKey,
      closure,
      pinnedReferences: Object.freeze(sortedRefs),
      edges: Object.freeze(sortedEdges),
      maxDepthReached,
    }),
  };
}
