# ZOON OS — Execution Roadmap

**Document status:** Active execution baseline  
**Last reviewed:** 2027-01-02  
**Purpose:** Preserve the approved sequence toward the first real digital employee. This roadmap does not authorize remote database changes, production deployment, or main-branch merges.

## 1. Delivery objective

Reach a real, controlled digital employee that can be composed, evaluated, released, installed into an organization, assigned work, execute an authorized task through a real tool, and produce verifiable outcome evidence.

Optimize for speed to operational proof without weakening core trust, tenant isolation, authorization, or durable execution.

## 2. Sequencing principles

- Close the smallest safety and integrity gates that protect the next real capability.
- Do not build broad administration or advanced studios before operational need is proven.
- Each phase has explicit acceptance evidence and a closure decision.
- A successful CI run proves only the checks it actually ran; it does not prove browser behavior, remote deployment, or production readiness unless those were tested.
- Do not reopen closed phases without new, reproducible evidence of a material defect.
- Keep implementation commits scoped and on the current feature branch. Main merge requires separate approval.
- Any remote Supabase schema/data/policy/grant/migration/deploy operation requires explicit approval for that specific operation.

## 3. Phase history and current frontier

### Closed foundational phases

| Phase | Scope | Status |
|---|---|---|
| P1 | Registry contracts, identity, lifecycle foundations | Closed |
| P2 | Canonicalization, digest, signing, executable provenance | Closed |
| P3-1 | Registry resolution contracts and result states | Closed |
| P3-2 | Registry PostgreSQL schema/ownership fixtures and verification | Closed |
| P3-3 | Server-only trusted repository/factory integration | Closed |
| P3-4 | Pinned transitive dependency closure | Closed |

These closures are based on their recorded commits and CI evidence. They are not permission to bypass future integration or production trust gates.

### P5 — Employee Release Package

Employee Release Package remains a separate Developer Domain object, not a Registry type.

- **R1 — Verify/draft concurrency safety:** closed at `daf0d4b` and follow-up test-harness correction `cd8ef98`; GitHub Actions run `53223563635` succeeded. Bidirectional draft-edit/verify race tests passed.
- **R2 — Issue safety:** closed at `26ff6f0`; GitHub Actions run `53280811713` succeeded. PostgreSQL 17 suite passed, including four concurrency cases for component revocation and trust-anchor revocation in both lock orders.
- **P5 overall:** **OPEN.** `Installation V1` is **NOT authorized** until the `P5-R3` corrective gates (including `F5` employee definition completeness and capability-ceiling compatibility), `End-to-End` proof (`F2`), and independent closure review are completed.

### P5-R3 corrective gates (next implementation sequence)

Each gate must pass its stated PostgreSQL 17 / API evidence before advancing to the next gate:

