# B3-01A / B3-01G — Legacy Memory, Tool Catalogue and Sample Customer Data Review

**Date:** 2026-12-09  
**Branch:** security/b3-01-organization-workspace-evolution-2026-12-09  
**Status:** TARGETED SOURCE REVIEW DOCUMENTED; caller census, SQL/RPC runtime verification and tests remain OPEN.

## 1. Governing baseline

This review applies the independent-Zoon baseline: Remony-era accounts and records were experimental, not real customers. Old code may be reusable only after its identity, storage, authorization and provenance dependencies are separated. No legacy identity, tenant, project, role, approval or sample record becomes Zoon authority by being present in the repository.

This is a targeted source review of the branch. It is not an exhaustive AST/dataflow census and does not prove the absence of additional callers.

## 2. Memory context and Knowledge Graph findings

### 2.1 Direct privileged client and caller-supplied identity

File: src/core/memory/context-injector.ts

- Creates a Supabase client directly from ZOON_SUPABASE_URL and ZOON_SUPABASE_SERVICE_ROLE_KEY.
- Its own comments state that it uses SERVICE_ROLE with SECURITY DEFINER RPCs and that user_id parameters filter results.
- The function buildMemoryContext accepts userId, teamId, agentKey and optional userJwt as ordinary arguments. It does not itself establish that userId is derived from the verified Supabase Auth subject or a canonical Zoon ExecutionContext.
- Several query paths use getScopedClient(userId), but the module also uses privileged direct reads/RPCs for knowledge-graph entities, graph edges, semantic memory and preferences. Therefore the helper does not wrap all reads.
- RPC names referenced include search_similar_memories and traverse_kg_multihop; the module also reads kg_unified_view, memory_entities, memory_graph_edges and agent_memory.
- The repository SQL files reviewed in this pass do not contain the definitions of these RPCs or the kg_unified_view. Their SECURITY DEFINER status, owner, fixed search_path, EXECUTE grants, tenant binding and RLS behavior are UNVERIFIED. A code comment is not proof of database security.

### 2.2 Cache scope defect

The in-memory cache key is userId plus the first 80 characters of userInput. It omits teamId, agentKey/room, organization, project, tenant, memory domain, purpose and policy/version. The same user/query prefix can therefore reuse a context produced for another agent or team. Before this cache is re-enabled, either remove it or key it from the complete canonical scope and retrieval policy, with cross-scope regression tests.

### 2.3 Graph service

File: src/core/memory/graph-service.ts

- addRelation and upsertRelation fail closed immediately with ZOON_KNOWLEDGE_GRAPH_WRITE_AUTHORITY_REQUIRED.
- getEntityConnections remains active and uses a module-level service-role client.
- Its signature accepts userId and optional teamId from its caller; the team query combines user_id and team_id/scope filters without proving the caller's membership in that team or the ownership of that team.
- The write guard is positive containment for writes only. It does not secure the read method.

### 2.4 Legacy memory manager and memory service

Files: src/core/memory/memory-manager.ts and src/lib/memory-service.ts

- MemoryManager imports PrismaClient but imports its default client from @/lib/supabase. The latter is a legacy Supabase export, not a proven PrismaClient. saveMemory and forgetMemory fail closed, but retrieveMemories remains active and attempts Prisma-shaped calls through that legacy alias.
- src/lib/memory-service.ts creates a privileged client from generic NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. saveSearchToMemory fails closed, but searchLongTermMemory remains active and calls match_search_memories without an explicit verified subject or tenant argument.
- These paths must not be used by the independent Zoon runtime. Migrate only after callers are identified and a typed scoped Memory Repository exists.

### 2.5 Tool memory input fallback

File: src/core/skills/memoryTool.ts

- The tool resolves identity with context?.userId || input.userId. This lets tool input supply the user identifier when trusted execution context is absent.
- MemoryManager currently blocks the write, which contains the immediate mutation, but the identity fallback is still an unsafe contract. Remove it before any memory write path is re-enabled; require a server-created execution context and reject missing context.

## 3. Tool catalogue boundary

File: src/core/tools/tool-registry.ts

- Creates a module-level client using the Zoon service-role key.
- Reads native_tools, agent_tools, ai_skill_functions and related catalogue records. Functions accept optional teamId/agentKey in some signatures, but the inspected queries do not consistently derive organization/project ownership or verify membership.
- Separate global/system templates from organization/project-owned tools and skills. Global catalogue visibility must not imply execution permission; execution requires a scoped capability grant and trusted runtime context.
- Move reads behind server-only repositories with explicit catalogue scope. Keep this as a Modular Monolith boundary; no microservice is required.

## 4. Runtime containment and call-site evidence

File: src/core/swarm/universal-agent.ts

- Imports the tool registry, memory context injector and legacy Supabase exports.
- The exported universalAgent entrypoint throws ZOON_EXECUTION_AUTHORITY_REQUIRED before the legacy execution body. This is a useful fail-closed containment for this entrypoint.
- The legacy body still contains fallback identities such as state.userId || 'admin' and state.userId || 'admin' when it calls buildMemoryContext. Those values are not acceptable canonical identity sources if the entrypoint is ever reactivated.
- Static imports still load modules at module initialization; the fail-closed throw does not prove that every imported module is safe or that no other entrypoint calls those modules.
- This pass identified universalAgent as an importer of buildMemoryContext and fetchSkillTools. A complete branch-wide caller census remains OPEN; GitHub code search is default-branch scoped and was not treated as evidence for this branch.

