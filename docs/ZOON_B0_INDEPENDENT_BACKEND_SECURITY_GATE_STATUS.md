# Zoon B0 — Independent Backend Security Baseline & Gate Status

**Status:** OPEN — design baseline substantially documented; implementation and verification blockers remain.  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Decision:** Do not create or migrate the independent Supabase project until the B0 exit conditions below are met and explicitly approved by the user.

## 1. Gate summary

| Gate | Current evidence | Status |
|---|---|---|
| Independent Zoon Supabase configuration | Zoon-specific URL/anon/service-role configuration and auth isolation added on Track A; not locally tested | Partial |
| Canonical identity and memberships | Logical model documented; authoritative organization/project membership tables and trusted RLS functions not implemented | Blocked |
| Mother Core operator authorization | A6–A9 contracts and screen traceability documented; A10–A14 audits reveal UI/demo/local state and critical trust gaps | Design only |
| Database connections and secrets | Saved connection profiles retained; server-side secret references, local AES-GCM provider, admin gates, TLS verification and read-only transaction source changes added | Partial |
| API authorization and service-role boundary | Route inventory and targeted containment completed; numerous legacy generic clients and unguarded handlers remain | Blocked |
| RLS and tenant isolation | Database connection/catalog broad policies removed from their schema files; Business Domain still relies on user-editable `user_metadata`; Knowledge Vault/Storage policy gaps remain | Blocked |
| Execution authorization | Immutable verified ExecutionContext and mandatory runtime PDP/PEP wiring not implemented; prior A15-I1 audits show bypass paths | Blocked |
| Artifact crypto and trust | Provider-neutral design documented; fake crypto fallbacks, self-asserted trust and legacy key handling still require remediation | Design only |
| Desktop product boundary | Architecture/simulation present; native shell, durable encrypted local storage, OS keychain and installer lifecycle not verified | R&D / Partial |
| Credential incident response | Exposed connection seed and test DSNs removed from current files; Git history still contains prior commits; provider rotation/log review not confirmed | Blocked |

## 2. Canonical identity baseline for the new project

The independent Zoon project should use:

- Supabase Auth `auth.users` as the authentication identity source.
- `zoon_user_profiles` linked to `auth.users.id`.
- `zoon_organizations` and `zoon_organization_memberships`.
- `zoon_projects` and `zoon_project_memberships`.
- Separate tenant roles, permissions, and membership role assignments.
- Separate Mother Core operator assignments, grants, elevation sessions, approvals, and audit events.
- Server-only helper functions deriving the actor from `auth.uid()` and checking active membership.
- No authorization from user-editable `user_metadata`.
- No broad authenticated-user `USING (true)` or `WITH CHECK (true)` policies on tenant-owned data.
- No public self-bootstrap or first-login self-grant of platform operator privileges.
- Service-role credentials restricted to server-only Zoon modules; no browser or generic Remony fallback.
- Customer operational data kept in customer-controlled systems unless a documented need and consent justify a transfer.

These are logical baseline requirements, not implemented database objects.

## 3. B0 exit conditions

B0 can close only after:

1. The canonical identity, organization, project, membership, role, permission, and Mother Core operator model is frozen as the new project's initial schema contract.
2. The API/service/core privileged-client inventory is complete enough to prove that Zoon code does not silently use Remony configuration or an unrestricted generic admin alias.
3. Every privileged route has a verified user, resource scope, named permission, and fail-closed behavior; temporary admin gates are not the final authorization model.
4. RLS policies and helper functions are reviewed against two real tenants and real Supabase JWTs.
5. Business Domain, Knowledge Vault, Storage, database connections, and catalog policies no longer rely on client-declared tenant values or bucket-only authorization.
6. Secret storage has a working local-development provider, key recovery instructions, and a separately reviewed production provider contract; no local key is allowed in production.
7. Database connection administration has network egress/DNS protections, TLS verification, and a least-privilege read-only role plus a reviewed SQL parser/AST policy.
8. Runtime ingress, state/session ownership, pipeline execution, tool/connector invocation, HITL approval, entitlement, revocation, artifact digest binding, and capability checks share one verified immutable execution context.
9. Critical crypto fail-open paths and fake crypto fallbacks are removed or contained before any artifact signing, publishing, entitlement issuance, or runtime trust decision is enabled.
10. Credential rotation and provider audit-log review for all Git-exposed database credentials are confirmed.
11. Focused unit, integration, real-JWT, two-tenant, RLS, and negative authorization tests pass in the new isolated project.
12. No unresolved blocker requires the new project to depend on Remony's auth, database, storage, keys, or service-role credentials.

## 4. Recommended next execution order

1. Finish the remaining privileged API and core service-role boundary remediation, preserving server/client import separation.
2. Finalize canonical membership and RLS helper SQL as a reviewed migration set.
3. Close the database administration SSRF/read-only-role/parser gaps.
4. Implement immutable ExecutionContext and wire it as a mandatory boundary through pipeline, agent, tool, connector, and HITL paths.
5. Remove/contain fake crypto and establish the local development provider under strict production denial.
6. Re-run security tests and prepare the independent Zoon Supabase project specification.
7. Present the B0 closure evidence and request explicit approval for B1 project creation.

## 5. Explicit non-actions

- No new Supabase project has been created.
- No SQL or migration has been executed against Remony or another live database.
- No database table or data has been changed by this gate report.
- No credentials have been tested, rotated, or revoked.
- No local encryption key has been generated or stored.
- No branch has been merged and no deployment has been made.
- The existing Remony project and the previously protected branch remain untouched.
