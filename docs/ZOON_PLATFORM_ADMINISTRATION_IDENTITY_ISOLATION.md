# ZOON Platform Administration Identity Isolation

**Status:** Architecture decision baseline — implementation not started  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline commit reviewed:** `7089cd7bdf33903db50bcdfb5f00a594a575fee1`  
**Date:** 2026-12-07  
**Scope:** Human identity, platform staff lifecycle, platform administration entry, privileged access separation  
**Non-action:** This document does not authorize a database migration, Auth configuration change, secret change, deployment, or production operation.

## 1. Executive decision

ZOON Platform Administration must have an independent identity-governance and onboarding path from Developer Platform organizations and Business Domain customer organizations.

The separation is **authority and lifecycle separation**, not a requirement for a second human identity provider today:

- One canonical human identity and one ZOON Auth account may be used across ZOON products.
- Platform staff status and platform role assignments are separate from organization, project, and tenant membership.
- Platform access is granted only through explicit platform staff admission and platform-role assignment.
- No Freelancer, Developer Enterprise, customer owner, customer employee, organization owner, or organization administrator receives platform authority by virtue of their other role.
- Platform staff do not receive customer-data access merely because they administer ZOON.
- Digital Employees, agents, workers, connectors, and desktop devices remain workload/device identities, not platform human staff.

This is the selected target architecture for implementation planning. It does not assert that the runtime is already enforcing it.

## 2. Existing foundation and evidence

The reviewed branch contains:

- `identity.users` and `identity.auth_identities` for canonical human identity and external Auth identity mapping.
- Organization memberships and organization role assignments for organization-scoped authority.
- `identity.platform_roles`, `identity.platform_role_permissions`, and `identity.platform_role_assignments` for a distinct platform permission namespace.
- Five seeded platform roles: `PLATFORM_OWNER`, `PLATFORM_ADMIN`, `PLATFORM_SECURITY_ADMIN`, `PLATFORM_AUDITOR`, and `PLATFORM_SUPPORT_READONLY`.
- `identity.organization_invitations`, whose role FK is constrained to an organization role in the same organization.
- A one-time first Platform Owner bootstrap, already executed for the independent ZOON project. It must never be repeated.

The existing platform role assignment table is a useful authority primitive, but it is not a complete staff lifecycle system. The organization invitation table is not suitable for platform staff invitations because it is explicitly organization-bound.

## 3. Identity and authority model

### 3.1 One human identity, distinct authority domains

`identity.users` remains the canonical human identity. `identity.auth_identities` remains the mapping to ZOON Auth.

A person may have multiple independent assignments, for example:
- Developer Enterprise organization administrator.
- Customer tenant employee.
- ZOON Platform staff member.

Each assignment is evaluated independently. No role, membership, claim, or UI-selected context may be promoted from one authority domain into another.

### 3.2 Add a platform staff lifecycle record

Design a new internal table, tentatively named `identity.platform_staff_records`, with one current lifecycle record per canonical human user.

Minimum fields to design:
- `user_id` primary key / FK to `identity.users`.
- `status`: `ACTIVE`, `SUSPENDED`, `ENDED`. Pending admission belongs only in the separate invitation record; create the staff record after invitation acceptance and canonical identity binding.
- `staff_category`: controlled values such as employee or contractor; workload/service identities are represented separately in `identity.service_principals`, never as human staff categories.
- `admitted_by`, `admitted_at`, `suspended_by`, `suspended_at`, `ended_by`, `ended_at`.
- `reason` and timestamps.
- Constraints and audit references to prevent contradictory lifecycle timestamps.

The record represents the person's relationship with the ZOON platform. It is created only after a verified human Auth identity has been bound; pending invitations do not create placeholder staff rows. It does **not** grant permissions by itself. Platform authority continues to come from `identity.platform_role_assignments` joined to the platform role/permission catalog.

Do not create a fake organization membership merely to represent platform staff. Do not rely on `organization_type = 'PLATFORM'` as the staff authorization boundary.

### 3.3 Dedicated platform invitations

Design a separate `identity.platform_invitations` table and workflow. Do not reuse `identity.organization_invitations`.

It should follow the existing secure invitation principles:
- Store only a keyed HMAC digest of a high-entropy raw token, plus key version.
- Bind invitation to a normalized email, intended platform staff category, inviter, expiry, and status.
- Never store or log the raw token.
- Require a verified ZOON Auth identity whose email matches the invitation.
- Make acceptance single-use, transactional, idempotent, and audited.
- Revoke/expire invitations explicitly.
- Do not assign a privileged role merely because an invitation was accepted.

Invitation admission and role assignment are two separate decisions. The invitation can create/activate the staff record; a separate authorized grant action assigns the platform role.

### 3.4 Platform role grants