Other containment observed:
- src/core/memory/entity-extractor.ts rejects extractAndSaveKGEdges immediately.
- src/core/memory/auto-save.ts has write entrypoints that throw authority-required errors, while retaining legacy privileged-client code below those guards.
- src/app/api/admin/phase2/semantic-memory/route.ts returns 503 for all methods pending canonical identity/authorization.
- src/core/phase2/semantic-memory-repository.ts models tenant_id/company_id in a descriptive TenantContext; do not treat this contract alone as proof of trusted tenant identity.

## 5. Legacy tenant policy and sample data

### 5.1 Historical Business Domain SQL

File: src/core/phase2/supabase-bd-schema.sql

The RLS policies for business_domains, business_objects and business_owner_acceptances compare company_id with either app_metadata.tenant_id or user_metadata.tenant_id from the JWT. User-editable user_metadata must not be treated as an authority source for tenant membership. This schema is a historical/legacy design input, not an approved policy for the independent Zoon identity model. Rebuild tenant authorization around verified subject membership and server-owned scope, then test forged metadata and cross-tenant access.

### 5.2 Seeded procurement sample

File: docs/migration_real_customer_tables.sql

Despite its filename and header describing "Real Customer Database Tables", the script contains explicit DELETE statements for tenant-despitalia-01 followed by fixed INSERT seed rows for suppliers, purchase orders and inventory. The repository alone does not prove that this tenant or those records belong to a real customer. Treat this file as an unverified historical demo/sample script:
- do not execute it against Remony or independent Zoon;
- do not import the tenant or its rows as a customer;
- preserve it only as historical reference until provenance is established;
- if useful, convert a reviewed copy into clearly labeled synthetic fixtures in a test-only environment, with no production credentials.

No SQL from this file was executed in this review.

## 6. Disposition matrix

| Component | Current evidence | Decision |
|---|---|---|
| context-injector | Zoon service-role direct reads; plain userId; incomplete cache key; RPC definitions unverified | Quarantine from runtime reactivation; replace with scoped Memory Access Layer |
| graph-service | writes fail closed; privileged read still active | Keep disabled for runtime reads until scoped repository and tests |
| memory-manager | false Prisma/Supabase alias; writes fail closed; read path active | Retire alias use; replace with typed repository after caller census |
| memory-service | generic service-role client; read RPC still active | Exclude from independent Zoon runtime; migrate callers to scoped repository |
| memoryTool | caller input can supply userId fallback | Require trusted ExecutionContext; no input fallback |
| tool-registry | Zoon service-role catalogue reads; ownership scope incomplete | Split global catalogue from org/project records; repository boundary |
| universalAgent | entrypoint fail-closed; legacy body has admin fallback and imports old clients | Keep blocked until execution authority and all dependencies are migrated |
| supabase-bd-schema.sql | RLS trusts user_metadata tenant_id | Historical only; redesign policy before use |
| migration_real_customer_tables.sql | hard-coded delete/seed data; provenance unverified | Test/sample only; never customer migration evidence |

## 7. Required follow-up tasks

| ID | Priority | Status | Acceptance criteria |
|---|---|---|---|
| MEM-04 | P0 | OPEN | Complete branch-wide caller census for memory/context/graph/registry exports; prove no active route or worker bypasses containment |
| MEM-05 | P0 | OPEN | Inspect live independent-Zoon definitions for search_similar_memories, traverse_kg_multihop, match_search_memories and kg_unified_view; verify owner, SECURITY DEFINER, fixed search_path, EXECUTE grants, RLS and subject/tenant binding using read-only inspection |
| MEM-06 | P0 | OPEN | Design and test canonical Memory Access Layer with explicit memory domain, subject, organization, project, tenant, agent/room, purpose and policy |
| TOOL-04 | P0 | OPEN | Split system catalogue from organization/project tool records; scope repository reads and capability execution grants |
| LEG-04 | P0 | OPEN | Classify historical SQL/sample datasets and convert only approved records into isolated synthetic fixtures; no production migration |
| B0-06 | P0 | OPEN | Complete full source/config/CI/runtime census proving no Remony or generic legacy client dependency remains in independent Zoon execution paths |

## 8. Limits and non-actions

- Only read-only SELECT queries were run against the independent Zoon database, as recorded in Section 9; no mutating SQL was executed.
- No migration, DDL, DML, GRANT or REVOKE was executed.
- No Remony or independent-Zoon data was copied, modified or deleted.
- No credential or environment value was read.
- No runtime tests, typecheck, lint or build were run; the local repository is not mounted in this session.
- The caller/import census and RPC definition review are incomplete. Do not mark B3-01A or B3-01G complete based on this record.


## 9. Read-only verification against the independent Zoon database

Project checked: independent Zoon project ref jhnubdncxzvgiuoteawd. Only read-only SELECT statements were executed.

- No function named search_similar_memories, traverse_kg_multihop or match_search_memories was found in the database catalog.
- No relation/view named kg_unified_view was found.
- No table/view was found for the legacy runtime families queried: agent_memory, search_memories, memory_entities, memory_graph_edges, zoon_knowledge_graph, native_tools, agent_tools, ai_skill_functions, zoon_agents, business_domains, business_objects, business_owner_acceptances, procurement_suppliers, procurement_purchase_orders or inventory_items.
- This is consistent with the independent Zoon database being an identity foundation at this stage, not a migrated Remony runtime database. It does not prove that the same objects are absent from Remony, and no Remony query was performed.
- Consequently, the legacy memory/tool modules are not ready to run against the independent Zoon database. Do not create these old tables/RPCs wholesale to satisfy legacy imports. First approve their domain model, tenant ownership, data lifecycle and canonical repository contracts under the target architecture.

No schema, data, role, grant, migration, credential or configuration was changed by these checks.
