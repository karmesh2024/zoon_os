# ZOON Developer Organization Roles & Permission Matrix v1

**Status:** Proposed authorization contract; not seeded or applied  
**Branch:** security/track-a-zoon-independent-identity-2026-12-04  
**Scope:** Freelancer and Developer Enterprise organization/project permissions  
**Dependencies:** identity.organization_roles, identity.role_permissions, identity.membership_role_assignments, identity.project_memberships, identity.permission_catalog  
**No roles, permissions, memberships or grants are created by this document.**

## 1. Decisions

1. Freelancer and Developer Enterprise use the same canonical human identity and organization membership model. They differ by organization type and onboarding/commercial policy, not by separate Auth pools.
2. Every human Developer actor must have an active organization membership and explicit organization role assignment. Do not grant hidden or implicit authority because a user created the Freelancer organization.
3. Project-scoped access requires both an active organization membership and an active membership in the target project.
4. In v1, project-scoped permissions are defined on organization roles and become effective only inside projects where the member has active project membership. This reuses the existing identity schema without introducing project_role_assignments immediately.
5. If later requirements need different role assignments in different projects for the same member, add project_role_assignments as a deliberate identity extension; do not infer it from project_memberships.
6. Developer permissions never imply Mother Core certification, platform administration, customer tenant membership, Connect grants or customer-data access.
7. Developer Publisher can submit a release to Mother Core; only platform certification authority can certify it.
8. No role can change Artifact ownership or bypass release immutability.

## 2. Exact permission catalog

The current identity.permission_catalog has a unique permission_key column and a scope column. Therefore use distinct permission keys for organization and project operations rather than trying to insert the same key twice with different scopes.

### 2.1 Organization-scoped permissions

| Permission key | Scope | Meaning |
|---|---|---|
| developer.organization.manage | ORGANIZATION | Manage non-ownership organization settings and developer workspace policy |
| developer.members.manage | ORGANIZATION | Invite, suspend and manage Developer organization members and role assignments |
| developer.projects.create | ORGANIZATION | Create projects under the Developer organization |
| developer.projects.manage | ORGANIZATION | Manage organization project metadata and lifecycle |
| developer.artifacts.read | ORGANIZATION | Read organization-visible artifacts and releases |
| developer.artifacts.create | ORGANIZATION | Create organization-visible artifacts |
| developer.artifacts.update | ORGANIZATION | Update permitted artifact metadata/lifecycle |
| developer.artifacts.archive | ORGANIZATION | Archive organization-visible artifacts |
| developer.releases.read | ORGANIZATION | Read organization-visible immutable releases and provenance |
| developer.releases.create | ORGANIZATION | Create signed releases for organization-visible artifacts |
| developer.releases.submit | ORGANIZATION | Submit an exact release to Mother Core certification |

### 2.2 Project-scoped permissions

| Permission key | Scope | Meaning |
|---|---|---|
| developer.project.manage | PROJECT | Manage project-specific Developer workspace settings |
| developer.project.artifacts.read | PROJECT | Read artifacts whose visibility_scope is PROJECT and whose origin is this project |
| developer.project.artifacts.create | PROJECT | Create project-private artifacts |
| developer.project.artifacts.update | PROJECT | Update permitted metadata for project-private artifacts |
| developer.project.artifacts.archive | PROJECT | Archive project-private artifacts |
| developer.project.releases.read | PROJECT | Read releases belonging to project-private artifacts |
| developer.project.releases.create | PROJECT | Create signed releases for project-private artifacts |
| developer.project.releases.submit | PROJECT | Submit an exact project-private release to Mother Core certification |

No permission above grants certification, registry override, platform trust-key management, billing administration or customer runtime access.

## 3. Role templates

Roles are organization-scoped rows in identity.organization_roles. Their permissions are stored in identity.role_permissions. Assignments attach to an active identity.organization_memberships row. Project-scoped permissions are usable only when identity.project_memberships also contains an ACTIVE membership for the selected project.

### 3.1 FREELANCER_OWNER

Assigned to the owner of a Freelancer organization.

