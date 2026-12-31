import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  ComponentDefinition,
  formatReleaseCompositeKey,
  extractReleaseIdentity,
  validateComponentDefinition,
} from "./component-contracts";

/**
 * ZOON — Component Registry v1.2 (P1 Release Lifecycle State Machine)
 *
 * Pure 7-state lifecycle governance for component releases:
 *   DRAFT -> VALIDATED -> SIGNED -> PUBLISHED -> DEPRECATED -> REVOKED / RETIRED
 *
 * Note on phased scope:
 * - P1 validates lifecycle transition rules, revocation metadata, terminal locks,
 *   audit transition ledger structure, and post-VALIDATED structural immutability.
 * - Cryptographic signing on VALIDATED -> SIGNED is wired in P2.
 * - Persistent PostgreSQL storage and RLS ledger persistence are wired in P3.
 */

export const COMPONENT_LIFECYCLE_STATES = [
  "DRAFT",
  "VALIDATED",
  "SIGNED",
  "PUBLISHED",
  "DEPRECATED",
  "REVOKED",
  "RETIRED",
] as const;

export type ComponentLifecycleState =
  (typeof COMPONENT_LIFECYCLE_STATES)[number];

export const ComponentLifecycleStateSchema = z.enum(COMPONENT_LIFECYCLE_STATES);

export const TERMINAL_LIFECYCLE_STATES: ReadonlySet<ComponentLifecycleState> =
  new Set<ComponentLifecycleState>(["REVOKED", "RETIRED"]);

export const ALLOWED_LIFECYCLE_TRANSITIONS: Readonly<
  Record<ComponentLifecycleState, readonly ComponentLifecycleState[]>
> = {
  DRAFT: ["VALIDATED", "RETIRED"],
  VALIDATED: ["SIGNED", "RETIRED"],
  SIGNED: ["PUBLISHED", "REVOKED", "RETIRED"],
  PUBLISHED: ["DEPRECATED", "REVOKED"],
  DEPRECATED: ["REVOKED", "RETIRED"],
  REVOKED: [],
  RETIRED: [],
};

export const REVOCATION_SCOPES = [
  "VERSION_ONLY",
  "COMPONENT_SERIES",
  "ORGANIZATION_PUBLISHER",
  "EMERGENCY_GLOBAL",
] as const;

export type RevocationScope = (typeof REVOCATION_SCOPES)[number];
export const RevocationScopeSchema = z.enum(REVOCATION_SCOPES);

export const TRANSITION_ACTOR_ROLES = [
  "DEVELOPER_AUTHOR",
  "ORGANIZATION_ADMIN",
  "PLATFORM_SECURITY",
  "PLATFORM_OWNER",
  "SYSTEM_AUTHORITY",
] as const;

export type TransitionActorRole = (typeof TRANSITION_ACTOR_ROLES)[number];

export const TransitionActorSchema = z
  .object({
    actorId: z.string().trim().min(1).max(120),
    actorRole: z.enum(TRANSITION_ACTOR_ROLES),
  })
  .strict();

export type TransitionActor = z.infer<typeof TransitionActorSchema>;

export interface StateTransitionRecord {
  transitionId: string;
  previousState: ComponentLifecycleState | null;
  nextState: ComponentLifecycleState;
  actor: TransitionActor;
  timestamp: string;
  reason: string | null;
  scope: RevocationScope | null;
  revocationWithoutFullNotification: boolean;
}

export interface ComponentReleaseRecord {
  compositeKey: string;
  currentState: ComponentLifecycleState;
  definition: ComponentDefinition;
  validatedAt: string | null;
  transitionLedger: readonly StateTransitionRecord[];
}

export interface TransitionLifecycleRequest {
  targetState: ComponentLifecycleState;
  actor: TransitionActor;
  reason?: string;
  scope?: RevocationScope;
  revocationWithoutFullNotification?: boolean;
  timestamp?: string;
  /**
   * Optional candidate definition supplied during transition.
   * Permitted only to confirm structural equivalence after VALIDATED; any
   * structural change after VALIDATED is rejected fail-closed.
   */
  candidateDefinition?: unknown;
}

export type LifecycleErrorCode =
  | "INVALID_COMPONENT_DEFINITION"
  | "INVALID_TRANSITION_INPUT"
  | "TERMINAL_STATE_LOCKED"
  | "INVALID_STATE_TRANSITION"
  | "REVOCATION_REASON_REQUIRED"
  | "REVOCATION_SCOPE_REQUIRED"
  | "GOVERNANCE_REASON_REQUIRED"
  | "IMMUTABLE_POST_VALIDATION_MUTATION"
  | "MUTATION_ONLY_ALLOWED_IN_DRAFT";

