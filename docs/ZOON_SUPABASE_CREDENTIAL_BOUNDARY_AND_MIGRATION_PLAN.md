# ZOON / Remony Supabase Credential Boundary

**Status:** Approved implementation direction; migration not started  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`  
**Baseline commit:** `1113e5e3f9caced60f814815e9b6779a04e1c68d`  
**Date:** 2026-12-08  
**Scope:** Environment-variable ownership, server-client pairing, legacy Remony containment, and safe transition sequencing.

> This document authorizes code isolation work only. It does not authorize changing local or hosted environment variables, rotating credentials, changing Supabase projects, applying database migrations, or modifying Remony.

## 1. Decision

ZOON and Remony are separate applications/data boundaries. A URL and credential must be owned by one named project and must never be selected through ambiguous fallback chains.

The target configuration is:

| Purpose | URL variable | Server credential variable | Status |
|---|---|---|---|
| New independent ZOON project | `ZOON_SUPABASE_URL` | `ZOON_SUPABASE_SERVICE_ROLE_KEY` | Target naming; current URL variable is misassigned and must not be changed yet |
| Legacy Remony project during transition | `REMONY_SUPABASE_URL` | `REMONY_SUPABASE_SERVICE_ROLE_KEY` | Target compatibility boundary; not yet established |
| ZOON browser/Auth public configuration | `NEXT_PUBLIC_ZOON_SUPABASE_URL` | `NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY` | Existing dedicated public configuration |
| Legacy generic Remony consumers | Existing generic variables, only where explicitly classified | Existing generic server credential, only where explicitly classified | Transitional; do not silently repoint |

The current environment has a known naming mismatch: `ZOON_SUPABASE_URL` currently resolves to Remony, while `NEXT_PUBLIC_ZOON_SUPABASE_URL` resolves to the independent ZOON project. The current `ZOON_SUPABASE_SERVICE_ROLE_KEY` is shared by legacy modules and the new ZOON admin client. Its project ownership has not been established. Treat the pairing as ambiguous and do not use it as evidence of correct project isolation.

## 2. Existing protections to preserve

- `src/lib/supabase/zoon-config.ts` reads only the dedicated ZOON public URL and public key. It does not fall back to generic Supabase variables.
- `src/lib/supabase/zoon-admin.ts` uses the dedicated ZOON public URL and the ZOON-named server credential; it does not fall back to `SUPABASE_SERVICE_ROLE_KEY`.
- `src/lib/auth/get-current-user.ts` verifies the token against the dedicated ZOON Auth project and accepts only that project's cookie namespace.
- Tests in `zoon-config.test.ts` and `zoon-admin.test.ts` cover generic-variable fallback rejection and the intended URL/key pairing.

These protections must remain in place. A service-role client is a privileged data-access mechanism, not a substitute for user, tenant, project, or platform authorization.

## 3. Known legacy consumer groups

The current source census identified direct consumers of the ambiguous `ZOON_SUPABASE_URL` / `ZOON_SUPABASE_SERVICE_ROLE_KEY` pair in these modules:

- `src/core/context/prompt-manager.ts`
- `src/core/episodic/patternDetector.ts`
- `src/core/episodic/proactiveService.ts`
- `src/core/evals/eval-runner.ts`
- `src/core/execution/state-manager.ts`
- `src/core/functions/handlers/file-handlers.ts`
- `src/core/memory/auto-save.ts`
- `src/core/memory/conflict-detector.ts`
- `src/core/memory/context-injector.ts`
- `src/core/memory/entity-extractor.ts`
- `src/core/memory/graph-service.ts`
- `src/core/memory/kg-entity-resolver.ts`
- `src/core/memory/palace-search.ts`
- `src/core/memory/reflect-engine.ts`
- `src/core/memory/service-client-guard.ts`
- `src/core/memory/wake-up-service.ts`
- `src/core/safety/feedback-loop.ts`
- `src/core/skills/skills-actions.ts`
- `src/core/tools/tool-registry.ts`
- `src/core/webhooks/webhook-processor.ts`

These are **legacy/ambiguous until individually traced**. Do not bulk-relabel them as ZOON or Remony based only on their directory names. For each module, record: imported client factory, tables touched, owning domain, tenant/project scoping, runtime caller, and tests.

The generic Supabase helpers also have consumers and must not be repointed globally. In particular, `src/lib/supabase/client.ts`, `server.ts`, `base.ts`, `admin.ts`, and `supabaseAdmin.ts` require explicit ownership classification before any environment-variable change.

## 4. Required implementation sequence

### CRED-01 — Consumer ownership inventory

For every direct URL/key consumer, classify it as:
- `ZOON_CORE`: belongs to the new independent ZOON platform database.
- `REMONY_LEGACY`: belongs to Remony and must remain on Remony credentials during transition.
- `EXTERNAL_CONNECTOR`: customer/external system access; must use Connect and saved connection references, not a platform Supabase service credential.
- `UNRESOLVED`: blocked from credential reassignment until table ownership and runtime callers are proven.

Evidence required: source file, imported factory, table list, runtime entry point, tenant/project boundary, and focused test.

### CRED-02 — Separate server-side client factories

Create explicit, server-only factories for the two projects. Each factory must:
- Require its own URL and credential pair.
- Reject missing, malformed, or cross-project configuration.
- Never use fallback chains across ZOON, Remony, or generic variables.
- Avoid exporting raw credentials or DSNs.
- Expose only the narrow operations required by its callers where feasible.
- Have tests proving that a Remony credential cannot be paired with the ZOON URL and vice versa.

Do not make a generic `getAdminClient()` that silently chooses a project.

### CRED-03 — Migrate callers in bounded batches

Move only callers classified by CRED-01. Each batch must include:
- Explicit owner and target project.
- Table/schema compatibility check.
- Authorization and tenant-scope review.
- Tests for correct project selection and denial of cross-project access.
- A rollback path that does not require changing the other project's credentials.

Do not migrate legacy data or create cross-database foreign keys as part of client isolation.

### CRED-04 — Environment transition

Only after all active consumers are classified and migrated:
1. Introduce the explicit Remony variables for remaining legacy consumers.
2. Change `ZOON_SUPABASE_URL` to mean the independent ZOON project.
3. Set each server credential only from the matching project's secret source.
4. Remove obsolete generic fallbacks after their consumers are migrated.
5. Verify deployed and local environments independently without printing secret values.

This phase requires explicit operator approval and must be coordinated with the user's local `.env.local`. No values are to be changed by this document.

## 5. Prohibited shortcuts

- Do not replace the shared key before consumer separation.
- Do not change `NEXT_PUBLIC_SUPABASE_URL` globally to the ZOON project.
- Do not route legacy Remony modules through the ZOON service-role client.
- Do not use a ZOON service-role key to query Remony, or the reverse.
- Do not expose service-role keys to browser bundles, logs, tests, or client-visible errors.
- Do not treat RLS as protection against a service-role key; service-role bypasses RLS.
- Do not connect customer Oracle/Odoo/SAP/Neon systems through these Supabase variables. Those are external Connect integrations.

## 6. Acceptance criteria

1. Every runtime consumer of Supabase URLs and server credentials has a documented owner classification.
2. No production or development runtime selects a project through an ambiguous fallback.
3. ZOON client tests prove that only the independent ZOON URL/key pair can initialize a ZOON server client.
4. Remony client tests prove that only the Remony URL/key pair can initialize a Remony server client.
5. Cross-pair tests fail closed.
6. Browser bundles contain no server credentials.
7. Every migrated caller has table ownership and tenant/project authorization evidence.
8. Existing Remony behavior remains unchanged until its callers are explicitly migrated.
9. No database migration or data transfer is implied by a client-factory change.
10. Environment changes are made only after a reviewed consumer inventory and explicit operator approval.

## 7. Current task status

| ID | Priority | Task | Status |
|---|---|---|---|
| CRED-01 | P0 | Complete branch-specific URL/key consumer ownership inventory | Partially inventoried; per-module table/runtime trace remains |
| CRED-02 | P0 | Implement separate explicit server-only ZOON and Remony client factories | Not started |
| CRED-03 | P0 | Migrate callers in bounded, tested batches | Blocked on CRED-01/02 |
| CRED-04 | P0 | Change environment-variable ownership and remove ambiguous fallbacks | Blocked; requires local/deployment coordination and explicit approval |
| CRED-05 | P1 | Add automated cross-project credential-pairing regression tests | Partial: ZOON public/admin boundary tests exist; Remony factory tests do not |

**Next execution unit:** CRED-01A, trace the first bounded caller batch (memory services) to actual client imports and table ownership. Do not edit environment variables or migrate data in that unit.


## 8. CRED-01A — Memory subsystem ownership trace (2026-12-08)

### 8.5 Clarification from project owner — legacy tables are development scaffolding

The project owner clarified on 2026-12-08 that **there are no users registered in the old system**; the old system's divisions and tables were created for setup and development. This changes the data-migration assumption:

- Treat the inspected legacy memory structures as development scaffolding/prototypes unless later evidence demonstrates otherwise.
- Do not describe them as populated customer memory, established user records, or production tenant data.
- Do not plan a user-data migration from the old system on the basis of table existence.
- The default path for ZOON is a clean implementation against its independent database, reusing only reviewed concepts/contracts and any code proven fit for purpose.
- Still inspect DDL, functions, views, indexes, grants, and tests when reusing a design; a prototype schema can contain useful ideas but is not an authority boundary.
- The cache-key defect remains a code-level correctness issue if this retrieval implementation is retained or adapted. It is not evidence that an actual user's data was exposed.
- Keep the current fail-closed write guards in place until trusted identity, tenant scope, repository ownership, and the new schema are implemented.

**Revised disposition:** no legacy memory data migration is currently planned. CRED-01A is a code/schema archaeology task, not a customer-data migration task. Table ownership is to be designed explicitly in the new ZOON architecture rather than inferred from legacy names or environment variables.


**Result:** The currently inspected memory subsystem is legacy-schema-bound and must not be pointed at the new independent ZOON database yet. Its data ownership is unresolved at the individual table level. The current environment's `ZOON_SUPABASE_URL` resolves to Remony, so these direct clients presently target Remony when that environment is used; this does not prove that the underlying records are Remony-owned or that they may be migrated.

### 8.1 Direct client and table evidence

| Module | Direct client/configuration | Tables / RPCs observed | Current disposition |
|---|---|---|---|
| `memory/auto-save.ts` | Direct `createClient(ZOON_SUPABASE_URL, ZOON_SUPABASE_SERVICE_ROLE_KEY)` | `agent_memory`, `memory_dlq`, RPC `upsert_singleton_memory` | Legacy-schema-bound; writes currently blocked at function entry by `ZOON_MEMORY_WRITE_AUTHORITY_REQUIRED` in inspected paths |
| `memory/graph-service.ts` | Same direct pair | `zoon_knowledge_graph` | Legacy-schema-bound; graph writes fail closed with `ZOON_KNOWLEDGE_GRAPH_WRITE_AUTHORITY_REQUIRED` |
| `memory/entity-extractor.ts` | Same direct pair | `memory_entities`, `memory_graph_edges` | Legacy-schema-bound; extractor fails closed with `ZOON_KNOWLEDGE_GRAPH_WRITE_AUTHORITY_REQUIRED` |
| `memory/context-injector.ts` | Direct service-role client plus `getScopedClient(userId)` | `kg_unified_view`, `memory_entities`, `memory_graph_edges`, `agent_memory`; RPCs `search_similar_memories`, `traverse_kg_multihop` | Active read path is tied to legacy tables and SECURITY DEFINER/RPC assumptions; not compatible with the new ZOON schema without redesign |
| `memory/service-client-guard.ts` | Creates another direct service-role client | Dynamic table access; RPC allowlist contains `traverse_kg_multihop` | Not an authorization boundary: caller supplies userId; wrapper-level query filtering and write constraints require a complete method-by-method review |
| `memory/kg-entity-resolver.ts` | Direct client is created in the resolver path | `memory_entities`; self-entity resolution | Legacy-schema-bound; caller-supplied userId is not proof of a verified principal |
| `memory/conflict-detector.ts` | Direct client in module | `agent_memory`, `zoon_knowledge_graph`, `zoon_action_log` | Legacy-schema-bound; mutation methods inspected include fail-closed guards |

### 8.2 Data-domain interpretation

These tables do not all represent one interchangeable "memory database":

- `agent_memory`: user/team-scoped facts and insights, with active/expiry/confidence attributes.
- `memory_dlq`: failed memory-write records; may contain user content and therefore needs the same or stricter ownership/retention controls.
- `memory_entities` and `memory_graph_edges`: entity and relation graph supporting retrieval.
- `zoon_knowledge_graph`: another graph representation with personal/team scope.
- `zoon_action_log`: action/decision records; must be classified as audit/evidence versus memory before any migration.
- `kg_unified_view` and RPCs: database-side views/functions whose definitions, security mode, grants, and underlying tables must be inspected before moving callers.

The prefix `zoon_` in a legacy table name is not evidence that it belongs to the new independent ZOON project. No migration or data copy is authorized by this trace.

### 8.3 Security and correctness findings

1. **Ambiguous project routing:** the memory modules instantiate Supabase clients directly from the ambiguous environment pair rather than using an explicit project-owned factory.
2. **Service-role trust assumption:** comments describe SECURITY DEFINER RPCs and service-role access as safe because a user ID is passed. A caller-supplied user ID is not authentication, and service-role bypasses RLS. Each RPC must prove that the subject is bound to a verified server-side principal or be replaced with a narrow trusted repository.
3. **Scoped-client limitation:** `getScopedClient(userId)` is a convenience wrapper, not a complete authorization system. Its exposed methods, filters, upsert behavior, RPC argument injection, and mutation semantics need adversarial tests before reuse.
4. **Cache isolation defect:** `context-injector.ts` caches by `userId + first 80 characters of input`, while retrieval also depends on `teamId` and `agentKey`. Cache entries can therefore be reused across distinct team/agent contexts for the same user and input prefix. Fix before enabling this cache in a multi-tenant runtime; include verified organization/tenant, memory scope, team, agent/product, and policy version in the key, or disable caching until trusted context is available.
5. **Memory is not authority:** retrieved memories and graph facts must never grant permissions, establish tenant membership, or authorize tools.
6. **Mixed responsibilities:** action logs, operational execution state, personal facts, team knowledge, and business knowledge require distinct ownership, retention, access policy, and audit semantics even if they share infrastructure.

### 8.4 Required next work

| ID | Priority | Task | Status |
|---|---|---|---|
| CRED-01A | P0 | Trace direct memory client/table ownership | Initial trace complete; exact table owner and schema definitions unresolved |
| MEM-BOUNDARY-01 | P0 | Replace direct ambiguous clients with explicit owner-specific repository interfaces | Not started; blocked on ownership proof |
| MEM-BOUNDARY-02 | P0 | Inspect definitions/security/grants for memory RPCs and views | Not started |
| MEM-BOUNDARY-03 | P0 | Repair context cache key isolation and add regression tests | Confirmed defect; code change pending bounded implementation |
| MEM-BOUNDARY-04 | P0 | Bind all memory reads/writes to trusted user + org/tenant + scope context | Not started |
| MEM-BOUNDARY-05 | P1 | Separate personal, team, developer, customer-business, and platform knowledge ownership | Architecture required before schema design |
| MEM-BOUNDARY-06 | P1 | Decide disposition for `zoon_action_log` (audit/evidence vs memory) | Unresolved |

**Next execution unit:** MEM-BOUNDARY-03 can be implemented independently of database migrations, but it must first receive a focused test proving that different `teamId` or `agentKey` contexts do not share cached results. No database URL, key, schema, or data is to be changed as part of that work.
