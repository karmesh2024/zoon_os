import { z } from "zod";
import {
  ComponentDefinition,
  extractReleaseIdentity,
  formatReleaseCompositeKey,
  UuidSchema,
  validateComponentDefinition,
  ValidationResult,
} from "./component-contracts";

/**
 * ZOON — Component Registry v1.2 (P1 Release Lifecycle State Machine)
 *
 * Pure deterministic 7-state lifecycle governance for component releases:
 *   DRAFT -> VALIDATED -> SIGNED -> PUBLISHED -> DEPRECATED -> REVOKED / RETIRED
 *
 * P1 design invariants:
 * - Zero implicit UUID generation or wall-clock access inside the domain layer;
 *   `transitionId` and `timestamp` are explicit inputs.
 * - `RETIRED` is reachable ONLY from `DEPRECATED` (forbidden from DRAFT, VALIDATED,
 *   SIGNED, PUBLISHED) and fails closed until an explicit retirement eligibility
 *   verifier confirms dependency usage, retention, and legal-hold clearance.
 * - Runtime immutability via recursive Object.freeze plus a frozen
 *   `validatedDefinitionSnapshot` sealed at VALIDATED and full record/ledger
 *   integrity verification (`compositeKey`, `validatedAt`, ledger chain,
 *   unique `transitionId`, and monotonic timestamps).
 * - Trust boundary: `RetirementEligibilityVerifier` is a trusted server-side
 *   dependency injected by trusted server composition, not client input or an
 *   authorization check. Role-based authorization lives outside this pure state
 *   machine in the server authorization layer.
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

/**
 * Allowed lifecycle transitions.
 * RETIRED is exclusively reachable from DEPRECATED after explicit eligibility proof.
 */
export const ALLOWED_LIFECYCLE_TRANSITIONS: Readonly<
  Record<ComponentLifecycleState, readonly ComponentLifecycleState[]>
> = {
  DRAFT: ["VALIDATED"],
  VALIDATED: ["SIGNED"],
  SIGNED: ["PUBLISHED", "REVOKED"],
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

export const IsoDateTimeOffsetSchema = z.string().datetime({ offset: true });

export const RetirementEligibilityEvidenceSchema = z
  .object({
    noActiveDependentReleasesVerified: z.literal(true),
    retentionPolicyClearedVerified: z.literal(true),
    legalHoldClearVerified: z.literal(true),
    evidenceIssuer: z.string().trim().min(2).max(120),
    verifiedAt: IsoDateTimeOffsetSchema,
  })
  .strict();

export type RetirementEligibilityEvidence = z.infer<
  typeof RetirementEligibilityEvidenceSchema
>;

export type RetirementEligibilityVerdict =
  | { eligible: true }
  | { eligible: false; reason: string };

/**
 * Trusted server-side verification hook injected by trusted server composition.
 * Never accept a verifier or self-asserted evidence directly from untrusted callers.
 */
export type RetirementEligibilityVerifier = (context: {
  record: ComponentReleaseRecord;
  timestamp: string;
  evidence?: unknown;
}) => RetirementEligibilityVerdict;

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

/**
 * Runtime schema enforcing structural and semantic invariants of a lifecycle transition record.
 */
export const StateTransitionRecordSchema = z
  .object({
    transitionId: UuidSchema,
    previousState: ComponentLifecycleStateSchema.nullable(),
    nextState: ComponentLifecycleStateSchema,
    actor: TransitionActorSchema,
    timestamp: IsoDateTimeOffsetSchema,
    reason: z.string().trim().min(1).max(1000).nullable(),
    scope: RevocationScopeSchema.nullable(),
    revocationWithoutFullNotification: z.boolean(),
  })
  .strict()
  .superRefine((entry, ctx) => {
    if (entry.previousState === null) {
      if (entry.nextState !== "DRAFT") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["nextState"],
          message: "Initial transition with previousState=null must enter DRAFT",
        });
      }
    } else if (!isTransitionAllowed(entry.previousState, entry.nextState)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["nextState"],
        message: `Transition ${entry.previousState} -> ${entry.nextState} is not allowed`,
      });
    }

    if (entry.nextState === "REVOKED") {
      if (!entry.reason || entry.reason.trim().length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["reason"],
          message: "REVOKED transition record requires reason of at least 5 characters",
        });
      }
      if (entry.scope === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["scope"],
          message: "REVOKED transition record requires non-null revocation scope",
        });
      }
      return;
    }

    if (entry.scope !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["scope"],
        message: "scope must be null unless nextState is REVOKED",
      });
    }
    if (entry.revocationWithoutFullNotification !== false) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["revocationWithoutFullNotification"],
        message:
          "revocationWithoutFullNotification must be false unless nextState is REVOKED",
      });
    }
    if (
      (entry.nextState === "DEPRECATED" || entry.nextState === "RETIRED") &&
      (!entry.reason || entry.reason.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: `${entry.nextState} transition record requires reason of at least 3 characters`,
      });
    }
  });

