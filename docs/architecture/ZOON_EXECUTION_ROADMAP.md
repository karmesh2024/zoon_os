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

- **R1 — Verify/draft concurrency safety:** closed at daf0d4b and follow-up test-harness correction cd8ef98; GitHub Actions run 53223563635 succeeded. Bidirectional draft-edit/verify race tests passed.
- **R2 — Issue safety:** closed at 26ff6f0; GitHub Actions run 53280811713 succeeded. PostgreSQL 17 suite passed, including four concurrency cases for component revocation and trust-anchor revocation in both lock orders.
- **P5 overall:** not declared closed by this document. The remaining integrity, authorization/role, migration/runtime binding, package-signature, and release-composition requirements must be assessed against the minimum safe installation scope and recorded before Installation is authorized.

### Next controlled gates

1. **P5 closure assessment:** review remaining known findings and classify each as (a) blocker for any installation, (b) blocker only for production/external distribution, or (c) deferred improvement. At minimum, verify legal payload/digest binding, dependency-closure binding, component reference integrity, tenant/role authorization, migration and runtime database-role provisioning, idempotent lifecycle behavior, and package-level issuer trust.
2. **Installation Lifecycle V1:** only after P5 installation blockers are closed. Install only an ISSUED package; pin exact package and component identities; enforce tenant ownership/authorization; record installation lifecycle and evidence; provide safe uninstall/disable/upgrade semantics as required by the first controlled use case.
3. **First operational employee:** select a narrow real business task and domain; configure role, knowledge scope, capabilities, tools, workflow, policy, and evaluation; install and assign the employee; run a real task.
4. **First real external action:** execute one explicitly authorized, bounded action through Tool Gateway, with idempotency, human approval where risk requires it, and correlated evidence.
5. **Operational hardening:** structured handoff, bounded retry/time/token/resource budgets, durable human wait/resume, observability/cost attribution, and tenant-local evaluation.
6. **Second-domain portability proof:** demonstrate the same core can support a second domain (for example ERP/finance, marketing/sales, operations, HR, or healthcare administration) without hard-coding the first domain into the core.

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
- Issuer identity and package authenticity have a defined trust model; digest is not treated as a signature.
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
