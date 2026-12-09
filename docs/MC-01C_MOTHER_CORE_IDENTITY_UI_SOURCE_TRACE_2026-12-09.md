# MC-01C — Mother Core Identity UI Source Trace

**Date:** 2026-12-09  
**Branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Status:** DOCUMENTED — source review only; no UI, API, schema, or runtime changes  
**Parent:** `docs/MC-01B_PLATFORM_OPERATOR_AUTHORITY_MODEL_ASSESSMENT_2026-12-09.md`

## 1. Purpose

Trace the current Mother Core Identity & Authority screen against the independent-Zoon authority model. The goal is to preserve useful prior engineering work while identifying which concepts, records, and UI sections belong to a different authority domain.

This is an evidence-based assessment of the checked-in source. It does not claim that demo records are present in the independent database or that the client page is reachable without any external access control.

## 2. Source evidence

### 2.1 Route and rendering boundary

- `src/app/mother-core/page.tsx` is a client page and directly renders `MotherCoreConsole`.
- The inspected page does not itself perform a server-side platform-principal or permission check.
- This observation is limited to the route/page source. It does not rule out an external reverse-proxy, network, or deployment access layer.

### 2.2 Identity screen currently combines distinct authority domains

In `src/domains/mother-core/MotherCoreConsole.tsx`:

- The `01_IDENTITY` navigation has only two tabs: `Developers & Companies` and `Constitutional Roles` (the `SUB_TABS` definition).
- The Developers & Companies panel renders `developers` and related developer licenses, with a registration action.
- The Constitutional Roles panel is a hard-coded array of conceptual roles. It includes `DEVELOPER_COMPANY`, `CERTIFIED_FREELANCER`, `BUSINESS_OWNER`, `CONNECTION_OWNER`, `CUSTOMER_ORG`, and `PLATFORM_ADMIN`.
- These are not a single role namespace. They span developer organization membership, customer business/connector approval, customer organization identity, and platform operator authority.

**Finding:** the current Identity screen is not a canonical Platform Operators interface. The hard-coded `PLATFORM_ADMIN` card also describes broad sovereign control and must not be treated as an authorization source or as equivalent to the independent platform role/permission catalogue.

### 2.3 Demo and fallback data can appear authoritative

The same source defines static records including:

- `DEMO_SIGNED_ARTIFACTS`;
- `DEMO_DEVELOPER_INSTALLATIONS`;
- `DEMO_AUDIT_EVIDENCE_RECORDS`;
- a static model-provider registry.

The device panel maps over `DEMO_DEVELOPER_INSTALLATIONS`. The signed-artifact panel falls back to `DEMO_SIGNED_ARTIFACTS` when the service result is empty. Other static summaries are also embedded in the console.

**Finding:** an empty live response can be visually replaced by fictional historical/demo records. These values may remain useful as fixtures for tests or explicit demo mode, but must never be presented as live operator, publisher, customer, installation, artifact, or audit records.

### 2.4 Broad refresh coupling

The console's `refreshData()` calls multiple legacy services in one `Promise.all`, including developer, release, deployment, settlement, revocation, timeline, approval, connection, and artifact services. A failure in the combined operation enters one catch path and shows a general Mother Core data-unavailable toast.

**Finding:** the first Platform Operators screen should not depend on the success of unrelated publisher, commercial, deployment, approval, or artifact services. It needs a small, independent server-backed read path with its own loading, empty, forbidden, and unavailable states.

## 3. What should be retained

Retain as evaluated assets, not as presumed-correct authority:

1. Mother Core's overall console shell and pillar/navigation information architecture, subject to a later usability review.
2. The useful conceptual separation expressed by the existing constitutional banner: identity, license, role, entitlement, and runtime authority are distinct.
3. Developer/company registry concepts, but move their canonical ownership and UI to the Developer Platform / organization workspace stage.
4. Business-owner and connection-owner approval concepts, but represent them in their correct customer organization and connector governance domains.
5. Existing lifecycle and artifact panels as historical product behavior and UI references, after each panel is traced to its independent-Zoon repository/API and security contract.
6. Demo objects as explicitly named test fixtures only, never as silent runtime fallbacks.