export type StateTransitionRecord = z.infer<typeof StateTransitionRecordSchema>;

export function validateStateTransitionRecord(
  input: unknown
): ValidationResult<StateTransitionRecord> {
  const parsed = StateTransitionRecordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.map(String).join(".") || "$root",
        message: issue.message,
      })),
    };
  }
  return { ok: true, data: deepFreeze(structuredClone(parsed.data)) };
}

export interface ComponentReleaseRecord {
  readonly compositeKey: string;
  readonly currentState: ComponentLifecycleState;
  readonly definition: ComponentDefinition;
  readonly validatedDefinitionSnapshot: ComponentDefinition | null;
  readonly validatedAt: string | null;
  readonly transitionLedger: readonly StateTransitionRecord[];
}

export interface CreateReleaseDraftRequest {
  transitionId: string;
  timestamp: string;
  actor: TransitionActor;
  reason?: string;
}

export interface TransitionLifecycleRequest {
  transitionId: string;
  timestamp: string;
  targetState: ComponentLifecycleState;
  actor: TransitionActor;
  reason?: string;
  scope?: RevocationScope;
  revocationWithoutFullNotification?: boolean;
  /**
   * Optional candidate definition supplied during transition.
   * Permitted only to confirm structural equivalence after VALIDATED; any
   * structural change after VALIDATED is rejected fail-closed.
   */
  candidateDefinition?: unknown;
  /**
   * Optional retirement eligibility evidence evaluated only by an injected
   * authoritative verifier during DEPRECATED -> RETIRED.
   */
  retirementEvidence?: unknown;
}

/**
 * Trusted dependencies injected by server composition.
 * Role-based authorization is enforced outside this domain module.
 */
export interface TransitionLifecycleOptions {
  retirementEligibilityVerifier?: RetirementEligibilityVerifier;
}

export type LifecycleErrorCode =
  | "INVALID_COMPONENT_DEFINITION"
  | "INVALID_TRANSITION_INPUT"
  | "INVALID_RECORD_INTEGRITY"
  | "INVALID_TRANSITION_LEDGER"
  | "DUPLICATE_TRANSITION_ID"
  | "NON_MONOTONIC_TIMESTAMP"
  | "TERMINAL_STATE_LOCKED"
  | "INVALID_STATE_TRANSITION"
  | "REVOCATION_REASON_REQUIRED"
  | "REVOCATION_SCOPE_REQUIRED"
  | "GOVERNANCE_REASON_REQUIRED"
  | "RETIREMENT_ELIGIBILITY_VERIFICATION_UNAVAILABLE"
  | "RETIREMENT_ELIGIBILITY_NOT_MET"
  | "IMMUTABLE_POST_VALIDATION_MUTATION"
  | "MUTATION_ONLY_ALLOWED_IN_DRAFT";

export type LifecycleResult =
  | { ok: true; record: ComponentReleaseRecord }
  | { ok: false; code: LifecycleErrorCode; message: string };