- All organization-scoped Developer permissions.
- All project-scoped Developer permissions.
- No platform permissions.
- No customer organization/tenant/Connect permissions.

The Freelancer still follows the same identity, membership and authorization checks as an Enterprise member. There is no hidden bypass.

### 3.2 DEVELOPER_OWNER

Assigned to the verified owner(s) of a Developer Enterprise organization.

- All organization-scoped Developer permissions.
- All project-scoped Developer permissions.
- May manage Developer organization members and projects.
- Does not receive Mother Core certification or platform administration.
- Cannot directly transfer organization ownership through an ordinary role update; ownership transfer is a separate audited workflow.

### 3.3 DEVELOPER_ADMIN

- Organization: organization.manage, members.manage, projects.create, projects.manage, artifacts.read/create/update/archive, releases.read/create/submit.
- Project: project.manage, project artifacts read/create/update/archive, project releases read/create/submit.
- Cannot alter organization ownership or platform trust settings.

This role is operationally broad and should be assigned only by an authorized Developer Owner.

### 3.4 PROJECT_ADMIN

- Organization: artifacts.read and releases.read only.
- Project: project.manage, project artifacts read/create/update/archive, project releases read/create/submit.
- Effective only for projects where the member has ACTIVE project membership.
- Cannot manage organization members or create/delete unrelated projects.

### 3.5 DEVELOPER_ENGINEER

- Organization: artifacts.read and releases.read.
- Project: project artifacts read/create/update, project releases read/create.
- Cannot submit releases to Mother Core unless separately granted the submit permission.
- Cannot manage members, organization settings or project membership.

### 3.6 DEVELOPER_PUBLISHER

- Organization: artifacts.read, releases.read/create/submit.
- Project: project artifacts read, project releases read/create/submit.
- Does not update artifact definitions or manage members.
- Can submit a release but cannot certify it.

A Publisher may be a separate person from the Engineer. Developer Enterprise policy may require this separation for selected artifact classes; this policy is enforced by a later governance workflow, not by pretending that a single role is dual control.

### 3.7 DEVELOPER_AUDITOR

- Organization: artifacts.read and releases.read.
- Project: project artifacts read and project releases read.
- No create/update/archive/submit permissions.
- Can inspect provenance and release evidence only to the extent allowed by data classification and retention policy.

## 4. Role-to-permission matrix

Legend: ✓ granted; — not granted.

| Permission family | Freelancer Owner | Developer Owner | Developer Admin | Project Admin | Engineer | Publisher | Auditor |
|---|---:|---:|---:|---:|---:|---:|---:|
| Organization settings | ✓ | ✓ | ✓ | — | — | — | — |
| Members and roles | ✓ | ✓ | ✓ | — | — | — | — |
| Create/manage projects | ✓ | ✓ | ✓ | — | — | — | — |
| Organization artifacts read | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Organization artifacts create/update/archive | ✓ | ✓ | ✓ | — | — | — | — |
| Organization releases read | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Organization releases create/submit | ✓ | ✓ | ✓ | — | — | ✓ | — |
| Project management | ✓ | ✓ | ✓ | ✓ | — | — | — |
| Project artifacts read | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Project artifacts create/update | ✓ | ✓ | ✓ | ✓ | ✓ | — | — |
| Project artifact archive | ✓ | ✓ | ✓ | ✓ | — | — | — |
| Project releases read | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Project releases create | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| Project releases submit | ✓ | ✓ | ✓ | ✓ | — | ✓ | — |
| Mother Core certification | — | — | — | — | — | — | — |
| Customer data/Connect grants | — | — | — | — | — | — | — |

The table is a default role template, not an immutable policy. Custom organization roles may grant a subset of the catalog subject to platform ceilings and governance policy. Roles must never grant permissions outside the catalog or beyond the actor's delegation.

## 5. Identity schema mapping

The v1 model maps to existing identity tables:

- identity.organizations: organization_type is FREELANCER or DEVELOPER_COMPANY.
- identity.organization_memberships: human membership and ACTIVE status.
- identity.organization_roles: role template per organization; role_key values above.
- identity.permission_catalog: exact permission keys and scope.
- identity.role_permissions: role-to-permission assignments with matching permission_scope.
- identity.membership_role_assignments: role assigned to a specific organization membership.
- identity.projects: organization-owned projects.
- identity.project_memberships: additional gate for project-scoped permissions.

