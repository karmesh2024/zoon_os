# Zoon B1 — Developer Organization Role Permission Matrix v1

**Status:** Proposed least-privilege baseline for B1 review. This document does not seed permissions, create roles, grant authority, or authorize database changes.

## 1. Scope and rules

This matrix applies only to the six B1 organization roles created for a `FREELANCER` or `DEVELOPER_COMPANY` organization:

- `FREELANCER_OWNER`
- `DEVELOPER_OWNER`
- `DEVELOPER_ADMIN`
- `DEVELOPER_ENGINEER`
- `DEVELOPER_PUBLISHER`
- `DEVELOPER_AUDITOR`

Every permission in this matrix is an **ORGANIZATION-scoped** permission. It must be evaluated against the active membership and the same `organization_id`. No role in this matrix grants PLATFORM scope or Mother Core administration.

Role names are labels, not authority. Only the explicit `role_permissions` rows and runtime authorization checks grant access. No wildcard permissions, implicit inheritance, caller-supplied role, or client-side role assertion is allowed.

## 2. Permission catalog required

| Exact permission key | Scope | Meaning | Live catalog observation |
|---|---|---|---|
| `developer.organization.manage` | ORGANIZATION | Change organization profile and organization-level settings that do not alter security principals or role grants | Missing in read-only live query |
| `developer.members.manage` | ORGANIZATION | Invite/activate/suspend/end memberships and manage member assignments within this organization, subject to owner-protection rules | Missing in read-only live query |
| `developer.artifacts.read` | ORGANIZATION | Read organization-owned developer artifacts and their metadata | Missing in read-only live query |
| `developer.releases.read` | ORGANIZATION | Read release records, release history and release evidence | Missing in read-only live query |

These four exact keys were accepted as the initial B1 permission vocabulary in the organization design. The live catalog query did not return them. They must be added only in a separately reviewed database change set after the matrix and corresponding behavior tests are approved.

## 3. Role-to-permission matrix

A check mark means the role may receive that exact permission for its own organization only. A dash means no grant.

| Role | organization.manage | members.manage | artifacts.read | releases.read |
|---|:---:|:---:|:---:|:---:|
| `FREELANCER_OWNER` | ✓ | ✓ | ✓ | ✓ |
| `DEVELOPER_OWNER` | ✓ | ✓ | ✓ | ✓ |
| `DEVELOPER_ADMIN` | ✓ | ✓ | ✓ | ✓ |
| `DEVELOPER_ENGINEER` | — | — | ✓ | — |
| `DEVELOPER_PUBLISHER` | — | — | ✓ | ✓ |
| `DEVELOPER_AUDITOR` | — | — | ✓ | ✓ |

## 4. Allowed and denied behavior by role

### FREELANCER_OWNER
- Allowed: manage the freelancer organization's profile/settings; manage its memberships; read its artifacts and release records.
- Denied: Mother Core/platform administration; access to another organization; publishing, signing, deploying or executing a release unless a future explicit permission and workflow are separately approved.

### DEVELOPER_OWNER
- Allowed: manage the developer company's profile/settings; manage its memberships; read its artifacts and release records.
- Denied: Mother Core/platform administration; access to another organization; direct release publication, signing, deployment or execution under this read/manage-only B1 matrix.

### DEVELOPER_ADMIN
- Allowed: manage organization profile/settings; manage memberships within the organization; read artifacts and release records.
- Denied: Mother Core/platform administration; cross-organization access; release publication, signing, deployment or execution; changing the primary owner through ordinary member-management actions.

### DEVELOPER_ENGINEER
- Allowed: read artifacts belonging to the active organization.
- Denied: organization settings, member management, release records, artifact writes, code execution, secret access, publishing, signing, deployment and access to other organizations. Engineering write/execute capabilities require separate explicit permissions and later workflow design.

### DEVELOPER_PUBLISHER
- Allowed: read organization artifacts and release records in preparation for a future governed publishing workflow.
- Denied: actual publication, signing, deployment, release mutation, organization settings, member management, secrets and cross-organization access. `developer.releases.read` is not publish authority.

### DEVELOPER_AUDITOR
- Allowed: read organization artifacts and release records as evidence.
- Denied: all mutations, organization settings, member management, publishing, signing, deployment, secret access and cross-organization access.

## 5. Critical boundaries

1. No role in this matrix receives a publish, deploy, execute, sign, approve, billing, secrets, data-export or platform-administration permission.
2. `DEVELOPER_PUBLISHER` is deliberately read-only until a future release lifecycle defines separate permissions such as request publication, approve publication, publish, sign and deploy. Those names are examples only, not catalog entries or approved grants.
3. `DEVELOPER_ENGINEER` is deliberately read-only until artifact write and execution workflows have explicit boundaries, review and evidence.
4. `DEVELOPER_ADMIN` cannot transfer ownership, remove/suspend the primary owner, or grant roles above its own authority. Ownership transfer is a separate owner-only, audited workflow.
5. Owner permissions do not include PLATFORM permissions. The platform actor who creates an organization is not thereby a member or owner of that organization.
6. Each query and mutation must enforce the active organization boundary server-side. UI hiding is not authorization.
7. A role assignment must reference a role belonging to the same organization as the membership. Existing composite foreign keys are to be reused.
8. The owner role assignment, active owner membership and active primary ownership must agree at transaction commit.

## 6. B1 acceptance tests required before grants

- Exact matrix test: only the four listed permissions are granted to the three owner/admin roles; only `developer.artifacts.read` to engineer; only artifact/release read to publisher and auditor.
- Scope test: every role permission is ORGANIZATION scope; no PLATFORM permission can be inserted through this path.
- Tenant test: a permission in organization A cannot authorize reads or writes in organization B.
- Membership test: suspended, ended or revoked memberships/assignments grant no authority.
- Privilege escalation test: admin cannot grant owner, transfer ownership or grant a permission absent from its own matrix.
- Publisher test: publisher can read release metadata but cannot publish, sign, deploy or execute.
- Engineer test: engineer can read artifacts but cannot write, execute or access secrets.
- Auditor test: auditor can read evidence but cannot mutate any organization state.
- Transaction test: organization creation seeds the six role templates and only the exact approved permission rows atomically with the owner membership/ownership, audit and idempotency receipt.

## 7. Implementation gate

This matrix is a design artifact only. Before implementing the writer:
1. Review and approve this exact matrix.
2. Add the four missing permission catalog entries in the proposed, disposable-PostgreSQL-tested database change set.
3. Implement role-permission seeding from this matrix with organization-scoped foreign keys.
4. Add automated tests for all positive and negative cases above.
5. Keep organization creation and directory APIs fail-closed until the corresponding live DB prerequisites are explicitly approved and installed.

No Supabase remote schema, data, policy, role, grant or deployment change is authorized by this document.