Do not preserve the current mixed role array as a role catalogue. Do not create a second operator table or revive legacy `admins` as the authority source.

## 4. Target Mother Core information architecture

The first control-plane identity area should be divided into:

1. **Platform Operators** — canonical Zoon users with platform role assignments and lifecycle status.
2. **Platform Roles & Permissions** — existing independent-Zoon platform role catalogue, permission matrix, assignment ceiling, and history.
3. **Platform Security & Audit** — operator security events, approvals, sessions, step-up evidence, and emergency controls as their contracts become operational.
4. **Developer Organizations** — moved to the Developer Platform stage; not platform operators.
5. **Customer Organizations & Tenants** — a distinct customer authority domain; not platform operators.

The first UI implementation is read-only. It must not expose invite, suspend, reactivate, grant, revoke, terminate-session, or recovery controls until the corresponding server command, audit/outbox transaction, step-up policy, and negative tests are accepted.

## 5. First vertical slice — implementation contract

This slice remains blocked by MC-01A/A2 runtime database identity and effective privilege/RLS validation.

After that prerequisite closes:

- Reuse the existing independent-Zoon tables: `identity.users`, `identity.user_profiles` (only fields verified in the live schema), `identity.platform_role_assignments`, and `identity.platform_roles`.
- Do not add a parallel `admins`, `mc_operators`, or duplicate platform-role schema.
- Implement a server-only repository with bounded pagination and deterministic ordering.
- Implement `GET /api/platform/operators` behind the exact `platform.users.read` permission.
- Derive the actor only from verified Zoon Auth plus the canonical platform principal. Ignore caller-supplied actor IDs and role claims.
- Return only the minimum approved profile and current assignment fields. Do not expose Auth provider internals, credentials, session tokens, private metadata, or unrestricted audit payloads.
- The UI must render the API's actual result. Empty means no records; unavailable means the API failed; forbidden means the current operator lacks permission. None may silently substitute demo data.
- Keep this read slice separate from organization membership and Developer Platform services.

## 6. Required acceptance tests

At minimum:

- unauthenticated request → 401;
- authenticated user without canonical identity → deny;
- canonical user without `platform.users.read` → 403;
- suspended/deactivated user → deny;
- expired or revoked platform assignment is not shown as active authority;
- forged actor ID, role, or permission fields do not affect the result;
- database unavailable or unexpected runtime role → fail closed;
- pagination bounds and stable ordering are enforced;
- empty result renders a genuine empty state, not demo records;
- API unavailable and forbidden states are distinct in the UI;
- no developer organization or customer tenant is misclassified as a platform operator.

Cross-subject RLS tests must use approved isolated test identities or a test database; do not create a second real Auth user merely to satisfy the test.

## 7. Exit status and explicit non-actions

- Current UI source reviewed: **DOCUMENTED**.
- Canonical operator read API: **NOT IMPLEMENTED**.
- Platform Operators UI: **NOT IMPLEMENTED**.
- Existing demo fallback removal: **NOT IMPLEMENTED**; defer until replacement data path and explicit demo-fixture handling are ready.
- MC-01A/A2 runtime DB principal, grants, RLS, and migration reconciliation: **OPEN/BLOCKING**.
- No database reads/writes were performed in this source review.
- No SQL, DDL, DML, GRANT, REVOKE, Auth mutation, secret inspection, Remony/Neon access, local test/build/typecheck/lint, merge, or deployment occurred.

**Decision:** preserve the Mother Core console as a valuable UI and domain-concept asset, but do not treat its current Identity panel, static role cards, demo fallbacks, or legacy services as the new platform's authority model. Replace the panel incrementally, beginning with a read-only, permission-gated Platform Operators slice after MC-01A/A2 is accepted.