No new project role assignment table is required for v1 because project permission effectiveness is the intersection of:
1. the member's organization role permissions;
2. active project membership in the selected project;
3. artifact visibility_scope and origin project;
4. current organization/project status;
5. exact operation permission.

## 6. RLS evaluation examples

### Organization-visible Artifact

Allow SELECT only when:
- transaction-local actor user ID exists;
- transaction-local active organization equals artifact.owner_organization_id;
- actor has ACTIVE membership in that organization;
- organization is ACTIVE and type is FREELANCER or DEVELOPER_COMPANY;
- actor has developer.artifacts.read with ORGANIZATION scope.

### Project-private Artifact

Allow SELECT only when:
- all organization membership checks above pass;
- artifact.visibility_scope = PROJECT;
- transaction-local active project equals artifact.origin_project_id;
- project belongs to the same organization and is ACTIVE;
- actor has ACTIVE project membership;
- actor has developer.project.artifacts.read with PROJECT scope.

### Release creation

Allow INSERT only when:
- parent Artifact is readable and in an editable lifecycle state;
- actor has the corresponding organization or project release-create permission;
- created_by_user_id equals transaction-local actor;
- release is created only through the trusted publisher transaction after validation, package storage and signing;
- unique artifact/version and artifact/release_sequence constraints pass.

Release UPDATE/DELETE remains denied even for Owner/Admin roles. Corrections create a new release.

## 7. Freelancer and Enterprise onboarding rules

### Freelancer

- Create one FREELANCER organization and a personal Developer workspace.
- Create an explicit ACTIVE organization membership for the human user.
- Assign FREELANCER_OWNER role through the normal membership role assignment table.
- Create project memberships through the same explicit flow.
- Do not bypass membership/permission resolution just because there is one person.

### Developer Enterprise

- Organization type DEVELOPER_COMPANY.
- Organization Owner receives DEVELOPER_OWNER after approved company onboarding.
- Staff join by invitation and receive an organization role.
- Project membership is separately granted for each project.
- Default employee role is DEVELOPER_ENGINEER with limited scope; publishing authority is separate.
- High-risk internal approval/separation-of-duties can be configured by Enterprise policy later.
- Developer company membership never implies membership in a Customer organization.

## 8. Required tests

- Every role template expands to exactly the permission keys in its matrix.
- Permission scope in role_permissions matches permission_catalog.scope.
- No duplicate permission_key is inserted with a different scope.
- A member with DEVELOPER_ENGINEER but no project membership cannot access any project-private artifact.
- A member with project membership but no project read permission is denied.
- A Publisher cannot update artifact definitions or certify a release.
- An Engineer cannot submit a release without submit permission.
- An Auditor cannot create/update/archive/submit.
- Freelancer Owner uses explicit membership and role assignment; no hidden shortcut.
- Customer and Platform org types cannot be assigned Developer role templates.
- Revoked/suspended membership and inactive project deny access immediately.
- Custom roles cannot exceed platform-defined permission ceiling.
- Organization and project scope confusion is rejected.

## 9. Open policy items

- Whether Developer Enterprise should require Publisher != Engineer for all releases or only high-risk artifact kinds. Default recommendation: optional enterprise policy, mandatory for high-risk categories after governance classification is defined.
- Whether project-private artifacts can be shared across projects. Default v1: no implicit sharing; introduce explicit project-artifact binding later.
- Whether an enterprise may define custom role templates. Recommended: yes, but only as subsets of the permission catalog and platform ceilings.

## 10. Status

- Permission keys and scope strategy: **designed**.
- Freelancer/Developer Enterprise role templates: **designed**.
- Existing identity tables are sufficient for v1 role assignment and project gating: **confirmed conceptually**.
- Permission seed migration: **not created/applied**.
- Organization role creation and member onboarding workflow: **not implemented**.
- RLS helper functions and policies: **not implemented**.
- No live database changes.