Keep `identity.platform_role_assignments` as the authoritative source of platform permissions.

Required controls:
- Grant only exact allowlisted platform roles.
- Require a distinct permission to manage staff lifecycle versus manage platform roles.
- No self-grant, self-escalation, or client-selected role IDs.
- Every grant has an actor, reason, creation time, optional expiry, and revocation evidence.
- High-privilege grants (especially `PLATFORM_OWNER` and `PLATFORM_SECURITY_ADMIN`) require two-person approval or a separately documented break-glass ceremony.
- Prevent the last active accountable owner from being removed without a completed owner succession procedure.
- Expired, revoked, suspended, or ended staff must have no effective platform permission, even if a role assignment row remains unrevoked.

The permission resolver must eventually require an ACTIVE platform staff record in addition to a verified canonical identity and active platform role assignment. The existing resolver does not yet check this proposed staff lifecycle record.

## 4. Sign-in, registration, and portal experience

### Platform Administration
- Separate entry route and interface, proposed `/platform/sign-in`, leading to the Mother Core / Platform Administration console.
- No public platform sign-up route.
- Staff are admitted only by trusted invitation/provisioning.
- Sign-in uses the existing ZOON Auth provider and canonical identity; it does not create a second human account pool.
- After authentication, the server verifies active platform staff status, active platform role, exact permission, and required session assurance before rendering privileged content.
- A non-platform user receives a generic access-denied response and is never silently provisioned as staff.

### Developer Platform
- Freelancer self-registration and Developer Enterprise organization onboarding follow their own policies.
- Company employee access remains invitation/membership-based.
- Developer permissions remain organization/project-scoped.

### Business Domain
- Customer organization onboarding follows an approved commercial/integration provisioning process.
- Customer employees join through customer-admin-controlled invitations.
- Tenant context and customer permissions remain customer-scoped.

### Shared identity UX
Password recovery, email verification, and Auth session lifecycle can remain shared where appropriate. The portal entry, invitation eligibility, onboarding, context resolution, and authorization are distinct. A shared login screen must never imply shared authority.

## 5. Mandatory privileged-session controls

All platform staff accounts must use MFA. Before implementation, choose and verify the supported Supabase Auth assurance mechanism and enforce the required assurance level server-side, not only in UI.

Sensitive operations require step-up authentication and may require dual approval. Examples:
- Grant/revoke privileged roles.
- Change authentication/security settings.
- Rotate signing or invitation keys.
- Access customer support context.
- Change platform-wide policies or billing controls.

A valid Auth session alone is insufficient. The platform authorization chain is:

`Verified ZOON Auth subject -> canonical identity -> ACTIVE platform staff record -> active platform role assignment -> exact PLATFORM permission -> required MFA assurance -> resource/action policy`

Any missing or unavailable link fails closed.

## 6. Customer data and support boundary

Platform staff administration is not a universal customer-data access grant.

- Support read access must be case/ticket-bound, purpose-bound, minimum-scope, time-limited, and audited.
- Customer impersonation is disabled by default.
- Any exceptional customer-context access requires explicit customer/authorized approval where applicable, separate JIT grant, expiry, and a visible audit trail.
- Platform auditors may inspect platform governance evidence, not unrestricted customer business content.
- Platform staff must not use service-role credentials as a substitute for customer authorization.

## 7. Lifecycle scenarios

| Scenario | Expected behavior |
|---|---|
| Freelancer registers | Canonical human identity may be created; no platform staff record or platform role is created |
| Developer company owner registers | Organization ownership/membership only; no platform authority |
| Customer employee accepts invitation | Customer membership only; no platform authority |
| Platform staff receives invitation | Dedicated platform invitation; no organization invitation |
| Platform invitation accepted | Verify Auth subject/email, activate staff lifecycle record; role grant remains a separate controlled action |
| Staff suspended | Deny all platform permissions immediately; revoke sessions/credentials as appropriate; preserve audit history |
| Staff employment ends | Mark staff record ENDED, revoke all active platform role assignments and workload grants, revoke sessions, preserve evidence |
| Staff also belongs to a Developer company | Both memberships may coexist; neither can elevate the other |
| Platform admin requests customer support access | Denied unless a separate approved, scoped, expiring support grant exists |
| Auth/identity/permission provider unavailable | Privileged access fails closed |

## 8. Existing role catalog — retain, with delegation guardrails

Keep the five seeded roles initially; do not add broad overlapping roles until real job functions require them.

- `PLATFORM_OWNER`: accountable owner and controlled break-glass role.
- `PLATFORM_ADMIN`: day-to-day platform operations, not security ownership.
- `PLATFORM_SECURITY_ADMIN`: security governance, role administration, and security controls.
- `PLATFORM_AUDITOR`: read-only platform governance/audit.
- `PLATFORM_SUPPORT_READONLY`: limited support context; never implicit impersonation.