const CreateDraftMetaSchema = z
  .object({
    transitionId: UuidSchema,
    timestamp: IsoDateTimeOffsetSchema,
    actor: TransitionActorSchema,
    reason: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();

const TransitionRequestSchema = z
  .object({
    transitionId: UuidSchema,
    timestamp: IsoDateTimeOffsetSchema,
    targetState: ComponentLifecycleStateSchema,
    actor: TransitionActorSchema,
    reason: z.string().trim().optional(),
    scope: RevocationScopeSchema.optional(),
    revocationWithoutFullNotification: z.boolean().optional(),
    candidateDefinition: z.unknown().optional(),
    retirementEvidence: z.unknown().optional(),
  })
  .strict();

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      deepFreeze(item);
    }
    return Object.freeze(value);
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return Object.freeze(value);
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

export function isPostValidationDefinitionImmutable(
  baseline: ComponentDefinition,
  candidate: ComponentDefinition
): boolean {
  return stableEqual(baseline, candidate);
}

function buildFrozenRecord(record: ComponentReleaseRecord): ComponentReleaseRecord {
  return deepFreeze(structuredClone(record));
}

/**
 * Default fail-closed retirement eligibility guard.
 * Until Usage Index, retention policy, and legal-hold proof mechanisms exist,
 * DEPRECATED -> RETIRED must fail closed.
 */
export const failClosedRetirementEligibilityVerifier: RetirementEligibilityVerifier =
  () => ({
    eligible: false,
    reason:
      "RETIREMENT_ELIGIBILITY_VERIFIER_REQUIRED: Dependency usage, retention, and legal-hold proof mechanisms are not implemented in P1",
  });

/**
 * Creates an initial release record in DRAFT state with explicit deterministic
 * transitionId and timestamp (no implicit clock or UUID generation).
 */
export function createComponentReleaseDraft(
  definitionInput: unknown,
  metaInput: CreateReleaseDraftRequest
): LifecycleResult {
  const defResult = validateComponentDefinition(definitionInput);
  if (!defResult.ok) {
    return {
      ok: false,
      code: "INVALID_COMPONENT_DEFINITION",
      message: defResult.issues.map((i) => `${i.path}: ${i.message}`).join("; "),
    };
  }

  const metaResult = CreateDraftMetaSchema.safeParse(metaInput);
  if (!metaResult.success) {
    return {
      ok: false,
      code: "INVALID_TRANSITION_INPUT",
      message: metaResult.error.issues
        .map((i) => `${i.path.join(".") || "$root"}: ${i.message}`)
        .join("; "),
    };
  }

  const definition = structuredClone(defResult.data);
  const entryCheck = StateTransitionRecordSchema.safeParse({
    transitionId: metaResult.data.transitionId,
    previousState: null,
    nextState: "DRAFT",
    actor: metaResult.data.actor,
    timestamp: metaResult.data.timestamp,
    reason: metaResult.data.reason ?? "Initial draft created",
    scope: null,
    revocationWithoutFullNotification: false,
  });

  if (!entryCheck.success) {
    return {
      ok: false,
      code: "INVALID_TRANSITION_INPUT",
      message: entryCheck.error.issues
        .map((i) => `${i.path.join(".") || "$root"}: ${i.message}`)
        .join("; "),
    };
  }

  return {
    ok: true,
    record: buildFrozenRecord({
      compositeKey: formatReleaseCompositeKey(extractReleaseIdentity(definition)),
      currentState: "DRAFT",
      definition,
      validatedDefinitionSnapshot: null,
      validatedAt: null,
      transitionLedger: [entryCheck.data],
    }),
  };
}

/**
 * Updates a release definition while and ONLY while currentState === "DRAFT"
 * and record integrity passes. Rejects rolled-back or post-VALIDATED edits.
 */
export function updateComponentReleaseDraft(
  record: ComponentReleaseRecord,
  nextDefinitionInput: unknown
): LifecycleResult {
  const integrityCheck = verifyReleaseRecordIntegrity(record);
  if (!integrityCheck.ok) {
    return integrityCheck;
  }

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

  const definition = structuredClone(defResult.data);
  return {
    ok: true,
    record: buildFrozenRecord({
      ...structuredClone(record),
      compositeKey: formatReleaseCompositeKey(extractReleaseIdentity(definition)),
      definition,
    }),
  };
}

function parseIsoTimestampMs(isoTimestamp: string): number {
  // Deterministic ISO-8601 string parsing (reads zero wall-clock state).
  return Date.parse(isoTimestamp);
}

function verifyTransitionLedgerIntegrity(
  record: ComponentReleaseRecord
):
  | { ok: true; validatedTimestamp: string | null; lastTimestamp: string }
  | { ok: false; code: LifecycleErrorCode; message: string } {
  if (!Array.isArray(record.transitionLedger) || record.transitionLedger.length === 0) {
    return {
      ok: false,
      code: "INVALID_TRANSITION_LEDGER",
      message: "transitionLedger must be a non-empty array of transition records",
    };
  }

  const seenTransitionIds = new Set<string>();
  let previousEntry: StateTransitionRecord | null = null;
  let validatedTimestamp: string | null = null;

  for (let i = 0; i < record.transitionLedger.length; i += 1) {
    const parsedEntry = StateTransitionRecordSchema.safeParse(record.transitionLedger[i]);
    if (!parsedEntry.success) {
      return {
        ok: false,
        code: "INVALID_TRANSITION_LEDGER",
        message: `Invalid transitionLedger entry at index ${i}`,
      };
    }

    const entry = parsedEntry.data;
    if (seenTransitionIds.has(entry.transitionId)) {
      return {
        ok: false,
        code: "DUPLICATE_TRANSITION_ID",
        message: `Duplicate transitionId ${entry.transitionId} detected in transitionLedger`,
      };
    }
    seenTransitionIds.add(entry.transitionId);

    if (i === 0) {
      if (entry.previousState !== null || entry.nextState !== "DRAFT") {
        return {
          ok: false,
          code: "INVALID_TRANSITION_LEDGER",
          message: "Initial transitionLedger entry must be null -> DRAFT",
        };
      }
    } else if (previousEntry) {
      if (entry.previousState !== previousEntry.nextState) {
        return {
          ok: false,
          code: "INVALID_TRANSITION_LEDGER",
          message: `Broken transitionLedger chain at index ${i}: expected previousState ${previousEntry.nextState}, got ${entry.previousState ?? "null"}`,
        };
      }
      if (parseIsoTimestampMs(entry.timestamp) < parseIsoTimestampMs(previousEntry.timestamp)) {
        return {
          ok: false,
          code: "NON_MONOTONIC_TIMESTAMP",
          message: `Non-monotonic timestamp in transitionLedger at index ${i}`,
        };
      }
    }

    if (entry.nextState === "VALIDATED") {
      if (validatedTimestamp !== null) {
        return {
          ok: false,
          code: "INVALID_TRANSITION_LEDGER",
          message: "transitionLedger cannot enter VALIDATED more than once",
        };
      }
      validatedTimestamp = entry.timestamp;
    }

    previousEntry = entry;
  }

  const lastEntry = previousEntry!;
  if (lastEntry.nextState !== record.currentState) {
    return {
      ok: false,
      code: "INVALID_RECORD_INTEGRITY",
      message: `currentState (${record.currentState}) does not match last transitionLedger nextState (${lastEntry.nextState})`,
    };
  }

  return {
    ok: true,
    validatedTimestamp,
    lastTimestamp: lastEntry.timestamp,
  };
}

function verifyReleaseRecordIntegrity(
  record: ComponentReleaseRecord
):
  | { ok: true; lastTimestamp: string }
  | { ok: false; code: LifecycleErrorCode; message: string } {
  if (!record || typeof record !== "object") {
    return {
      ok: false,
      code: "INVALID_RECORD_INTEGRITY",
      message: "Release record must be an object",
    };
  }

  const defResult = validateComponentDefinition(record.definition);
  if (!defResult.ok) {
    return {
      ok: false,
      code: "INVALID_COMPONENT_DEFINITION",
      message: defResult.issues.map((i) => `${i.path}: ${i.message}`).join("; "),
    };
  }

  const expectedCompositeKey = formatReleaseCompositeKey(
    extractReleaseIdentity(defResult.data)
  );
  if (record.compositeKey !== expectedCompositeKey) {
    return {
      ok: false,
      code: "INVALID_RECORD_INTEGRITY",
      message: `compositeKey mismatch: expected '${expectedCompositeKey}', got '${record.compositeKey}'`,
    };
  }

  const ledgerCheck = verifyTransitionLedgerIntegrity(record);
  if (!ledgerCheck.ok) {
    return ledgerCheck;
  }

  if (record.currentState === "DRAFT") {
    if (record.validatedAt !== null || record.validatedDefinitionSnapshot !== null) {
      return {
        ok: false,
        code: "INVALID_RECORD_INTEGRITY",
        message: "DRAFT release must not carry validatedAt or validatedDefinitionSnapshot",
      };
    }
    return { ok: true, lastTimestamp: ledgerCheck.lastTimestamp };
  }

  if (!ledgerCheck.validatedTimestamp || record.validatedAt !== ledgerCheck.validatedTimestamp) {
    return {
      ok: false,
      code: "INVALID_RECORD_INTEGRITY",
      message: "Post-validation release requires validatedAt matching the VALIDATED ledger entry timestamp",
    };
  }

  if (!record.validatedDefinitionSnapshot) {
    return {
      ok: false,
      code: "IMMUTABLE_POST_VALIDATION_MUTATION",
      message: `Post-validation release in state ${record.currentState} is missing sealed validatedDefinitionSnapshot`,
    };
  }

  const snapshotResult = validateComponentDefinition(record.validatedDefinitionSnapshot);
  if (!snapshotResult.ok) {
    return {
      ok: false,
      code: "IMMUTABLE_POST_VALIDATION_MUTATION",
      message: "validatedDefinitionSnapshot failed structural contract validation",
    };
  }

  if (
    !isPostValidationDefinitionImmutable(
      snapshotResult.data,
      defResult.data
    )
  ) {
    return {
      ok: false,
      code: "IMMUTABLE_POST_VALIDATION_MUTATION",
      message: `Component release definition was altered after VALIDATED (current state: ${record.currentState})`,
    };
  }

  return { ok: true, lastTimestamp: ledgerCheck.lastTimestamp };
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

function checkRetirementEligibility(
  record: ComponentReleaseRecord,
  timestamp: string,
  retirementEvidence: unknown,
  options?: TransitionLifecycleOptions
): { ok: true } | { ok: false; code: LifecycleErrorCode; message: string } {
  const verifier = options?.retirementEligibilityVerifier;
  if (!verifier) {
    const defaultVerdict = failClosedRetirementEligibilityVerifier({
      record,
      timestamp,
      evidence: retirementEvidence,
    });
    return {
      ok: false,
      code: "RETIREMENT_ELIGIBILITY_VERIFICATION_UNAVAILABLE",
      message: defaultVerdict.eligible
        ? "RETIREMENT_ELIGIBILITY_VERIFICATION_UNAVAILABLE"
        : defaultVerdict.reason,
    };
  }

  const parsedEvidence =
    RetirementEligibilityEvidenceSchema.safeParse(retirementEvidence);
  if (!parsedEvidence.success) {
    return {
      ok: false,
      code: "RETIREMENT_ELIGIBILITY_NOT_MET",
      message:
        "Retirement requires verified dependency usage, retention clearance, and legal-hold clearance evidence",
    };
  }

  const verdict = verifier({
    record,
    timestamp,
    evidence: parsedEvidence.data,
  });
  if (!verdict.eligible) {
    return {
      ok: false,
      code: "RETIREMENT_ELIGIBILITY_NOT_MET",
      message: verdict.reason,
    };
  }

  return { ok: true };
}

/**
 * Transitions a component release across the v1.2 7-state lifecycle.
 * Pure and deterministic: requires explicit transitionId and timestamp.
 */
export function transitionComponentReleaseState(
  record: ComponentReleaseRecord,
  requestInput: TransitionLifecycleRequest,
  options?: TransitionLifecycleOptions
): LifecycleResult {
  const integrityCheck = verifyReleaseRecordIntegrity(record);
  if (!integrityCheck.ok) {
    return integrityCheck;
  }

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

  if (record.transitionLedger.some((entry) => entry.transitionId === req.transitionId)) {
    return {
      ok: false,
      code: "DUPLICATE_TRANSITION_ID",
      message: `transitionId ${req.transitionId} already exists in transitionLedger`,
    };
  }

  if (
    parseIsoTimestampMs(req.timestamp) <
    parseIsoTimestampMs(integrityCheck.lastTimestamp)
  ) {
    return {
      ok: false,
      code: "NON_MONOTONIC_TIMESTAMP",
      message: `Transition timestamp (${req.timestamp}) cannot precede previous ledger timestamp (${integrityCheck.lastTimestamp})`,
    };
  }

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

  if (req.targetState === "RETIRED") {
    const retirementCheck = checkRetirementEligibility(
      record,
      req.timestamp,
      req.retirementEvidence,
      options
    );
    if (!retirementCheck.ok) {
      return retirementCheck;
    }
  }

  let nextDefinition = structuredClone(record.definition);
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
    nextDefinition = structuredClone(candidateParsed.data);
  }

  const candidateEntry = {
    transitionId: req.transitionId,
    previousState: fromState,
    nextState: req.targetState,
    actor: req.actor,
    timestamp: req.timestamp,
    reason: req.reason?.trim() ?? null,
    scope: req.targetState === "REVOKED" ? req.scope ?? null : null,
    revocationWithoutFullNotification:
      req.targetState === "REVOKED"
        ? Boolean(req.revocationWithoutFullNotification)
        : false,
  };

  const entryValidated = StateTransitionRecordSchema.safeParse(candidateEntry);
  if (!entryValidated.success) {
    return {
      ok: false,
      code: "INVALID_TRANSITION_INPUT",
      message: entryValidated.error.issues
        .map((i) => `${i.path.join(".") || "$root"}: ${i.message}`)
        .join("; "),
    };
  }

  const sealedSnapshot =
    record.validatedDefinitionSnapshot ??
    (req.targetState === "VALIDATED" ? structuredClone(nextDefinition) : null);

  return {
    ok: true,
    record: buildFrozenRecord({
      compositeKey: formatReleaseCompositeKey(extractReleaseIdentity(nextDefinition)),
      currentState: req.targetState,
      definition: nextDefinition,
      validatedDefinitionSnapshot: sealedSnapshot
        ? structuredClone(sealedSnapshot)
        : null,
      validatedAt:
        record.validatedAt ?? (req.targetState === "VALIDATED" ? req.timestamp : null),
      transitionLedger: [...structuredClone(record.transitionLedger), entryValidated.data],
    }),
  };
}