| Gate | Scope | Findings |
|---|---|---|
| **P5-R3-A** | Explicit role/permission matrix, ordered migration & backfill for existing organizations, new-organization permission initialization, alignment across server auth, resolver context, DB grants, and RLS (positive & negative tests). | `F1` |
| **P5-R3-B** | Enforce `previous_package_id` lineage belongs to the same `employee_key` and organization context, with cross-employee negative tests. | `F9` |
| **P5-R3-C** | Stable, atomic idempotency for `verify` and `issue` retries after a lost response; reject key reuse with changed request content without masking legitimate state conflicts. | `F10` |
| **P5-R3-D** | Package integrity, employee definition completeness, and tenant safety: PostgreSQL-native SHA-256 binding alongside P2 canonicalization, dependency-closure & binding consistency; **multi-slot clarity (`F11`):** the same component used across *different* slots is allowed and preserved (canonical payload = source of truth), while duplicate `slot` keys or invalid binding records are rejected; **employee definition completeness (`F5` — explicit P5 closure requirement):** require at least one pinned `Agent`, validate compatibility of the declared `capability ceiling` against the actual pinned components, and reject unsupported capabilities; reject missing, incompatible, or `PLATFORM_INTERNAL` tenant references; derive trusted actor identity via server/DB path only. | `F5`, `F8`, `F11`, `F12` |
| **P5-R3-E** | Isolated non-production trust profile per [ADR-020](ZOON_ARCHITECTURE_DECISIONS.md#adr-020--non-production-trust-profile): independent of `NODE_ENV` alone, rejects production deployment activation, keeps `TRUSTED_PRODUCTION_PROVIDER_IDS` empty, records trust profile identity in evidence, tested with real local Ed25519 keys. | `F3` |
| **P5 End-to-End Proof** | Real signed component published and then used through the actual API routes to create, verify, and issue an `EmployeeReleasePackage` against PostgreSQL 17 (mocks alone do not suffice). | `F2` |

**Follow-up workstreams tracked separately from P5-R3:**
- **`F4` — Legacy `next build` repair:** tracked independently; do not mix unrelated legacy build fixes into P5-R3 commits.
- **`F13` — CI dependency path coverage:** expand workflow `paths` triggers cleanly in a dedicated CI-hygiene follow-up.

### Next controlled phases after P5 closure

1. **Installation Lifecycle V1 (NOT authorized yet):** only after P5-R3, End-to-End proof (`F2`), and independent P5 closure review. Install only an `ISSUED`, non-revoked package (per `ADR-019`); keep customer configuration strictly separate from the package; enforce mandatory risk-bound evaluation requirements; revalidate immutable revocation records (`F7`) at installation; provide safe uninstall/disable/upgrade semantics.
2. **Runtime V1 (distinct future phase after Installation V1):** durable `WorkflowDefinition → WorkflowRun → WorkflowNode → Task` execution outside model/session lifetime (`F6`), with revocation revalidation on resume and before external effects (`F7`).
3. **First operational employee:** narrow real business task/domain using an installed package and bounded real configuration.
4. **First real external action:** one explicitly authorized, bounded action through Tool Gateway with effect-time authorization, idempotency, human approval where risk requires it, and correlated evidence.
5. **Operational hardening:** structured handoff, bounded retry/time/token/resource budgets, durable human wait/resume, observability/cost attribution, and tenant-local evaluation.
6. **Second-domain portability proof:** demonstrate the same core supports a second domain without hard-coding the first domain into the core.

## 4. Phase gates

Every phase must define:
- objective and out-of-scope items;
- exact contracts and data ownership;
- authorization and tenant boundaries;
- migration/runtime implications;
- positive, negative, and concurrency tests proportionate to risk;
- evidence artifacts and CI run;
- rollback/recovery implications;
- explicit closure criteria.

Do not treat all possible tests as blockers. Block only on failures that expose material integrity, authorization, isolation, data-loss, external-effect, or operability risk. Record lower-risk improvements as deferred.

## 5. Installation readiness checklist

Before authorizing Installation V1, the architecture review must establish:

- An issued package cannot be altered or confused with another employee/version.
- Package payload, digest, component pins, and transitive dependency closure are mutually bound and independently verifiable.
- Every referenced component exists, is permitted for the target organization, and satisfies required trust/revocation policy.
- Issuer identity and package authenticity have a defined trust model (`ADR-015` / `ADR-020`); digest is not treated as a signature, and non-production trust profiles are rejected in production deployments.
- Mandatory evaluation-suite requirements for the declared risk level and release/installation policy are satisfied (`ADR-019`).
- Package revocation uses a separate immutable revocation event/record (`F7`) without mutating the issued package or deleting issuance evidence, and is revalidated at installation, resume, and before external effects.
- `PLATFORM_INTERNAL` components are rejected from tenant employee packages (`F12`).
- Role permissions and runtime database identities are least-privileged and provisioned through a controlled migration/deployment path.
- Tenant isolation is tested through the actual API/repository/database path.
- Issue/install operations have safe idempotency and recovery semantics.
- The installed package is pinned; later registry changes do not silently mutate an existing installation.
- No remote Supabase changes are performed without explicit per-operation approval.

## 6. What is deliberately deferred

- Full usage index and broad revocation notification propagation beyond the minimum safety gates.
- Advanced retention/legal-hold administration unless required by the first deployment.
- Broad planning/reasoning studio UI.
- Agent Substrate R&D.
- Fine-tuning or cross-tenant learning from raw customer data.
- Multi-agent complexity without a measurable task benefit.
- Broad UI redesign before the real lifecycle and user needs are validated.

## 7. Change control

A proposed reordering must state: the new evidence, affected decisions, safety impact, cost of delay, and revised acceptance gates. Do not reorder the roadmap merely because a feature is attractive or easy to build.