The current seed grants `platform.users.manage` to PLATFORM_ADMIN but not `platform.roles.manage`. Preserve this distinction: staff lifecycle operations must not silently include the ability to grant arbitrary platform roles. Define the exact invitation/admission versus role-assignment permissions before writing endpoints.

## 9. Route and API boundaries

Proposed UI boundaries:
- `/platform/sign-in`: platform staff entry, no self-registration.
- `/platform/invite/accept`: platform invitation acceptance.
- `/mother-core`: protected Platform Administration console.
- Existing `/auth/sign-in`, verification, and recovery routes may provide shared Auth mechanics without opening platform enrollment.

The server-rendered route boundary is a usability and exposure control, not the only security boundary. Every API/service action must enforce the exact platform permission and staff lifecycle status. Proxy/cookie presence is not authorization.

## 10. Implementation tasks and priorities

| ID | Priority | Task | Status |
|---|---|---|---|
| PADMIN-01 | P0 | Add platform staff lifecycle schema and backfill the already-provisioned Platform Owner without rerunning bootstrap | Design required |
| PADMIN-02 | P0 | Add dedicated secure platform invitation schema and transactional acceptance workflow | Not started |
| PADMIN-03 | P0 | Extend canonical platform principal resolver to require ACTIVE staff lifecycle status | Not started |
| PADMIN-04 | P0 | Define and enforce platform MFA assurance and step-up checks server-side | Not started |
| PADMIN-05 | P0 | Define two-person approval/break-glass process for owner and security-admin grants | Not started |
| PADMIN-06 | P0 | Implement separate platform staff invitation/admission and role-grant APIs | Not started |
| PADMIN-07 | P0 | Add platform sign-in entry and protected Mother Core server boundary | Not started |
| PADMIN-08 | P0 | Add staff suspension/termination revocation and session invalidation lifecycle | Not started |
| PADMIN-09 | P1 | Add platform-only audit event family with tamper-resistant retention | Design required |
| PADMIN-10 | P1 | Add ticket-bound, JIT support access to customer context | Not started |
| PADMIN-11 | P1 | Add adversarial cross-domain tests for platform/org/tenant privilege confusion | Not started |

## 11. Classification of existing components

| Component | Decision | Reason |
|---|---|---|
| `identity.users` / `auth_identities` | PRESERVE | One canonical human identity |
| `organization_memberships` and org roles | PRESERVE | Correct for Developer and customer organization authority |
| `platform_roles` / permissions / assignments | PRESERVE + ADAPT | Separate authority namespace already exists; resolver and lifecycle controls need extension |
| `organization_invitations` | PRESERVE | Organization-only invitations; do not overload for platform staff |
| First Platform Owner bootstrap | PRESERVE / NEVER RE-RUN | Already completed and verified |
| Generic platform staff signup | RETIRE / PROHIBIT | No public self-enrollment into sovereign administration |
| Platform staff lifecycle | REBUILD | No dedicated staff lifecycle table/workflow exists yet |
| Platform invitation workflow | REBUILD | Organization invitation schema cannot safely represent platform admission |
| Mother Core UI access | ADAPT | Must be protected by server-side platform staff + exact permission + MFA |
| Customer support impersonation | PROHIBIT BY DEFAULT | Requires separate JIT approval and audit |

## 12. Non-goals and safety constraints

- No second Supabase project or database for platform staff.
- No separate human Auth pool at this stage.
- No automatic import of Remony identities, sessions, cookies, or roles.
- No platform authority inferred from email domain, organization type, UI route, headers, or client-selected role.
- No customer-data access merely because someone is Platform Owner/Admin/Support.
- No migration 007 or other DDL is authorized by this document.
- Do not rerun the first-owner bootstrap.
- Do not change Remony, `main`, production, Auth settings, or secrets as part of this design.

## 13. Acceptance criteria before implementation is considered complete

1. Freelancer, Developer Enterprise, customer employee, and platform staff onboarding tests prove no cross-domain privilege inheritance.
2. Platform invitation cannot be accepted by a different email/account or more than once.
3. Invitation acceptance does not grant a privileged role implicitly.
4. Inactive/suspended/ended staff cannot use an old session to call platform APIs.
5. Platform roles cannot be self-assigned or escalated by a Platform Admin lacking role-governance authority.
6. MFA assurance is enforced server-side for every platform route and API.
7. Platform staff support access to customer data is denied without a scoped, expiring, audited grant.
8. Owner succession and break-glass procedures are tested.
9. The existing Platform Owner is preserved and represented in the new lifecycle model without rerunning bootstrap.
10. All platform lifecycle actions are auditable and idempotent.