export type LifecycleResult =
  | { ok: true; record: ComponentReleaseRecord }
  | { ok: false; code: LifecycleErrorCode; message: string };

const TransitionRequestSchema = z
  .object({
    targetState: ComponentLifecycleStateSchema,
    actor: TransitionActorSchema,
    reason: z.string().trim().optional(),
    scope: RevocationScopeSchema.optional(),
    revocationWithoutFullNotification: z.boolean().optional(),
    timestamp: z.string().datetime({ offset: true }).optional(),
    candidateDefinition: z.unknown().optional(),
  })
  .strict();

function clonePlain<T>(value: T): T {
  return structuredClone(value);
}

function stableEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (typeof a !== typeof b || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i += 1) {
      if (!stableEqual(a[i], b[i])) {
        return false;
      }
    }
    return true;
  }
  if (typeof a === "object" && typeof b === "object") {
    const recA = a as Record<string, unknown>;
    const recB = b as Record<string, unknown>;
    const keysA = Object.keys(recA).filter((k) => recA[k] !== undefined).sort();
    const keysB = Object.keys(recB).filter((k) => recB[k] !== undefined).sort();
    if (keysA.length !== keysB.length) {
      return false;
    }
    for (let i = 0; i < keysA.length; i += 1) {
      if (keysA[i] !== keysB[i] || !stableEqual(recA[keysA[i]], recB[keysB[i]])) {
        return false;
      }
    }
    return true;
  }
  return false;
}

export function isTerminalLifecycleState(
  state: ComponentLifecycleState
): boolean {
  return TERMINAL_LIFECYCLE_STATES.has(state);
}

export function isTransitionAllowed(
  fromState: ComponentLifecycleState,
  toState: ComponentLifecycleState
): boolean {
  return ALLOWED_LIFECYCLE_TRANSITIONS[fromState].includes(toState);
}

export function isPostValidationDefinitionImmutable(
  baseline: ComponentDefinition,
  candidate: ComponentDefinition
): boolean {
  return stableEqual(baseline, candidate);
}

/**
 * Creates an initial release record in DRAFT state with an immutable origin ledger entry.
 */
export function createComponentReleaseDraft(
  definitionInput: unknown,
  actorInput: TransitionActor,
  options?: { timestamp?: string; reason?: string }
): LifecycleResult {
  const defResult = validateComponentDefinition(definitionInput);
  if (!defResult.ok) {
    return {
      ok: false,
      code: "INVALID_COMPONENT_DEFINITION",
      message: defResult.issues.map((i) => `${i.path}: ${i.message}`).join("; "),
    };
  }

  const actorResult = TransitionActorSchema.safeParse(actorInput);
  if (!actorResult.success) {
    return {
      ok: false,
      code: "INVALID_TRANSITION_INPUT",
      message: "Invalid transition actor metadata",
    };
  }

  const timestamp = options?.timestamp ?? new Date().toISOString();
  if (!z.string().datetime({ offset: true }).safeParse(timestamp).success) {
    return {
      ok: false,
      code: "INVALID_TRANSITION_INPUT",
      message: "timestamp must be a valid ISO-8601 datetime with offset",
    };
  }

  const definition = clonePlain(defResult.data);
  const compositeKey = formatReleaseCompositeKey(extractReleaseIdentity(definition));

  return {
    ok: true,
    record: {
      compositeKey,
      currentState: "DRAFT",
      definition,
      validatedAt: null,
      transitionLedger: [
        {
          transitionId: randomUUID(),
          previousState: null,
          nextState: "DRAFT",
          actor: clonePlain(actorResult.data),
          timestamp,
          reason: options?.reason?.trim() || "Initial draft created",
          scope: null,
          revocationWithoutFullNotification: false,
        },
      ],
    },
  };
}

/**
 * Updates a release definition while and ONLY while currentState === "DRAFT".
 * Rejects any edit after VALIDATED with MUTATION_ONLY_ALLOWED_IN_DRAFT.
 */
export function updateComponentReleaseDraft(
  record: ComponentReleaseRecord,
  nextDefinitionInput: unknown
): LifecycleResult {
  if (record.currentState !== "DRAFT") {
    return {
      ok: false,
      code: "MUTATION_ONLY_ALLOWED_IN_DRAFT",
      message: `Definition edits are forbidden in state ${record.currentState}; release became immutable upon VALIDATED`,
    };
  }

  const defResult = validateComponentDefinition(nextDefinitionInput);
  if (!defResult.ok) {
    return {
      ok: false,
      code: "INVALID_COMPONENT_DEFINITION",
      message: defResult.issues.map((i) => `${i.path}: ${i.message}`).join("; "),
    };
  }

  const definition = clonePlain(defResult.data);
  return {
    ok: true,
    record: {
      ...clonePlain(record),
      compositeKey: formatReleaseCompositeKey(extractReleaseIdentity(definition)),
      definition,
    },
  };
}

