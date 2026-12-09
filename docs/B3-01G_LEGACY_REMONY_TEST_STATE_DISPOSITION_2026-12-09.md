# Zoon Independent-State Baseline — Legacy Remony Data and Test-Identity Disposition

**Date:** 2026-12-09  
**Branch:** security/b3-01-organization-workspace-evolution-2026-12-09  
**Decision status:** ACCEPTED PRODUCT/ARCHITECTURE BASELINE; migration and implementation evidence remain open.

## 1. Controlling truth

The authoritative product and operational baseline for Zoon is the **independent Zoon platform and its approved target architecture after separation from Remony**. Remony's pre-separation state is historical source material only. It is not the authority for Zoon's current users, customers, organizations, tenants, ownership, permissions, integrations, billing, or runtime configuration.

The user confirmed that all users present in the former shared/Remony environment were experimental/test users, not real customers. Therefore, no such account or its associated records may be represented as a real Zoon customer or production organization merely because it existed in the old database.

## 2. Non-negotiable data disposition

1. **No automatic migration of legacy users as customers.** Existing Remony-era test users are not imported as real customer identities, organization owners, members, tenant users, publishers, or platform operators.
2. **No authority carry-over.** Legacy admin rows, roles, project IDs, developer IDs, tenant IDs, ownership links, connector approvals, API keys, sessions, or integration states do not grant authority in independent Zoon.
3. **No production-history fabrication.** Test projects, agents, workflows, memories, usage, approvals, billing, audit events, and connection records must not be relabeled as real customer activity.
4. **Fresh bootstrap.** The independent Zoon platform starts from its own approved bootstrap and onboarding flows. The first platform operator and any future organization owner/member must be established through the independent identity and authorization model.
5. **Preserve evidence without granting access.** Legacy data may be retained in an isolated archive or used as clearly labeled synthetic fixtures only where lawful and useful. Retention, deletion, and any selective import require an explicit classification and owner decision.
6. **No Remony mutation.** This decision authorizes no writes, cleanup, deletion, migration, credential change, or configuration change in Remony.
7. **No broad code deletion.** Legacy code is reviewed by dependency and function: retain reusable domain logic, adapt it to Zoon-owned repositories and trusted context, quarantine compatibility adapters, and remove only after callers, tests, and rollback needs are understood.

## 3. Classification required for every legacy dependency

| Class | Meaning | Required treatment |
|---|---|---|
| Reusable domain capability | Business logic that is independent of Remony identity/storage | Retain and adapt behind Zoon-owned interfaces |
| Zoon-compatible implementation | Code already using independent Zoon configuration and authority | Keep, verify and test |
| Legacy compatibility adapter | Code that still references generic/Remony Supabase clients, old tables or caller-provided IDs | Quarantine; migrate callers before retirement |
| Experimental/test data | Accounts and records from the pre-separation trial environment | Never treat as real customers; archive or replace with labeled fixtures |
| Legacy-only authority | Old admins, roles, grants, tokens, sessions or approval flags | Do not carry forward; establish fresh Zoon authority |
| Unknown provenance | Records whose origin or ownership cannot be proven | Exclude from customer-facing/runtime migration until classified |

## 4. Consequences for current B3 work

- The independent project's auth.users row and identity records must be evaluated as independent-Zoon bootstrap state, not assumed to be a migrated Remony customer.
- The independent identity schema and migration ledger remain subject to the B3-01A runtime-principal, grant, RLS and source/ledger reconciliation gates.
- Organization and project creation must use fresh independent-Zoon identities and atomic owner assignment. No legacy developerId, projectId, admins row, or local demo seed may establish ownership.
- Developer Workspace evolution must replace demo/local state with Zoon-owned organization/project repositories, but must not import the old demo records as customer organizations.
- Business Domain customer tenants and customer-side runtime installations are created only through explicit customer acceptance and the independent tenant admission flow.
- Memory, tools, connectors, artifacts, workflows, usage and billing must each receive explicit ownership/scope classification before any migration or reactivation.
- A legacy module may be reused only after its storage client, identity source, authorization boundary, and data provenance are reviewed. Reuse of code does not imply reuse of old data or privileges.

## 5. Required migration decision record

Before any data migration is proposed, produce a per-table/per-record-family matrix containing:
- source project/schema/table and whether it belongs to Remony or independent Zoon;
- data provenance and whether it is test, synthetic, bootstrap, or verified customer data;
- target Zoon owner/scope and whether a target table exists;
- whether the data is required at all;
- transform, redaction, deduplication and referential-integrity rules;
- explicit exclusion rules for test users and legacy authority;
- dry-run counts and rejected-row reasons;
- rollback, retention and deletion plan;
- owner approval before any write.

Default disposition is **do not migrate** unless a concrete Zoon requirement and trustworthy provenance justify a narrowly scoped import.

## 6. New tracked task

| ID | Priority | Status | Acceptance criteria |
|---|---|---|---|
| B3-01G — Legacy Remony/Test-State Disposition | P0 | DOCUMENTED / implementation OPEN | Complete a repository-wide legacy dependency census and a source-data classification matrix; prove no Remony runtime/config dependency remains in Zoon execution paths; confirm no test identity/authority is imported; produce dry-run-only migration evidence for any specifically approved data family; obtain separate approval before any data write. |

Dependencies: B0-03, B0-06, B0-08, B3-01A and the independent identity/organization model. B3-01G does not authorize Remony access or mutation, migration execution, or customer data import.

## 7. Explicitly not done

- No Remony data was read, changed, deleted, copied, or migrated as part of this decision.
- No legacy users were imported or promoted.
- No independent-Zoon user, organization, owner, or permission was created or modified.
- No SQL, migration, GRANT, REVOKE, deployment, merge, or credential action was performed.
- No claim is made that the repository-wide Remony dependency census is complete.

## 8. Review rule

All future source reviews must ask two separate questions:

1. **Can this code/capability be reused safely in the independent Zoon architecture?**
2. **Is the old data/identity/authority associated with it valid for Zoon?**

A positive answer to the first question never implies a positive answer to the second.
