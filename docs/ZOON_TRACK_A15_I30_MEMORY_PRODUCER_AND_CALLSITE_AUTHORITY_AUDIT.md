# ZOON Track A15-I30 — Memory Producer and Call-Site Authority Audit

Date: 2026-12-06
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Status: **UNTRUSTED MEMORY OWNER INPUTS AND LEGACY GLOBAL MEMORY PATHS CONFIRMED**
Execution class: **Targeted source audit; no runtime changes or database operations**

## 1. Scope

Followed the I29 findings into these call-site and producer modules:
- `src/core/memory/experience-service.ts`
- `src/core/skills/memoryTool.ts`
- `src/lib/memory-service.ts`
- `src/core/memory/auto-save.ts`
- `src/core/question/session-memory.ts`

This is a targeted follow-up, not an exhaustive scan of every memory read/write call site.

## 2. ExperienceService — global retrieval and caller-attributed writes

The service imports generic `supabase` from `@/lib/supabase`.

- `consult(agentName, query)` invokes `find_similar_experiences` with agent name and vector parameters only; no tenant, project, or user scope is visible.
- `recordExperience(params)` accepts optional `userId` and `sessionId` from its caller and writes them as row attribution.
- No immutable ExecutionContext or server-derived tenant is required.
- Errors are logged and swallowed, so callers cannot reliably distinguish missing memory from failed persistence.

**Impact:** Experience retrieval may cross customer boundaries if the underlying RPC is global; writes can be attributed to caller-supplied IDs. RPC SQL and RLS must be inspected before any claim of isolation.

## 3. memoryTool — caller context fallback and success-shaped response

The tool derives identity as `context?.userId || input.userId`. This creates a fallback to model/tool input when trusted execution context is absent.

- It passes the selected string to `MemoryManager.saveMemory`.
- The tool does not require an opaque server-created authority object.
- On a successful return from the legacy manager it announces that memory was saved, even though the persistence adapter and owner derivation are not production-safe.
- Its input schema does not declare userId, but runtime fallback still reads it from input.

**Required correction:** derive user identity only from the immutable server execution context supplied by the trusted tool dispatcher; if absent, deny. Never fall back to input.userId.

## 4. lib/memory-service — direct legacy Supabase service-role construction

The module constructs a client directly from:
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

It writes to `search_memories` without visible tenant/user ownership and calls `match_search_memories` using category and vector parameters without a tenant predicate.

Errors return `success: false` or an empty array, which can hide a failed or unauthorized persistence operation.

**Impact:** This is a legacy global memory path and also bypasses the Zoon-specific Supabase client boundary. It must not handle customer data.

## 5. auto-save — privileged global client and personal-data processing

The module constructs a Supabase client directly using Zoon URL and service-role key. It extracts personal facts from messages using an LLM and imports graph/conflict services.

The inspected excerpt establishes:
- a direct privileged client factory outside the canonical server-only Zoon admin module;
- no required immutable user/tenant ExecutionContext at the visible extraction entrypoint;
- processing of potentially personal user messages before the storage/write callsites are fully authority-bound.

The remaining file and downstream graph/entity/conflict write paths require a full callsite trace before any migration. Do not infer that prompt-level extraction rules establish storage authorization.

**Required correction:** the trusted ingress must supply a verified principal and tenant authority; the service must persist only under that scope, with consent/retention policy and audit. No service-role client should be constructed here.

## 6. SessionMemory — process-global session key only

The module stores session answers in a process-local Map keyed only by `sessionId`.

- No user, tenant or project owner is associated with the key.
- `getSessionMemory` creates a new Map for any supplied session ID.
- `saveToSessionMemory` and `clearSessionMemory` accept only session ID.
- There is no authorization check, durable persistence, expiry, or cross-process consistency.

This is acceptable only as ephemeral in-process scratch state if the session ID is already trusted and unguessable within a correctly scoped runtime. The current module itself does not establish either property. It must not be used as a cross-tenant memory authority.

## 7. Consolidated remediation decisions

1. Remove every caller-provided userId/tenantId fallback from memory tool and service APIs.
2. Require immutable ExecutionContext from trusted ingress for user and tenant memory operations.
3. Move all privileged client construction behind server-only Zoon factories and repositories.
4. Replace global vector RPCs with tenant/project-scoped RPC contracts and database-enforced RLS.
5. Trace and scope auto-save, graph, entity extraction and conflict writes before enabling personal-memory persistence.
6. Add explicit memory classes: user-private, tenant-business, project, agent-private, and system-public. Cross-class reads require explicit policy.
7. Make session scratch state bind to a verified session owner and expire it; never accept a raw session ID as authority.
8. Surface persistence and authorization failures to callers without returning fake success or silently substituting empty results.
9. Add cross-tenant negative tests and test forged userId/sessionId payloads.

## 8. Safety and verification

- This is a source audit only; no runtime code was changed in I30.
- No tests, typecheck, lint, build, workflow or live memory operation was performed.
- No SQL, migration, database, environment file, secret, Supabase project, Remony project, or Neon credential was changed.
- No merge or deployment occurred.

## 9. B0 impact

B0 remains **OPEN**. Memory producers and consumers are not yet proven tenant-isolated. The queue worker, experience store, SMITH memory, user memory, auto-save, search memory, and session scratch state need a unified authority and scope model before production customer data is allowed.

Next: build a call-site dependency matrix and implement the canonical worker/memory repository only after identity authority is available. Do not enable the current legacy paths by merely swapping the Supabase client.
