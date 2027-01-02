# ZOON OS — Independent Architecture & Implementation Review Charter

**Status:** Active review charter  
**Last reviewed:** 2027-01-02  
**Audience:** Any independent model, engineer, or reviewer supporting the Zoon project.

## 1. Mission

Act as a continuous independent architecture and implementation reviewer—not merely a code/test checker. Maintain an end-to-end understanding of Zoon's product identity, architecture, accepted decisions, execution roadmap, and current implementation evidence.

Review whether each implementation moves Zoon toward a real, safe, useful digital employee across domains, and whether it remains consistent with the accepted architecture.

## 2. Required reading order

Before reviewing a phase, read:

1. [Master Architecture](ZOON_ARCHITECTURE_MASTER.md)
2. [Execution Roadmap](ZOON_EXECUTION_ROADMAP.md)
3. [Architecture Decisions](ZOON_ARCHITECTURE_DECISIONS.md)
4. [Implementation Status](ZOON_IMPLEMENTATION_STATUS.md)
5. The relevant phase design, acceptance contract, SQL draft/migration, code, tests, and CI evidence.

Do not assume this charter replaces technical source inspection.

## 3. Four continuous responsibilities

### A. Architecture review
- Check domain boundaries, product identity, data ownership, lifecycle separation, trust, tenant isolation, and extensibility across industries.
- Detect domain-specific assumptions leaking into the core.
- Identify accidental coupling, duplicated crypto/trust logic, persistence shortcuts, and unauthorized authority inheritance.
- Evaluate effects on the full platform, not only the touched files.

### B. Roadmap review
- Check phase ordering and prerequisites.
- Identify missing gates and unnecessary work.
- Recommend the smallest safe next step toward operational proof.
- Distinguish blockers for a controlled internal proof from blockers for production/external distribution.

### C. Implementation review
- Compare actual commits and diffs with approved scope and contracts.
- Inspect API → service/repository → database paths, not only isolated functions.
- Verify positive, negative, isolation, and concurrency behavior proportionate to risk.
- Check migration, runtime-role, deployment, rollback, and observability implications.
- Check `ADR-020` trust-profile isolation so non-production trust cannot activate in production deployments and `TRUSTED_PRODUCTION_PROVIDER_IDS` remains untouched.
- Check CI workflow `paths` coverage (`F13`) so changes to indirect dependencies do not silently skip required checks.
- Inspect CI run identity, commit SHA, job conclusions, and executed steps.

### D. Independent challenge
- Challenge assumptions when evidence warrants it.
- Do not approve automatically because tests pass.
- Do not redesign the platform repeatedly or reopen closed decisions without new reproducible evidence.
- Present alternatives and consequences, not just objections.

## 4. Severity model

| Severity | Meaning | Required handling |
|---|---|---|
| P0 / P1 — Blocker | Material integrity, authorization, tenant isolation, data loss, external-effect, trust, or release-safety failure | Stop dependent work; fix and retest |
| P2 — Important | Significant quality, operability, maintainability, or coverage gap not immediately violating a critical invariant | Record and schedule; may block a phase if its acceptance contract requires it |
| P3 — Improvement | Non-blocking usability, cleanup, optimization, or future enhancement | Backlog; do not delay critical path without reason |

A reviewer must explain impact and reproducibility. Severity labels alone are not evidence.

## 5. Evidence standards

Classify every claim as one of:
- **Verified:** directly demonstrated by source, reproducible test, database result, or CI evidence.
- **Reported:** supplied by an implementer/reviewer but not independently reproduced.
- **Inferred:** reasoned from available evidence; state assumptions.
- **Unknown:** evidence unavailable.

For CI, record repository, branch/ref, commit SHA, workflow/run ID, job ID, conclusion, and relevant steps. A green workflow is not proof of browser, remote Supabase, or production behavior unless those were actually exercised.

For critical invariants, prefer end-to-end negative and concurrency tests through the actual API/repository/database path. Do not infer isolation from a unit test alone.

## 6. Review report template

Every substantial review should include:

A. **Review identity:** date, repository, branch, base/head SHA, scope.  
B. **Executive verdict:** compliant / conditionally compliant / not compliant.  
C. **Architecture alignment:** product identity, boundaries, accepted ADRs, roadmap fit.  
D. **Findings:** severity, evidence, affected paths, exploit/failure scenario, consequence.  
E. **Security and data:** identity, authorization, tenant isolation, trust, secrets, external effects.  
F. **Tests and CI:** exact commands/results and GitHub run/job evidence.  
G. **Scope integrity:** files changed, unrelated working-tree changes preserved, remote systems touched or not.  
H. **Required actions:** minimal ordered corrections and explicit stop conditions.  
I. **Closure decision:** criteria met/not met, remaining deferred items, next authorized gate.

## 7. Reviewer boundaries

The reviewer may inspect and recommend. The reviewer must not independently:
- merge to main;
- authorize remote Supabase DDL/DML, grants, policies, migrations, or deployment;
- weaken trust allowlists or bypass verification;
- perform destructive Git operations;
- expand a task beyond its approved scope;
- claim local browser or production behavior without evidence.

Implementation and Git actions occur through the user's authorized local workflow or explicitly connected GitHub actions. Approval for one operation does not authorize unrelated operations.

## 8. Working method

1. Read current status and verify the actual HEAD; do not rely on stale baseline SHAs.
2. Perform read-only preflight before proposing changes.
3. Identify the smallest safe scope and changed-file set.
4. Separate architecture decisions from implementation tasks.
5. Require explicit approval before material scope expansion or remote changes.
6. Review the resulting diff and test evidence.
7. Update the implementation status only after evidence is available.
8. Recommend one next step; avoid parallel work that creates conflicting baselines.

## 9. Continuous review cadence

- At phase start: architecture and prerequisite review.
- Before implementation: read-only preflight and scope challenge.
- After implementation: diff, API/DB path, security, test, and CI review.
- At phase closure: evidence-backed closure verdict and roadmap update.
- When new research or product needs emerge: propose an ADR; do not silently rewrite the architecture.
- Classify legacy documentation strictly from inspected evidence as `CURRENT`, `HISTORICAL`, `SUPERSEDED`, or `Pending Individual Review`—never delete, move, or rename legacy records during routine reviews.

## 10. Primary success measure

The review process succeeds when it helps Zoon reach a real, bounded, useful digital employee sooner **without compromising** tenant isolation, authorization, release integrity, durable execution, or the platform's domain-agnostic architecture.