function validateTransitionMetadata(
  targetState: ComponentLifecycleState,
  reason: string | undefined,
  scope: RevocationScope | undefined
): { ok: true } | { ok: false; code: LifecycleErrorCode; message: string } {
  if (targetState === "REVOKED") {
    if (!reason || reason.trim().length < 5) {
      return {
        ok: false,
        code: "REVOCATION_REASON_REQUIRED",
        message: "Transitioning to REVOKED requires a reason of at least 5 characters",
      };
    }
    if (!scope) {
      return {
        ok: false,
        code: "REVOCATION_SCOPE_REQUIRED",
        message: "Transitioning to REVOKED requires an explicit revocation scope",
      };
    }
  } else if (targetState === "DEPRECATED" || targetState === "RETIRED") {
    if (!reason || reason.trim().length < 3) {
      return {
        ok: false,
        code: "GOVERNANCE_REASON_REQUIRED",
        message: `Transitioning to ${targetState} requires a governance reason of at least 3 characters`,
      };
    }
  }
  return { ok: true };
}

/**
 * Transitions a component release across the v1.2 7-state lifecycle.
 * Enforces allowed edges, terminal locks, revocation metadata, ledger append,
 * and post-VALIDATED structural immutability.
 */
export function transitionComponentReleaseState(
  record: ComponentReleaseRecord,
  requestInput: TransitionLifecycleRequest
): LifecycleResult {
  const parsedRequest = TransitionRequestSchema.safeParse(requestInput);
  if (!parsedRequest.success) {
    return {
      ok: false,
      code: "INVALID_TRANSITION_INPUT",
      message: parsedRequest.error.issues
        .map((i) => `${i.path.join(".") || "$root"}: ${i.message}`)
        .join("; "),
    };
  }

  const req = parsedRequest.data;
  const fromState = record.currentState;

  if (isTerminalLifecycleState(fromState)) {
    return {
      ok: false,
      code: "TERMINAL_STATE_LOCKED",
      message: `State ${fromState} is terminal and cannot transition to ${req.targetState}`,
    };
  }

  if (!isTransitionAllowed(fromState, req.targetState)) {
    return {
      ok: false,
      code: "INVALID_STATE_TRANSITION",
      message: `Transition ${fromState} -> ${req.targetState} is not permitted by Component Registry v1.2 lifecycle`,
    };
  }

  const metaCheck = validateTransitionMetadata(req.targetState, req.reason, req.scope);
  if (!metaCheck.ok) {
    return metaCheck;
  }

  let nextDefinition = clonePlain(record.definition);
  if (req.candidateDefinition !== undefined) {
    const candidateParsed = validateComponentDefinition(req.candidateDefinition);
    if (!candidateParsed.ok) {
      return {
        ok: false,
        code: "INVALID_COMPONENT_DEFINITION",
        message: candidateParsed.issues.map((i) => `${i.path}: ${i.message}`).join("; "),
      };
    }
    if (
      fromState !== "DRAFT" &&
      !isPostValidationDefinitionImmutable(record.definition, candidateParsed.data)
    ) {
      return {
        ok: false,
        code: "IMMUTABLE_POST_VALIDATION_MUTATION",
        message: `Component release definition cannot be mutated after VALIDATED (current state: ${fromState})`,
      };
    }
    nextDefinition = clonePlain(candidateParsed.data);
  }

  const timestamp = req.timestamp ?? new Date().toISOString();
  const entry: StateTransitionRecord = {
    transitionId: randomUUID(),
    previousState: fromState,
    nextState: req.targetState,
    actor: clonePlain(req.actor),
    timestamp,
    reason: req.reason?.trim() ?? null,
    scope: req.targetState === "REVOKED" ? req.scope ?? null : null,
    revocationWithoutFullNotification:
      req.targetState === "REVOKED"
        ? Boolean(req.revocationWithoutFullNotification)
        : false,
  };

  return {
    ok: true,
    record: {
      compositeKey: formatReleaseCompositeKey(extractReleaseIdentity(nextDefinition)),
      currentState: req.targetState,
      definition: nextDefinition,
      validatedAt:
        record.validatedAt ?? (req.targetState === "VALIDATED" ? timestamp : null),
      transitionLedger: [...clonePlain(record.transitionLedger), entry],
    },
  };
}
