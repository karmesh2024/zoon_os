# ZOON — Mother Core Legacy Developer Registration Migration Map V1

**Status:** REVIEWED / MAPPING ONLY  
**Branch:** `feature/b1-developer-organization-foundation-2026-12-10`  
**Authority:** ZOON v2.0 strategy and B1 organization/directory contracts  
**Database policy:** This document authorizes no database, migration, grant, RLS, data, credential, or deployment changes.

## 1. Decision

The new B1 organization flow replaces only the legacy **developer-entity registration boundary**. It does not replace the Mother Core console or erase the developer lifecycle capabilities represented by the legacy UI.

Do not connect the new organization form to `developerService.register`. Do not migrate or import legacy `mc_developer_companies`, `mc_developer_licenses`, or `mc_entitlement_grants` records as real customers or canonical Zoon organizations. Legacy Remony-coupled users/data are not the customer baseline for independent Zoon.

The new system is a modular monolith. The following capabilities remain in Mother Core as separate bounded functions, not microservices.

## 2. Verified legacy registration behavior

Source reviewed:
- `src/domains/mother-core/MotherCoreConsole.tsx`
- `src/services/mother-core/mc-developer-service.ts`

The old modal titled **تسجيل كيان مطور جديد** collects:
- `developerType`: `CERTIFIED_FREELANCER`, `ENTERPRISE_COMPANY`, `STANDARD_COMPANY`, `ACADEMIC`, `INTERNAL_PARTNER`
- `companyName`
- `contactEmail`
- `planType`: `DEVELOPER_ENTERPRISE`, `DEVELOPER_STANDARD`, `COMMUNITY`, `DIRECT_ENTERPRISE`

The form calls `developerService.register`, which separately inserts:
1. `mc_developer_companies`
2. `mc_developer_licenses`
3. `mc_entitlement_grants`
4. then calls `logMCEvent` for the timeline.

Important implementation defects/limitations:
- The implementation uses multiple Supabase requests, not one PostgreSQL transaction. A later failure can leave earlier inserts committed; the comment claiming atomicity is not evidence of atomic behavior.
- `granted_by` is hardcoded to `MOTHER_CORE_ADMIN`, not derived from a verified server-side actor.
- Developer IDs and license IDs are generated in application code using timestamp/random fragments.
- The old form couples identity/registration with license issuance and entitlement grants.
- The legacy type set mixes organization kinds (`ENTERPRISE_COMPANY`, `STANDARD_COMPANY`), an individual developer (`CERTIFIED_FREELANCER`), and non-organization classifications (`ACADEMIC`, `INTERNAL_PARTNER`).

Consequently, the old service is a source of lifecycle concepts only; it is not an implementation template for B1 and must not be called by the new organization route.

## 3. Canonical destination mapping

| Legacy concept / field | New destination | Decision |
|---|---|---|
| `companyName` | `identity.organizations.name` | Retain as organization display name for company/freelancer only. |
| `CERTIFIED_FREELANCER` | `FREELANCER` organization type | Map conceptually; certification is a separate review/credential state, not an organization type. |
| `ENTERPRISE_COMPANY` | `DEVELOPER_COMPANY` | Map conceptually to the single developer-company type. Enterprise scale/tier is not a separate identity type. |
| `STANDARD_COMPANY` | `DEVELOPER_COMPANY` | Map conceptually to the same organization type. Standard/enterprise belongs to commercial entitlement policy. |
| `ACADEMIC` | Future developer profile / verification classification | Do not create a separate organization type in B1. A person may later join or own an eligible organization under separately designed rules. |
| `INTERNAL_PARTNER` | Future partner relationship / connector governance | Do not create an organization type in B1. |
| `contactEmail` | No field in B1 creation request | Do not use email as identity or owner lookup. Canonical owner is `identity.users.id`; directory response deliberately excludes email. |
| Old implicit developer record ID | Canonical `identity.organizations.id` | New organization identity only; never reuse old `dev_*` identifiers. |
| Old implicit owner | Explicit `initialOwnerUserId` | Must resolve to an existing ACTIVE canonical Zoon user inside the writer transaction. |
| `planType` | Future licensing / commercial entitlements domain | Remove from organization creation. Do not issue a license during B1. |
| `mc_entitlement_grants` feature rows | Future entitlement grants/policy model | Preserve the capability concept, redesign ownership/scope/audit before implementation. |
| `granted_by = MOTHER_CORE_ADMIN` | Verified platform actor context | Never accept a caller-provided or hardcoded actor identity. |
| Timeline event | Immutable governance audit + operational event model | B1 requires its audit event in the same transaction; broader timeline is a separate event projection. |

The B1 request currently accepts only `FREELANCER` and `DEVELOPER_COMPANY`. It creates organization, initial membership, primary ownership, organization role templates, owner role assignment, audit event, and idempotency receipt atomically once the separately approved database prerequisites exist.

## 4. Legacy Mother Core capability inventory and future placement

The existing console contains multiple pillars. Retain these as Mother Core navigation/capabilities, but do not assume their current UI or persistence implementation is production-ready.

