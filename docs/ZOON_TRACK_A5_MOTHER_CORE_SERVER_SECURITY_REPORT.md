# ZOON TRACK A5 — MOTHER CORE SERVER-SIDE SECURITY

Date: 2026-12-04  
Branch: `security/track-a-zoon-independent-identity-2026-12-04`  
Status: **Fail-closed browser mutation containment implemented; server-side privileged API migration remains blocked pending authoritative Mother Core operator authorization.**  
Scope: Code-only changes on the Track A branch. No database, environment, secret, production, or deployment changes.

## 1. Executive finding

The Mother Core Console is a client component and calls the Mother Core service layer directly. That service layer uses the browser-safe Zoon Supabase client (anon key) for privileged mutations. The current mutation code also accepts actor identifiers from caller-controlled parameters or uses the literal `MOTHER_CORE_ADMIN` fallback. This does not establish a trusted operator identity or permission.

The most critical examples are:
- Runtime ticket evaluation and issuance.
- Global/developer/capability kill-switch activation and deactivation.
- Developer registration, developer/license status changes, and entitlement changes.
- Artifact publication and governance-state changes.
- Deployment registration and status changes.
- Business-need and connection approval/rejection.
- Release creation/governance and settlement creation/status changes.
- Mother Core audit timeline append operations.

## 2. Changes implemented

Added `src/services/mother-core/mc-mutation-boundary.ts`.

The helper throws `MOTHER_CORE_SERVER_AUTHORITY_REQUIRED` before any Supabase client is obtained. It documents the required future boundary: privileged mutations must run in authenticated server-side handlers that resolve the operator from Zoon Auth and verify an authoritative Mother Core role.

Added the guard to all 19 identified mutating methods across:
- `mc-developer-service.ts`
- `mc-approval-service.ts`
- `mc-artifact-service.ts`
- `mc-deployment-service.ts`
- `mc-runtime-service.ts`
- `mc-revocation-service.ts`
- `mc-release-service.ts`
- `mc-settlement-service.ts`

Also guarded `logMCEvent` in `mc-event-service.ts`, so the browser service cannot append events with a forged/default actor.

### Read-path containment added during follow-up

A second review found that `MotherCoreConsole.refreshData()` concurrently loaded developer/license/entitlement data, releases, deployments, settlements, active revocations, the event timeline, approval inboxes, and signed artifacts directly from the browser. No repository-side Mother Core RLS schema artifact was found to prove those reads are properly scoped. Therefore, the same fail-closed boundary was extended to the 12 read entry points used by the Console and its service layer: developer list/detail, approval pending lists/count, artifact list, deployment list, runtime ticket list, revocation list, release list, settlement list, and event timeline. The Console now displays an explicit Arabic warning toast when the protected refresh fails instead of silently leaving the operator with an apparently empty dashboard.

This intentionally makes the legacy browser-based Mother Core dashboard data unavailable until authenticated server-side read APIs and verified RLS/data-scope controls are implemented. It is a temporary security containment measure, not the target user experience.

Read methods remain unchanged for now. This is containment, not a completed server-side migration.

## 3. Tests added

Added `src/services/mother-core/mc-mutation-boundary.test.ts` covering 32 guarded operations (20 writes/audit append and 12 read entry points). The Supabase client mock throws if reached; each operation is expected to reject with `MOTHER_CORE_SERVER_AUTHORITY_REQUIRED`.

**Execution status:** tests were added but have not been run in a local environment. No CI result has been verified. Do not interpret test presence as a passing test run.

## 4. Why privileged APIs were not enabled yet

The repository has a Zoon Auth verification helper and an active-admin lookup, but the reviewed code only checks an `admins` row with `user_id` and `is_active`. It does not establish a complete, explicit Mother Core permission model for distinct actions such as runtime-ticket issuance, kill-switch control, artifact certification, licensing, and commercial settlement.

The current connected Supabase context is the existing Remony project, and the independent Zoon Supabase project has not yet been provisioned/configured. No assumption is made that a table or role in the existing project is an authoritative Mother Core permission source for the future independent Zoon backend.

Therefore, implementing new privileged APIs that merely check authenticated user or active-admin status would create a false security boundary. No such APIs were enabled in A5.

## 5. Additional read-path review findings

The Console's `refreshData()` invokes browser-side `listAll()` / `listActive()` methods for developers (including nested licenses and entitlements), releases, deployments, settlements, revocations, approvals, and signed artifacts, plus the event timeline. These methods issue broad table queries without an application-level operator check or explicit organization/project scope. Some methods convert database errors into empty arrays, which can make an authorization/configuration failure appear to be an empty dataset.

The repository tree reviewed on this branch contains no dedicated Mother Core schema/migration artifact establishing the `mc_*` tables' RLS policies. The existing Business Domain schema is not evidence of safe Mother Core RLS. Consequently, whether the current anon-key reads are denied or over-broad cannot be proven from repository evidence alone. The read path must be treated as **unverified**, not assumed safe.

## 6. Remaining risks / next gates

1. Mother Core read methods still query through the browser client and need a separate read authorization and data-exposure review. Until the RLS policies are independently verified, do not expose this console to untrusted users.
2. Define authoritative Mother Core operator identities and permission grants in the independent Zoon control plane.
3. Define action-level permissions (at minimum: developer/licensing, artifact governance, approvals, deployment control, runtime ticket issuance, emergency revocation, releases, and settlements).
4. Provision/configure the independent Zoon Supabase project before relying on any database-backed role or admin record.
5. Implement server-only route handlers using verified Zoon Auth identity, server-side permission checks, validated request schemas, audit actor derived only from the verified identity, and fail-closed database errors.
6. Move the Console mutations to those APIs; do not re-enable direct browser writes.
7. Add route-level tests proving unauthenticated, non-admin, wrong-role, wrong-target, and database-error cases are denied.
8. Revisit Mother Core read APIs and ensure sensitive tables are not exposed by broad browser-side queries.

## 7. Explicit non-actions

- No Supabase SQL, schema, RLS, migration, or data changes.
- No project creation or environment-variable changes.
- No secrets or credentials read, requested, or changed.
- No changes to `main`, the prior security branch, production, or deployment.
- No merge or pull request creation.

## 8. Acceptance status

| Area | Status |
|---|---|
| Inventory of critical client mutations | Completed for the Mother Core service files reviewed |
| Browser-side mutation fail-closed boundary | Implemented |
| Browser-side read fail-closed boundary | Implemented |
| Console warning on protected read failure | Implemented |
| Audit timeline browser-write boundary | Implemented |
| Guard tests authored | 20 operation cases |
| Local Jest/build | Not run |
| CI verification | Not confirmed |
| Server-side Mother Core APIs | Pending authoritative role model and independent Zoon backend |
| Mother Core read-path / RLS verification | Not established from repository schema artifacts |
| Mother Core read-path security | Pending separate review |

**Conclusion:** A5 has established a protective boundary that prevents the reviewed Mother Core browser services from performing privileged writes. It has not yet delivered the final server-side API architecture. The next correct dependency is the independent Zoon control-plane identity and Mother Core permission model, not a permissive API shortcut.
