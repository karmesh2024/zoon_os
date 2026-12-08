# Branch Reference — B3-01 Organization Workspace Evolution

> **Status:** Active — implementation branch created; no database writes or deployment performed.
> **Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`
> **Base branch:** `security/track-a-zoon-independent-identity-2026-12-04`
> **Base commit:** `f6717eb1407eef23553271ed8ea88b03ec9ef18e`
> **Workstream:** B3-01 — Organization Workspace
> **Last updated:** 2026-12-09

## 1. Purpose

Evolve the existing Zoon Developer Workspace into the approved Organization → Project workspace model. This branch preserves useful current UI, domain services, project-context protections, and persistence capabilities while moving authority and persistence behind verified server-side boundaries.

This branch is isolated from `main`. It is not a production deployment and must not be merged until the vertical slice is implemented, tested, reviewed, and accepted.

## 2. Guardrails

- No merge to `main`, deployment, or production release.
- No direct writes to Supabase in this workstream without separate explicit approval.
- No changes to Remony or its configuration.
- No microservices; retain the Modular Monolith.
- Do not delete existing workspace functionality before replacement parity and regression evidence exist.
- Do not trust caller-supplied user, developer, organization, project, tenant, role, or permission identifiers as authority.
- Do not expose or use `service_role` in browser or desktop clients.
- Preserve local uncommitted user changes; this branch is based on the reviewed remote commit only.
- Do not run automated dependency-remediation workflows that can write, commit, or push.

## 3. Evolution principle

For each task, record:

1. **Current State** — actual files, APIs, services, repositories, tables, and behavior.
2. **Target State** — the approved product and architecture contract.
3. **Evolution Path** — the smallest safe transition that reuses current functionality.
4. **Acceptance Evidence** — tests and runtime evidence required to close the task.
5. **Removal Decision** — what remains temporarily and the evidence required before removal.

## 4. B3-01 vertical slice

| Task | Scope | Exit evidence |
|---|---|---|
| B3-01A | Reconcile identity migration history/source and prove the runtime database principal/configuration | Exact migration-source reconciliation; verified least-privilege runtime identity; no privileged browser access |
| B3-01B | Organization membership, role/permission evaluation, RLS and trusted scope | Positive and negative authorization tests across two organizations |
| B3-01C | Atomic organization creation and primary-owner assignment | Transaction and concurrency tests; no ownerless successful creation |
| B3-01D | Organization APIs deriving identity and scope server-side | Authenticated API tests rejecting forged IDs and cross-organization access |
| B3-01E | Evolve existing Developer Workspace UI to real organization/project data | Loading/empty/error/success states and end-to-end persistence evidence |
| B3-01F | Isolation, regression, documentation and closure | Focused tests, typecheck/build evidence, traceability and task-register closure |

No B3-02 work begins until B3-01 is closed end-to-end.

## 5. Known current-state findings to preserve

- The existing Developer Dashboard and its workspace modules are valuable UI and workflow assets.
- `AsyncProjectContextGuard` is useful stale-response/context protection and should be retained.
- `DeveloperPortalService` currently includes in-memory behavior and is not the durable organization/project authority.
- `DeveloperPlatformService` and `LocalDeveloperRepository` include local/demo persistence paths; they must not be treated as authorization sources.
- `DeveloperPlatformPersistenceService` contains reusable domain persistence operations but currently accepts caller-provided developer/project scope and requires a trusted server-side authorization boundary before reuse.
- The current onboarding skip handler incorrectly marks integration as approved; this is a known UI correctness defect to fix in the appropriate B3-01E change, without conflating skip with governance approval.
- The live Zoon identity schema and migrations exist, but application runtime principal provisioning and organization-scope access have not yet been proven.

## 6. Initial execution status

- Branch created from reviewed remote commit `f6717eb1407eef23553271ed8ea88b03ec9ef18e`.
- First UI behavior correction committed: onboarding skip no longer sets integration approval to true (`src/components/marketplace/DeveloperPortalDashboard.tsx`).
- Local workspace repository correction committed: agent/workflow/skill/swarm writes now reject unknown project IDs instead of silently falling back to the first project; five focused regression cases were added.
- Central A15 Task Register copied into this branch and reconciled with verified live state: independent Zoon project exists, identity foundation is deployed, runtime identity validation remains open.
- The change preserves the existing approval state; navigation into the console does not create or imply customer consent.
- No SQL has been applied and no Supabase data has been changed.
- The repository currently has no dedicated component test for this handler; local Jest/typecheck/build have not been run in this remote-only session. This correction is not considered fully regression-verified until the relevant checks run in the user's local environment.