| Existing console area | Future responsibility | Relationship to B1 |
|---|---|---|
| Identity & Authority / Developers & Companies | Organization directory, lifecycle, ownership and membership administration | B1 foundation; replace legacy developer registration and old developer identity source. |
| Constitutional Roles | Platform roles and organization-scoped role assignments | B1 creates only the defined organization role templates and initial owner assignment. |
| Distribution / Developers | Publisher organization and developer membership views | Depends on B1 organization identity. |
| Licenses | Commercial license lifecycle | Separate follow-on domain; not part of organization creation. |
| Devices | Registered developer/customer devices and trust state | Preserve concept; redesign around canonical organization/member/device ownership. |
| Deployments | Deployment targets, rollout and fleet state | Separate distribution/runtime capability. |
| Entitlements Matrix | Effective feature/usage entitlements | Separate entitlement policy and enforcement capability; do not equate it with organization roles/permissions. |
| Policy Rules | Platform and domain policy administration | Governance/policy capability; preserve distinction between permission and commercial entitlement. |
| Releases | Zoon platform/product release lifecycle | Preserve as product lifecycle, independent of developer organization registration. |
| Signed Artifacts | Signed agent/workflow/connector/capability packages | Preserve as artifact supply-chain capability, with publisher organization linkage redesigned. |
| Marketplace Governance | Publication review and marketplace lifecycle | Preserve as governance workflow; depends on canonical publisher identity later. |
| Model Registry / Providers / Routing / Usage / Zoon Model | Model provider registry, routing policy and metering | Separate intelligence capability; no dependency on B1 organization creation beyond future ownership/billing links. |
| Runtime Authorization / Tickets / Health / Pilot | Execution authorization and runtime operational control | Separate runtime capability; must use trusted actor/tenant context, not legacy demo IDs. |
| Data Sovereignty / Privacy / Training / Policies | Data governance and contribution consent | Preserve policy concepts; redesign consent and evidence under Zoon's independent governance model. |
| Audit & Evidence / Cryptographic Proofs / Timeline | Immutable audit, evidence and event projections | B1's organization creation audit is foundational; broader evidence system is a later slice. |
| Kill Switches / CRL | Emergency suspension and revocation controls | Preserve as security operations; define canonical targets and authority before reconnecting. |
| Billing / Credits / Settlements / Revenue Share | Commercial accounts, invoices, metering and settlement | Separate commercial domain; never create these records as a side effect of organization creation. |

## 5. Required separation of concepts

The new architecture must not conflate:

1. **Identity:** who the person or organization is.
2. **Membership and ownership:** how a canonical user belongs to or owns an organization.
3. **Authorization:** what actions a verified actor may perform in a scope.
4. **Commercial entitlement:** which paid/free product capabilities or limits apply.
5. **Certification and trust:** whether a developer, artifact, device, or publisher has passed a review.
6. **Product and execution lifecycle:** projects, agents, workflows, artifacts, releases, deployments and runtime.

A role assignment must not automatically grant a paid feature. A license must not create an identity or membership. Certification must not silently confer platform authority.

## 6. Migration sequence

1. **B1 — Organization foundation:** finish owner directory prerequisites and atomic organization creation; keep preview explicitly non-persistent until all prerequisites and approvals are met.
2. **B1 UI completion:** replace manual canonical UUID entry with the read-only allowlisted user directory only after its dedicated reader principal/RLS path is approved and tested.
3. **B2 — Mother Core authority boundary:** ensure all Mother Core routes and mutations require verified platform principal and exact permissions; the current legacy console is not a public deployment-ready admin surface.
4. **Developer membership administration:** add members and assign the six approved organization roles through a separate authorized workflow; invitations remain deferred.
5. **Commercial entitlements:** design plans, subscriptions, feature grants, limits and metering separately from identity and RBAC.
6. **Developer workspace:** reconnect projects, agents, workflows, swarms and artifacts to canonical organization/member IDs only after their ownership and authorization model is reviewed.
7. **Distribution and governance:** reconnect releases, signing, approvals, deployments, devices, audit/evidence and emergency controls in prioritized vertical slices.
8. **Commercial operations:** billing, credits, settlements and revenue share after the underlying organization and usage ledgers are reliable.

## 7. Explicitly not authorized

This mapping does not authorize:
- Any remote Supabase schema/data/policy/grant/migration/deployment write.
- Any migration or import of legacy developer records.
- Re-enabling `developerService.register` for new Zoon organizations.
- Treating legacy demo IDs, emails, roles, plans or statuses as canonical Zoon identity.
- Public deployment of the current Mother Core console or organization preview before B2 authorization gates are implemented.
- Replacing the entire Mother Core console with the B1 organization form.

## 8. Completion status

- [x] Reviewed legacy registration modal and handler.
- [x] Reviewed legacy developer registration service and its persistence sequence.
- [x] Mapped old registration fields and types to the new identity/commercial model.
- [x] Classified the existing Mother Core pillars for retention and later redesign.
- [x] Recorded explicit no-write/no-import boundary.
- [ ] Implement directory reader prerequisites and API/UI after separate database approval.
- [ ] Implement organization writer prerequisites and API/UI after disposable-PostgreSQL design validation and separate database approval.
- [ ] Complete B1 with database + API + authorization + UI + focused tests + evidence.
