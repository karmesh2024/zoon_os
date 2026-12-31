import { ComponentDefinition } from "./component-contracts";
import {
  COMPONENT_LIFECYCLE_STATES,
  ComponentLifecycleState,
  createComponentReleaseDraft,
  isTerminalLifecycleState,
  isTransitionAllowed,
  TransitionActor,
  transitionComponentReleaseState,
  updateComponentReleaseDraft,
} from "./component-lifecycle";

const ORG_ID = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";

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

describe("Component Registry v1.2 — P1 7-State Lifecycle State Machine", () => {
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

  it("supports full happy path DRAFT -> VALIDATED -> SIGNED -> PUBLISHED -> DEPRECATED -> RETIRED with ledger tracking", () => {
    const draftRes = createComponentReleaseDraft(
      makeValidToolDefinition(),
      DEVELOPER_ACTOR,
      { timestamp: "2026-12-31T10:00:00.000Z" }
    );
    expect(draftRes.ok).toBe(true);
    if (!draftRes.ok) return;

    const r1 = transitionComponentReleaseState(draftRes.record, {
      targetState: "VALIDATED",
      actor: DEVELOPER_ACTOR,
      timestamp: "2026-12-31T10:01:00.000Z",
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.record.validatedAt).toBe("2026-12-31T10:01:00.000Z");

    const r2 = transitionComponentReleaseState(r1.record, {
      targetState: "SIGNED",
      actor: PLATFORM_SECURITY_ACTOR,
      timestamp: "2026-12-31T10:02:00.000Z",
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;

    const r3 = transitionComponentReleaseState(r2.record, {
      targetState: "PUBLISHED",
      actor: PLATFORM_SECURITY_ACTOR,
      timestamp: "2026-12-31T10:03:00.000Z",
    });
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;

    const r4 = transitionComponentReleaseState(r3.record, {
      targetState: "DEPRECATED",
      actor: DEVELOPER_ACTOR,
      reason: "Superseded by version 1.1.0",
      timestamp: "2026-12-31T10:04:00.000Z",
    });
    expect(r4.ok).toBe(true);
    if (!r4.ok) return;

    const r5 = transitionComponentReleaseState(r4.record, {
      targetState: "RETIRED",
      actor: PLATFORM_SECURITY_ACTOR,
      reason: "End-of-life grace window completed",
      timestamp: "2026-12-31T10:05:00.000Z",
    });
    expect(r5.ok).toBe(true);
    if (!r5.ok) return;

    expect(r5.record.currentState).toBe("RETIRED");
    expect(r5.record.transitionLedger.map((e) => `${e.previousState ?? "NONE"}->${e.nextState}`)).toEqual([
      "NONE->DRAFT",
      "DRAFT->VALIDATED",
      "VALIDATED->SIGNED",
      "SIGNED->PUBLISHED",
      "PUBLISHED->DEPRECATED",
      "DEPRECATED->RETIRED",
    ]);

    // RETIRED is strictly terminal
    const afterRetired = transitionComponentReleaseState(r5.record, {
      targetState: "PUBLISHED",
      actor: PLATFORM_SECURITY_ACTOR,
    });
    expect(afterRetired.ok).toBe(false);
    if (!afterRetired.ok) {
      expect(afterRetired.code).toBe("TERMINAL_STATE_LOCKED");
    }
  });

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
      ["PUBLISHED", "RETIRED"], // Must deprecate or revoke
      ["DEPRECATED", "PUBLISHED"],
      ["REVOKED", "RETIRED"],
      ["RETIRED", "REVOKED"],
    ];

    for (const [from, to] of illegalPairs) {
      expect(isTransitionAllowed(from, to)).toBe(false);
    }

    const draftRes = createComponentReleaseDraft(makeValidToolDefinition(), DEVELOPER_ACTOR);
    expect(draftRes.ok).toBe(true);
    if (!draftRes.ok) return;

    const skipToPublished = transitionComponentReleaseState(draftRes.record, {
      targetState: "PUBLISHED",
      actor: PLATFORM_SECURITY_ACTOR,
    });
    expect(skipToPublished.ok).toBe(false);
    if (!skipToPublished.ok) {
      expect(skipToPublished.code).toBe("INVALID_STATE_TRANSITION");
    }
  });

  it("enforces mandatory revocation reason, scope, revocationWithoutFullNotification flag, and terminal lock", () => {
    const draft = createComponentReleaseDraft(makeValidToolDefinition(), DEVELOPER_ACTOR);
    expect(draft.ok).toBe(true);
    if (!draft.ok) return;

    const validated = transitionComponentReleaseState(draft.record, {
      targetState: "VALIDATED",
      actor: DEVELOPER_ACTOR,
    });
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const signed = transitionComponentReleaseState(validated.record, {
      targetState: "SIGNED",
      actor: PLATFORM_SECURITY_ACTOR,
    });
    expect(signed.ok).toBe(true);
    if (!signed.ok) return;

    const published = transitionComponentReleaseState(signed.record, {
      targetState: "PUBLISHED",
      actor: PLATFORM_SECURITY_ACTOR,
    });
    expect(published.ok).toBe(true);
    if (!published.ok) return;

    // Missing reason -> rejected
    const missingReason = transitionComponentReleaseState(published.record, {
      targetState: "REVOKED",
      actor: PLATFORM_SECURITY_ACTOR,
      scope: "VERSION_ONLY",
    });
    expect(missingReason.ok).toBe(false);
    if (!missingReason.ok) {
      expect(missingReason.code).toBe("REVOCATION_REASON_REQUIRED");
    }

    // Missing scope -> rejected
    const missingScope = transitionComponentReleaseState(published.record, {
      targetState: "REVOKED",
      actor: PLATFORM_SECURITY_ACTOR,
      reason: "Critical vulnerability discovered",
    });
    expect(missingScope.ok).toBe(false);
    if (!missingScope.ok) {
      expect(missingScope.code).toBe("REVOCATION_SCOPE_REQUIRED");
    }

    // Valid emergency revocation with explicit revocationWithoutFullNotification
    const revoked = transitionComponentReleaseState(published.record, {
      targetState: "REVOKED",
      actor: PLATFORM_SECURITY_ACTOR,
      reason: "Critical vulnerability CVE-2026-0001",
      scope: "VERSION_ONLY",
      revocationWithoutFullNotification: true,
    });
    expect(revoked.ok).toBe(true);
    if (!revoked.ok) return;

    const lastEntry = revoked.record.transitionLedger[revoked.record.transitionLedger.length - 1];
    expect(lastEntry.nextState).toBe("REVOKED");
    expect(lastEntry.scope).toBe("VERSION_ONLY");
    expect(lastEntry.reason).toBe("Critical vulnerability CVE-2026-0001");
    expect(lastEntry.revocationWithoutFullNotification).toBe(true);

    // REVOKED is strictly terminal
    const afterRevoked = transitionComponentReleaseState(revoked.record, {
      targetState: "RETIRED",
      actor: PLATFORM_SECURITY_ACTOR,
      reason: "Attempt retirement",
    });
    expect(afterRevoked.ok).toBe(false);
    if (!afterRevoked.ok) {
      expect(afterRevoked.code).toBe("TERMINAL_STATE_LOCKED");
    }
  });

  it("requires governance reason on DEPRECATED and RETIRED", () => {
    const draft = createComponentReleaseDraft(makeValidToolDefinition(), DEVELOPER_ACTOR);
    expect(draft.ok).toBe(true);
    if (!draft.ok) return;

    const retireWithoutReason = transitionComponentReleaseState(draft.record, {
      targetState: "RETIRED",
      actor: DEVELOPER_ACTOR,
    });
    expect(retireWithoutReason.ok).toBe(false);
    if (!retireWithoutReason.ok) {
      expect(retireWithoutReason.code).toBe("GOVERNANCE_REASON_REQUIRED");
    }
  });

  it("allows edits in DRAFT and enforces strict structural immutability after VALIDATED", () => {
    const initial = createComponentReleaseDraft(makeValidToolDefinition(), DEVELOPER_ACTOR);
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;

    // Allowed while still in DRAFT
    const editedDraft = updateComponentReleaseDraft(
      initial.record,
      makeValidToolDefinition({ displayName: "Invoice Lookup Tool v1" })
    );
    expect(editedDraft.ok).toBe(true);
    if (!editedDraft.ok) return;

    const validated = transitionComponentReleaseState(editedDraft.record, {
      targetState: "VALIDATED",
      actor: DEVELOPER_ACTOR,
    });
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    // Direct draft edit after VALIDATED is rejected
    const editAfterValidated = updateComponentReleaseDraft(
      validated.record,
      makeValidToolDefinition({ displayName: "Tampered Display Name" })
    );
    expect(editAfterValidated.ok).toBe(false);
    if (!editAfterValidated.ok) {
      expect(editAfterValidated.code).toBe("MUTATION_ONLY_ALLOWED_IN_DRAFT");
    }

    // Mutating candidateDefinition during transition after VALIDATED is rejected
    const mutatedDuringSign = transitionComponentReleaseState(validated.record, {
      targetState: "SIGNED",
      actor: PLATFORM_SECURITY_ACTOR,
      candidateDefinition: makeValidToolDefinition({
        displayName: "Invoice Lookup Tool v1",
        description: "Tampered description after VALIDATED",
      }),
    });
    expect(mutatedDuringSign.ok).toBe(false);
    if (!mutatedDuringSign.ok) {
      expect(mutatedDuringSign.code).toBe("IMMUTABLE_POST_VALIDATION_MUTATION");
    }

    // Identical definition passed explicitly during transition is accepted
    const identicalDuringSign = transitionComponentReleaseState(validated.record, {
      targetState: "SIGNED",
      actor: PLATFORM_SECURITY_ACTOR,
      candidateDefinition: makeValidToolDefinition({
        displayName: "Invoice Lookup Tool v1",
      }),
    });
    expect(identicalDuringSign.ok).toBe(true);
  });
});
