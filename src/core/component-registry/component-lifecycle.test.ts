import { ComponentDefinition } from "./component-contracts";
import {
  COMPONENT_LIFECYCLE_STATES,
  ComponentLifecycleState,
  ComponentReleaseRecord,
  createComponentReleaseDraft,
  isTerminalLifecycleState,
  isTransitionAllowed,
  RetirementEligibilityEvidence,
  RetirementEligibilityVerifier,
  StateTransitionRecord,
  TransitionActor,
  transitionComponentReleaseState,
  updateComponentReleaseDraft,
  validateStateTransitionRecord,
} from "./component-lifecycle";

const ORG_ID = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";

const TX_ID_1 = "11111111-1111-4111-8111-111111111111";
const TX_ID_2 = "22222222-2222-4222-8222-222222222222";
const TX_ID_3 = "33333333-3333-4333-8333-333333333333";
const TX_ID_4 = "44444444-4444-4444-8444-444444444444";
const TX_ID_5 = "55555555-5555-4555-8555-555555555555";
const TX_ID_6 = "66666666-6666-4666-8666-666666666666";

const TS_1 = "2026-12-31T10:00:00.000Z";
const TS_2 = "2026-12-31T10:01:00.000Z";
const TS_3 = "2026-12-31T10:02:00.000Z";
const TS_4 = "2026-12-31T10:03:00.000Z";
const TS_5 = "2026-12-31T10:04:00.000Z";
const TS_6 = "2026-12-31T10:05:00.000Z";

const DEVELOPER_ACTOR: TransitionActor = {
  actorId: "user-dev-1",
  actorRole: "DEVELOPER_AUTHOR",
};

const PLATFORM_SECURITY_ACTOR: TransitionActor = {
  actorId: "user-sec-1",
  actorRole: "PLATFORM_SECURITY",
};

function makeValidToolDefinition(
  overrides?: Partial<Extract<ComponentDefinition, { componentType: "Tool" }>>
): Extract<ComponentDefinition, { componentType: "Tool" }> {
  return {
    organizationId: ORG_ID,
    componentType: "Tool",
    componentKey: "zoon.tools.invoice-lookup",
    version: "1.0.0",
    displayName: "Invoice Lookup Tool",
    description: "Reads verified invoice summary.",
    rightsScope: {
      visibility: "PLATFORM_INTERNAL",
      allowedOrganizationIds: [ORG_ID],
      executionModes: ["SANDBOX", "PRODUCTION"],
      commercialRights: "INTERNAL_ONLY",
    },
    capabilityContract: {
      declaredCapabilities: ["invoice.read"],
      requiredCapabilities: [],
      restrictedSystemClaimsForbidden: true,
      ioSchemaDeclared: true,
      declaredDependencyRefs: [],
    },
    toolSpec: {
      invocationMode: "SYNC",
      sideEffectLevel: "READ_ONLY",
      inputSchemaDeclared: true,
    },
    ...overrides,
  };
}

function makeValidRetirementEvidence(): RetirementEligibilityEvidence {
  return {
    noActiveDependentReleasesVerified: true,
    retentionPolicyClearedVerified: true,
    legalHoldClearVerified: true,
    evidenceIssuer: "governance-usage-index-verifier",
    verifiedAt: TS_6,
  };
}

function advanceToState(
  target: "DRAFT" | "VALIDATED" | "SIGNED" | "PUBLISHED" | "DEPRECATED"
): ComponentReleaseRecord {
  const draft = createComponentReleaseDraft(makeValidToolDefinition(), {
    transitionId: TX_ID_1,
    timestamp: TS_1,
    actor: DEVELOPER_ACTOR,
  });
  if (!draft.ok) throw new Error(draft.message);
  if (target === "DRAFT") return draft.record;

  const validated = transitionComponentReleaseState(draft.record, {
    transitionId: TX_ID_2,
    timestamp: TS_2,
    targetState: "VALIDATED",
    actor: DEVELOPER_ACTOR,
  });
  if (!validated.ok) throw new Error(validated.message);
  if (target === "VALIDATED") return validated.record;

  const signed = transitionComponentReleaseState(validated.record, {
    transitionId: TX_ID_3,
    timestamp: TS_3,
    targetState: "SIGNED",
    actor: PLATFORM_SECURITY_ACTOR,
  });
  if (!signed.ok) throw new Error(signed.message);
  if (target === "SIGNED") return signed.record;

  const published = transitionComponentReleaseState(signed.record, {
    transitionId: TX_ID_4,
    timestamp: TS_4,
    targetState: "PUBLISHED",
    actor: PLATFORM_SECURITY_ACTOR,
  });
  if (!published.ok) throw new Error(published.message);
  if (target === "PUBLISHED") return published.record;

  const deprecated = transitionComponentReleaseState(published.record, {
    transitionId: TX_ID_5,
    timestamp: TS_5,
    targetState: "DEPRECATED",
    actor: DEVELOPER_ACTOR,
    reason: "Superseded by version 1.1.0",
  });
  if (!deprecated.ok) throw new Error(deprecated.message);
  return deprecated.record;
}

