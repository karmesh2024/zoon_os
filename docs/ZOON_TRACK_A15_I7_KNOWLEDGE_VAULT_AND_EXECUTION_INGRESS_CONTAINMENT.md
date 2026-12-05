# ZOON Track A15-I7 — Knowledge Vault, Upload, and Execution Ingress Containment

Date: 2026-12-05  
Branch: `security/track-a-zoon-independent-identity-2026-12-04`

## Scope

Audited the actual App Router paths from the branch tree, rather than guessed paths:

- `/api/admin/knowledge-vault/[agentKey]`
- `/api/admin/knowledge-vault/[agentKey]/documents`
- `/api/admin/knowledge-vault/[agentKey]/audit`
- `/api/admin/knowledge-vault/[agentKey]/rag`
- `/api/admin/knowledge-vault/[agentKey]/glossary`
- `/api/admin/knowledge-vault/[agentKey]/scan`
- `/api/admin/knowledge-vault/constitution`
- `/api/admin/phase2/knowledge`
- `/api/admin/agent-builder/upload-avatar`
- `/api/admin/agent-config/upload-doc`
- `/api/zoon/analyze`
- `/api/zoon/hitl-approve`
- `/api/zoon/pipelines/run`
- `/api/zoon/[...slug]` (legacy catch-all backend proxy)

## Findings

1. Knowledge Vault endpoints used privileged Supabase service-role access without verified Zoon authentication or canonical agent/project ownership. Several routes allowed document, glossary, RAG, audit, or global-constitution mutations.
2. Knowledge Vault audit events accepted caller-supplied actor labels such as `admin` / `super_admin`; these are not authenticated identities.
3. Phase-2 knowledge intake accepted caller-provided `context.tenant_id`, which is not proof of tenant membership.
4. Avatar and document upload endpoints used privileged Storage/database access without a verified actor and an authorized project/agent storage path. MIME/extension checks alone do not establish ownership or content safety.
5. Analyze and HITL proxy routes forwarded caller body data and a bearer token in JSON to a backend, without locally verifying the Zoon identity or approver authority. The internal secret also defaulted to an empty string.
6. Pipeline run accepted inline caller-supplied steps and defaulted the execution actor to `admin`, without verified identity, tenant, entitlement, or immutable execution context.
7. The catch-all proxy accepted arbitrary caller-selected backend paths and methods, forwarded the request Authorization header, and supplied an internal secret that defaulted to an empty string. It had no local Zoon identity verification, tenant/operation authorization, or fixed backend path allowlist.

## Containment applied

All 14 route files above now fail closed with HTTP 503 and error code `ZOON_CANONICAL_AUTHORITY_REQUIRED`. No request can use these routes to read or mutate privileged data or initiate execution until the required identity, ownership, and ingress boundaries are implemented.

This is intentionally temporary containment, not the final implementation. It may temporarily disable the associated UI capabilities.

## Required follow-up before re-enabling

- Implement canonical organization/project membership and agent ownership.
- Derive actor, tenant, project, and approver scope from verified Zoon server-side identity; never from request body fields.
- Implement server-side permission checks for each operation and immutable ExecutionContext for execution ingress.
- For backend proxying, define a fixed route/method allowlist, validate Zoon JWT locally, enforce operation-specific scope, and require a configured internal secret; never accept an arbitrary path.
- Add Storage path ownership, file content validation, size limits, and private-by-default object access.
- Route HITL approvals through a verified approver authority and explicit authorization policy.
- Add tests for unauthenticated access, cross-tenant/project access, spoofed actor/context fields, and allowed same-tenant operations.
- Restore only the methods whose complete authorization contract and tests pass.

## Verification status

- Source edits committed to the dedicated Track A branch.
- No SQL, Supabase project, production environment, or secrets were changed.
- Tests, typecheck, and build have not been run in this pass.
- The endpoints are contained; this does not close B0.