describe("Component Registry v1.2 — P1 7-State Lifecycle & Corrections", () => {
  it("exposes strictly the 7 release states and excludes runtime/install states", () => {
    expect(COMPONENT_LIFECYCLE_STATES).toEqual([
      "DRAFT",
      "VALIDATED",
      "SIGNED",
      "PUBLISHED",
      "DEPRECATED",
      "REVOKED",
      "RETIRED",
    ]);
    expect(COMPONENT_LIFECYCLE_STATES).not.toContain("INSTALLED");
    expect(COMPONENT_LIFECYCLE_STATES).not.toContain("RUNNING");
    expect(COMPONENT_LIFECYCLE_STATES).not.toContain("ACTIVATED");
    expect(isTerminalLifecycleState("REVOKED")).toBe(true);
    expect(isTerminalLifecycleState("RETIRED")).toBe(true);
    expect(isTerminalLifecycleState("DEPRECATED")).toBe(false);
  });

  it("is strictly deterministic across identical inputs (explicit transitionId & timestamp)", () => {
    const runA = advanceToState("PUBLISHED");
    const runB = advanceToState("PUBLISHED");
    expect(runA).toEqual(runB);

    const badTx = createComponentReleaseDraft(makeValidToolDefinition(), {
      transitionId: "not-a-uuid",
      timestamp: TS_1,
      actor: DEVELOPER_ACTOR,
    });
    expect(badTx.ok).toBe(false);
    if (!badTx.ok) expect(badTx.code).toBe("INVALID_TRANSITION_INPUT");

    const badTs = createComponentReleaseDraft(makeValidToolDefinition(), {
      transitionId: TX_ID_1,
      timestamp: "2026-12-31 10:00:00",
      actor: DEVELOPER_ACTOR,
    });
    expect(badTs.ok).toBe(false);
    if (!badTs.ok) expect(badTs.code).toBe("INVALID_TRANSITION_INPUT");
  });

  describe("1. Retirement Guard (fail-closed until verified)", () => {
    it.each(["DRAFT", "VALIDATED", "SIGNED", "PUBLISHED"] as const)(
      "rejects %s -> RETIRED unconditionally with INVALID_STATE_TRANSITION",
      (sourceState) => {
        expect(isTransitionAllowed(sourceState, "RETIRED")).toBe(false);
        const record = advanceToState(sourceState);
        const res = transitionComponentReleaseState(record, {
          transitionId: TX_ID_6,
          timestamp: TS_6,
          targetState: "RETIRED",
          actor: PLATFORM_SECURITY_ACTOR,
          reason: "Attempting early retirement",
        });
        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.code).toBe("INVALID_STATE_TRANSITION");
        }
      }
    );

    it("fails closed on DEPRECATED -> RETIRED when no retirement verifier is available, even if caller supplies self-asserted evidence", () => {
      const deprecated = advanceToState("DEPRECATED");
      const res = transitionComponentReleaseState(deprecated, {
        transitionId: TX_ID_6,
        timestamp: TS_6,
        targetState: "RETIRED",
        actor: PLATFORM_SECURITY_ACTOR,
        reason: "Retire after deprecation",
        retirementEvidence: makeValidRetirementEvidence(),
      });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe("RETIREMENT_ELIGIBILITY_VERIFICATION_UNAVAILABLE");
      }
    });

    it("rejects DEPRECATED -> RETIRED when injected verifier receives incomplete or negative evidence", () => {
      const deprecated = advanceToState("DEPRECATED");
      const injectedVerifier: RetirementEligibilityVerifier = () => ({
        eligible: true,
      });

      const missingEvidence = transitionComponentReleaseState(
        deprecated,
        {
          transitionId: TX_ID_6,
          timestamp: TS_6,
          targetState: "RETIRED",
          actor: PLATFORM_SECURITY_ACTOR,
          reason: "Retire with missing evidence",
        },
        { retirementEligibilityVerifier: injectedVerifier }
      );
      expect(missingEvidence.ok).toBe(false);
      if (!missingEvidence.ok) {
        expect(missingEvidence.code).toBe("RETIREMENT_ELIGIBILITY_NOT_MET");
      }

      const activeDependentFailure = transitionComponentReleaseState(
        deprecated,
        {
          transitionId: TX_ID_6,
          timestamp: TS_6,
          targetState: "RETIRED",
          actor: PLATFORM_SECURITY_ACTOR,
          reason: "Retire with active dependency",
          retirementEvidence: {
            ...makeValidRetirementEvidence(),
            noActiveDependentReleasesVerified: false,
          },
        },
        { retirementEligibilityVerifier: injectedVerifier }
      );
      expect(activeDependentFailure.ok).toBe(false);
      if (!activeDependentFailure.ok) {
        expect(activeDependentFailure.code).toBe("RETIREMENT_ELIGIBILITY_NOT_MET");
      }

      const legalHoldVerifierReject: RetirementEligibilityVerifier = () => ({
        eligible: false,
        reason: "Active legal hold on organization release archive",
      });
      const deniedByVerifier = transitionComponentReleaseState(
        deprecated,
        {
          transitionId: TX_ID_6,
          timestamp: TS_6,
          targetState: "RETIRED",
          actor: PLATFORM_SECURITY_ACTOR,
          reason: "Retire while under legal hold",
          retirementEvidence: makeValidRetirementEvidence(),
        },
        { retirementEligibilityVerifier: legalHoldVerifierReject }
      );
      expect(deniedByVerifier.ok).toBe(false);
      if (!deniedByVerifier.ok) {
        expect(deniedByVerifier.code).toBe("RETIREMENT_ELIGIBILITY_NOT_MET");
      }
    });

    it("completes full happy path to terminal RETIRED only when explicit verifier and all clearance proofs succeed", () => {
      const deprecated = advanceToState("DEPRECATED");
      const strictVerifier: RetirementEligibilityVerifier = () => ({
        eligible: true,
      });

      const retired = transitionComponentReleaseState(
        deprecated,
        {
          transitionId: TX_ID_6,
          timestamp: TS_6,
          targetState: "RETIRED",
          actor: PLATFORM_SECURITY_ACTOR,
          reason: "End-of-life grace window and legal clearance completed",
          retirementEvidence: makeValidRetirementEvidence(),
        },
        { retirementEligibilityVerifier: strictVerifier }
      );
      expect(retired.ok).toBe(true);
      if (!retired.ok) return;

      expect(retired.record.currentState).toBe("RETIRED");
      expect(
        retired.record.transitionLedger.map(
          (e) => `${e.previousState ?? "NONE"}->${e.nextState}`
        )
      ).toEqual([
        "NONE->DRAFT",
        "DRAFT->VALIDATED",
        "VALIDATED->SIGNED",
        "SIGNED->PUBLISHED",
        "PUBLISHED->DEPRECATED",
        "DEPRECATED->RETIRED",
      ]);

      const afterRetired = transitionComponentReleaseState(retired.record, {
        transitionId: "77777777-7777-4777-8777-777777777777",
        timestamp: "2026-12-31T10:06:00.000Z",
        targetState: "PUBLISHED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(afterRetired.ok).toBe(false);
      if (!afterRetired.ok) {
        expect(afterRetired.code).toBe("TERMINAL_STATE_LOCKED");
      }
    });
  });

  describe("2. Revocation Rules & Forbidden Transitions", () => {
    it("rejects forbidden skips and backward transitions", () => {
      const illegalPairs: Array<[ComponentLifecycleState, ComponentLifecycleState]> = [
        ["DRAFT", "SIGNED"],
        ["DRAFT", "PUBLISHED"],
        ["DRAFT", "DEPRECATED"],
        ["DRAFT", "REVOKED"],
        ["VALIDATED", "DRAFT"],
        ["VALIDATED", "PUBLISHED"],
        ["SIGNED", "DRAFT"],
        ["PUBLISHED", "DRAFT"],
        ["DEPRECATED", "PUBLISHED"],
        ["REVOKED", "RETIRED"],
        ["RETIRED", "REVOKED"],
      ];

      for (const [from, to] of illegalPairs) {
        expect(isTransitionAllowed(from, to)).toBe(false);
      }

      const draft = advanceToState("DRAFT");
      const skip = transitionComponentReleaseState(draft, {
        transitionId: TX_ID_2,
        timestamp: TS_2,
        targetState: "PUBLISHED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(skip.ok).toBe(false);
      if (!skip.ok) expect(skip.code).toBe("INVALID_STATE_TRANSITION");
    });

    it("enforces revocation reason, scope, revocationWithoutFullNotification flag, and terminal lock", () => {
      const published = advanceToState("PUBLISHED");

      const missingReason = transitionComponentReleaseState(published, {
        transitionId: TX_ID_5,
        timestamp: TS_5,
        targetState: "REVOKED",
        actor: PLATFORM_SECURITY_ACTOR,
        scope: "VERSION_ONLY",
      });
      expect(missingReason.ok).toBe(false);
      if (!missingReason.ok) expect(missingReason.code).toBe("REVOCATION_REASON_REQUIRED");

      const missingScope = transitionComponentReleaseState(published, {
        transitionId: TX_ID_5,
        timestamp: TS_5,
        targetState: "REVOKED",
        actor: PLATFORM_SECURITY_ACTOR,
        reason: "Critical vulnerability discovered",
      });
      expect(missingScope.ok).toBe(false);
      if (!missingScope.ok) expect(missingScope.code).toBe("REVOCATION_SCOPE_REQUIRED");

      const revoked = transitionComponentReleaseState(published, {
        transitionId: TX_ID_5,
        timestamp: TS_5,
        targetState: "REVOKED",
        actor: PLATFORM_SECURITY_ACTOR,
        reason: "Critical vulnerability CVE-2026-0001",
        scope: "VERSION_ONLY",
        revocationWithoutFullNotification: true,
      });
      expect(revoked.ok).toBe(true);
      if (!revoked.ok) return;

      const lastEntry =
        revoked.record.transitionLedger[revoked.record.transitionLedger.length - 1];
      expect(lastEntry.nextState).toBe("REVOKED");
      expect(lastEntry.scope).toBe("VERSION_ONLY");
      expect(lastEntry.revocationWithoutFullNotification).toBe(true);

      const afterRevoked = transitionComponentReleaseState(revoked.record, {
        transitionId: TX_ID_6,
        timestamp: TS_6,
        targetState: "RETIRED",
        actor: PLATFORM_SECURITY_ACTOR,
        reason: "Attempt retirement after revoke",
      });
      expect(afterRevoked.ok).toBe(false);
      if (!afterRevoked.ok) expect(afterRevoked.code).toBe("TERMINAL_STATE_LOCKED");
    });

    it("requires governance reason on DEPRECATED", () => {
      const published = advanceToState("PUBLISHED");
      const missingReason = transitionComponentReleaseState(published, {
        transitionId: TX_ID_5,
        timestamp: TS_5,
        targetState: "DEPRECATED",
        actor: DEVELOPER_ACTOR,
      });
      expect(missingReason.ok).toBe(false);
      if (!missingReason.ok) {
        expect(missingReason.code).toBe("GOVERNANCE_REASON_REQUIRED");
      }
    });
  });

  describe("3. Actual Runtime Immutability", () => {
    it("freezes returned record, definition, nested objects, and transitionLedger at runtime", () => {
      const callerDef = makeValidToolDefinition();
      const draft = createComponentReleaseDraft(callerDef, {
        transitionId: TX_ID_1,
        timestamp: TS_1,
        actor: DEVELOPER_ACTOR,
      });
      expect(draft.ok).toBe(true);
      if (!draft.ok) return;

      // Mutating caller's input after creation must not mutate stored definition
      callerDef.displayName = "Mutated After Draft Creation";
      callerDef.rightsScope.allowedOrganizationIds.push(
        "99999999-9999-4999-8999-999999999999"
      );
      expect(draft.record.definition.displayName).toBe("Invoice Lookup Tool");
      expect(draft.record.definition.rightsScope.allowedOrganizationIds).toEqual([
        ORG_ID,
      ]);

      const validated = transitionComponentReleaseState(draft.record, {
        transitionId: TX_ID_2,
        timestamp: TS_2,
        targetState: "VALIDATED",
        actor: DEVELOPER_ACTOR,
      });
      expect(validated.ok).toBe(true);
      if (!validated.ok) return;

      expect(Object.isFrozen(validated.record)).toBe(true);
      expect(Object.isFrozen(validated.record.definition)).toBe(true);
      expect(Object.isFrozen(validated.record.definition.rightsScope)).toBe(true);
      expect(Object.isFrozen(validated.record.definition.rightsScope.executionModes)).toBe(
        true
      );
      expect(Object.isFrozen(validated.record.transitionLedger)).toBe(true);
      expect(Object.isFrozen(validated.record.transitionLedger[0])).toBe(true);

      // Direct in-place mutation attempts must fail at runtime (frozen across realms)
      expect(() => {
        (validated.record as { currentState: ComponentLifecycleState }).currentState =
          "DRAFT";
      }).toThrow(/read only|not extensible/i);

      expect(() => {
        (validated.record.definition as { displayName: string }).displayName =
          "Direct Property Tamper";
      }).toThrow(/read only|not extensible/i);

      expect(() => {
        (validated.record.definition.rightsScope.allowedOrganizationIds as string[]).push(
          "99999999-9999-4999-8999-999999999999"
        );
      }).toThrow(/read only|not extensible/i);

      expect(() => {
        (validated.record.transitionLedger as StateTransitionRecord[]).push(
          validated.record.transitionLedger[0]
        );
      }).toThrow(/read only|not extensible/i);
    });

    it("rejects both cloned/tampered record definitions and candidateDefinition mutations after VALIDATED", () => {
      const validated = advanceToState("VALIDATED");

      // Direct draft helper rejected after VALIDATED
      const editAfterValidated = updateComponentReleaseDraft(
        validated,
        makeValidToolDefinition({ displayName: "Tampered Display Name" })
      );
      expect(editAfterValidated.ok).toBe(false);
      if (!editAfterValidated.ok) {
        expect(editAfterValidated.code).toBe("MUTATION_ONLY_ALLOWED_IN_DRAFT");
      }

      // Cloned record whose definition was altered without re-sealing is rejected fail-closed
      const forgedCopy: ComponentReleaseRecord = {
        ...structuredClone(validated),
        definition: makeValidToolDefinition({
          displayName: "Tampered via Cloned Record",
        }),
      };
      const transitionWithForgedCopy = transitionComponentReleaseState(forgedCopy, {
        transitionId: TX_ID_3,
        timestamp: TS_3,
        targetState: "SIGNED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(transitionWithForgedCopy.ok).toBe(false);
      if (!transitionWithForgedCopy.ok) {
        expect(transitionWithForgedCopy.code).toBe("IMMUTABLE_POST_VALIDATION_MUTATION");
      }

      // Cloned record stripping validatedDefinitionSnapshot is also rejected fail-closed
      const strippedSnapshotCopy: ComponentReleaseRecord = {
        ...structuredClone(validated),
        validatedDefinitionSnapshot: null,
      };
      const transitionWithStrippedSnapshot = transitionComponentReleaseState(
        strippedSnapshotCopy,
        {
          transitionId: TX_ID_3,
          timestamp: TS_3,
          targetState: "SIGNED",
          actor: PLATFORM_SECURITY_ACTOR,
        }
      );
      expect(transitionWithStrippedSnapshot.ok).toBe(false);
      if (!transitionWithStrippedSnapshot.ok) {
        expect(transitionWithStrippedSnapshot.code).toBe(
          "IMMUTABLE_POST_VALIDATION_MUTATION"
        );
      }

      // Mutated candidateDefinition during transition is rejected
      const mutatedCandidate = transitionComponentReleaseState(validated, {
        transitionId: TX_ID_3,
        timestamp: TS_3,
        targetState: "SIGNED",
        actor: PLATFORM_SECURITY_ACTOR,
        candidateDefinition: makeValidToolDefinition({
          description: "Tampered description after VALIDATED",
        }),
      });
      expect(mutatedCandidate.ok).toBe(false);
      if (!mutatedCandidate.ok) {
        expect(mutatedCandidate.code).toBe("IMMUTABLE_POST_VALIDATION_MUTATION");
      }
    });
  });

  describe("4. Runtime StateTransitionRecordSchema Validation", () => {
    it("accepts structurally and semantically valid transition records", () => {
      const initialEntry = validateStateTransitionRecord({
        transitionId: TX_ID_1,
        previousState: null,
        nextState: "DRAFT",
        actor: DEVELOPER_ACTOR,
        timestamp: TS_1,
        reason: "Initial draft created",
        scope: null,
        revocationWithoutFullNotification: false,
      });
      expect(initialEntry.ok).toBe(true);

      const revokedEntry = validateStateTransitionRecord({
        transitionId: TX_ID_5,
        previousState: "PUBLISHED",
        nextState: "REVOKED",
        actor: PLATFORM_SECURITY_ACTOR,
        timestamp: TS_5,
        reason: "Emergency CVE containment",
        scope: "ORGANIZATION_PUBLISHER",
        revocationWithoutFullNotification: true,
      });
      expect(revokedEntry.ok).toBe(true);

      const retiredEntry = validateStateTransitionRecord({
        transitionId: TX_ID_6,
        previousState: "DEPRECATED",
        nextState: "RETIRED",
        actor: PLATFORM_SECURITY_ACTOR,
        timestamp: TS_6,
        reason: "Clearance completed",
        scope: null,
        revocationWithoutFullNotification: false,
      });
      expect(retiredEntry.ok).toBe(true);
    });

    it("rejects invalid transition records (edges, null-origin target, revocation fields, extra keys)", () => {
      // Null previousState targeting non-DRAFT
      expect(
        validateStateTransitionRecord({
          transitionId: TX_ID_1,
          previousState: null,
          nextState: "PUBLISHED",
          actor: DEVELOPER_ACTOR,
          timestamp: TS_1,
          reason: "Invalid origin state",
          scope: null,
          revocationWithoutFullNotification: false,
        }).ok
      ).toBe(false);

      // Illegal transition edge SIGNED -> RETIRED
      expect(
        validateStateTransitionRecord({
          transitionId: TX_ID_4,
          previousState: "SIGNED",
          nextState: "RETIRED",
          actor: PLATFORM_SECURITY_ACTOR,
          timestamp: TS_4,
          reason: "Bypass deprecation",
          scope: null,
          revocationWithoutFullNotification: false,
        }).ok
      ).toBe(false);

      // REVOKED without scope
      expect(
        validateStateTransitionRecord({
          transitionId: TX_ID_5,
          previousState: "PUBLISHED",
          nextState: "REVOKED",
          actor: PLATFORM_SECURITY_ACTOR,
          timestamp: TS_5,
          reason: "Security violation",
          scope: null,
          revocationWithoutFullNotification: false,
        }).ok
      ).toBe(false);

      // Non-REVOKED carrying revocationWithoutFullNotification: true
      expect(
        validateStateTransitionRecord({
          transitionId: TX_ID_2,
          previousState: "DRAFT",
          nextState: "VALIDATED",
          actor: DEVELOPER_ACTOR,
          timestamp: TS_2,
          reason: null,
          scope: null,
          revocationWithoutFullNotification: true,
        }).ok
      ).toBe(false);

      // DEPRECATED without reason
      expect(
        validateStateTransitionRecord({
          transitionId: TX_ID_5,
          previousState: "PUBLISHED",
          nextState: "DEPRECATED",
          actor: DEVELOPER_ACTOR,
          timestamp: TS_5,
          reason: null,
          scope: null,
          revocationWithoutFullNotification: false,
        }).ok
      ).toBe(false);

      // Unknown extra field rejected by strict schema
      expect(
        validateStateTransitionRecord({
          transitionId: TX_ID_2,
          previousState: "DRAFT",
          nextState: "VALIDATED",
          actor: DEVELOPER_ACTOR,
          timestamp: TS_2,
          reason: null,
          scope: null,
          revocationWithoutFullNotification: false,
          unexpectedField: "bad",
        }).ok
      ).toBe(false);
    });
  });

  describe("5. Final Integrity Guards: Ledger Consistency, Rollback Prevention, CompositeKey, Unique IDs & Monotonic Time", () => {
    it("blocks bypassing post-VALIDATED immutability by rolling back currentState to DRAFT in a cloned record", () => {
      const validated = advanceToState("VALIDATED");
      const rolledBackClone: ComponentReleaseRecord = {
        ...structuredClone(validated),
        currentState: "DRAFT",
      };

      const editAttempt = updateComponentReleaseDraft(
        rolledBackClone,
        makeValidToolDefinition({ displayName: "Bypass Attempt" })
      );
      expect(editAttempt.ok).toBe(false);
      if (!editAttempt.ok) {
        expect(editAttempt.code).toBe("INVALID_RECORD_INTEGRITY");
      }

      const transitionAttempt = transitionComponentReleaseState(rolledBackClone, {
        transitionId: TX_ID_3,
        timestamp: TS_3,
        targetState: "VALIDATED",
        actor: DEVELOPER_ACTOR,
      });
      expect(transitionAttempt.ok).toBe(false);
      if (!transitionAttempt.ok) {
        expect(transitionAttempt.code).toBe("INVALID_RECORD_INTEGRITY");
      }
    });

    it("rejects empty, malformed, out-of-order, or mismatched transitionLedger histories", () => {
      const signed = advanceToState("SIGNED");

      // Empty ledger
      const emptyLedger: ComponentReleaseRecord = {
        ...structuredClone(signed),
        transitionLedger: [],
      };
      const emptyRes = transitionComponentReleaseState(emptyLedger, {
        transitionId: TX_ID_4,
        timestamp: TS_4,
        targetState: "PUBLISHED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(emptyRes.ok).toBe(false);
      if (!emptyRes.ok) expect(emptyRes.code).toBe("INVALID_TRANSITION_LEDGER");

      // Broken chain (skip previousState match)
      const clonedLedger = structuredClone(signed.transitionLedger) as StateTransitionRecord[];
      clonedLedger[2] = {
        ...clonedLedger[2],
        previousState: "DRAFT",
      };
      const brokenChain: ComponentReleaseRecord = {
        ...structuredClone(signed),
        transitionLedger: clonedLedger,
      };
      const brokenRes = transitionComponentReleaseState(brokenChain, {
        transitionId: TX_ID_4,
        timestamp: TS_4,
        targetState: "PUBLISHED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(brokenRes.ok).toBe(false);
      if (!brokenRes.ok) expect(brokenRes.code).toBe("INVALID_TRANSITION_LEDGER");

      // Mismatched currentState vs last ledger entry
      const stateMismatch: ComponentReleaseRecord = {
        ...structuredClone(signed),
        currentState: "VALIDATED",
      };
      const mismatchRes = transitionComponentReleaseState(stateMismatch, {
        transitionId: TX_ID_4,
        timestamp: TS_4,
        targetState: "SIGNED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(mismatchRes.ok).toBe(false);
      if (!mismatchRes.ok) expect(mismatchRes.code).toBe("INVALID_RECORD_INTEGRITY");

      // Duplicate transitionId inside existing ledger
      const dupLedger = structuredClone(signed.transitionLedger) as StateTransitionRecord[];
      dupLedger[2] = {
        ...dupLedger[2],
        transitionId: dupLedger[0].transitionId,
      };
      const dupInLedgerRes = transitionComponentReleaseState(
        {
          ...structuredClone(signed),
          transitionLedger: dupLedger,
        },
        {
          transitionId: TX_ID_4,
          timestamp: TS_4,
          targetState: "PUBLISHED",
          actor: PLATFORM_SECURITY_ACTOR,
        }
      );
      expect(dupInLedgerRes.ok).toBe(false);
      if (!dupInLedgerRes.ok) expect(dupInLedgerRes.code).toBe("DUPLICATE_TRANSITION_ID");

      // Non-monotonic timestamp inside existing ledger
      const nonMonoLedger = structuredClone(signed.transitionLedger) as StateTransitionRecord[];
      nonMonoLedger[2] = {
        ...nonMonoLedger[2],
        timestamp: TS_1,
      };
      const nonMonoLedgerRes = transitionComponentReleaseState(
        {
          ...structuredClone(signed),
          transitionLedger: nonMonoLedger,
        },
        {
          transitionId: TX_ID_4,
          timestamp: TS_4,
          targetState: "PUBLISHED",
          actor: PLATFORM_SECURITY_ACTOR,
        }
      );
      expect(nonMonoLedgerRes.ok).toBe(false);
      if (!nonMonoLedgerRes.ok) expect(nonMonoLedgerRes.code).toBe("NON_MONOTONIC_TIMESTAMP");
    });

    it("rejects compositeKey tampering and invalid validatedAt metadata", () => {
      const validated = advanceToState("VALIDATED");

      const tamperedCompositeKey: ComponentReleaseRecord = {
        ...structuredClone(validated),
        compositeKey: `${ORG_ID}:Tool:zoon.tools.other@1.0.0`,
      };
      const keyRes = transitionComponentReleaseState(tamperedCompositeKey, {
        transitionId: TX_ID_3,
        timestamp: TS_3,
        targetState: "SIGNED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(keyRes.ok).toBe(false);
      if (!keyRes.ok) expect(keyRes.code).toBe("INVALID_RECORD_INTEGRITY");

      const missingValidatedAt: ComponentReleaseRecord = {
        ...structuredClone(validated),
        validatedAt: null,
      };
      const valAtNullRes = transitionComponentReleaseState(missingValidatedAt, {
        transitionId: TX_ID_3,
        timestamp: TS_3,
        targetState: "SIGNED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(valAtNullRes.ok).toBe(false);
      if (!valAtNullRes.ok) expect(valAtNullRes.code).toBe("INVALID_RECORD_INTEGRITY");

      const mismatchedValidatedAt: ComponentReleaseRecord = {
        ...structuredClone(validated),
        validatedAt: TS_3,
      };
      const valAtMismatchRes = transitionComponentReleaseState(mismatchedValidatedAt, {
        transitionId: TX_ID_3,
        timestamp: TS_3,
        targetState: "SIGNED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(valAtMismatchRes.ok).toBe(false);
      if (!valAtMismatchRes.ok) expect(valAtMismatchRes.code).toBe("INVALID_RECORD_INTEGRITY");

      const draft = advanceToState("DRAFT");
      const forgedDraftValidatedAt: ComponentReleaseRecord = {
        ...structuredClone(draft),
        validatedAt: TS_1,
      };
      const forgedDraftRes = updateComponentReleaseDraft(
        forgedDraftValidatedAt,
        makeValidToolDefinition({ displayName: "Should fail integrity" })
      );
      expect(forgedDraftRes.ok).toBe(false);
      if (!forgedDraftRes.ok) expect(forgedDraftRes.code).toBe("INVALID_RECORD_INTEGRITY");
    });

    it("rejects duplicate transitionId and non-monotonic timestamps on new transitions", () => {
      const validated = advanceToState("VALIDATED");

      const duplicateIdRes = transitionComponentReleaseState(validated, {
        transitionId: TX_ID_2, // already used in DRAFT -> VALIDATED
        timestamp: TS_3,
        targetState: "SIGNED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(duplicateIdRes.ok).toBe(false);
      if (!duplicateIdRes.ok) {
        expect(duplicateIdRes.code).toBe("DUPLICATE_TRANSITION_ID");
      }

      const olderTimestampRes = transitionComponentReleaseState(validated, {
        transitionId: TX_ID_3,
        timestamp: TS_1, // earlier than VALIDATED TS_2
        targetState: "SIGNED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(olderTimestampRes.ok).toBe(false);
      if (!olderTimestampRes.ok) {
        expect(olderTimestampRes.code).toBe("NON_MONOTONIC_TIMESTAMP");
      }

      // Same timestamp as previous entry is accepted (>= monotonic)
      const equalTimestampRes = transitionComponentReleaseState(validated, {
        transitionId: TX_ID_3,
        timestamp: TS_2,
        targetState: "SIGNED",
        actor: PLATFORM_SECURITY_ACTOR,
      });
      expect(equalTimestampRes.ok).toBe(true);
    });
  });
});
