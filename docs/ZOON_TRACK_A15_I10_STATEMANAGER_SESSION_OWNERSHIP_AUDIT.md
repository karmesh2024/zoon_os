# Zoon Track A15-I10 — StateManager Session Ownership Audit

Date: 2026-12-05
Branch: `security/track-a-zoon-independent-identity-2026-12-04`
Audited HEAD: `22332f771cfaa4c19a8bebe3a1b6be5dacdcbd02`

## Scope

Read-only audit of:
- `src/core/execution/state-manager.ts`
- `src/core/types/state.ts`
- `src/app/api/zoon/route.ts`
- `src/app/api/zoon/trace/stream/route.ts`
- `src/app/api/zoon/pipelines/run/route.ts`
- `docs/migration_real_customer_tables.sql`

No source runtime code, SQL, database, credentials, or environment files were modified in this pass.

## Confirmed findings

### 1. StateManager has no owner-bound access contract

The current public methods are:
- `saveState(state)`
- `loadState(sessionId)`
- `getLatestSession(userId)`
- `finalizeSession(state, summary)`
- `updateAndSave(state, updates)`

The class creates its own Supabase client from `ZOON_SUPABASE_URL` and `ZOON_SUPABASE_SERVICE_ROLE_KEY`.

### 2. Cross-owner overwrite risk in writes

`saveState` upserts `zoon_states` with `onConflict: 'session_id'`, while supplying `user_id` and `team_id` from the caller-provided state. If a session identifier collides or is reused across principals, the upsert can overwrite the existing row and reassign its owner unless the database independently prevents that transition.

`finalizeSession` repeats the same conflict target for `zoon_sessions`. It therefore has the same ownership-reassignment concern.

### 3. Unscoped session read

`loadState(sessionId)` filters only by `session_id`. It does not require an authenticated principal or compare the stored `user_id` with a server-verified user.

### 4. Ambiguous failure semantics

`loadState` returns `null` for both missing data and database errors. `saveState` returns a generic failure object. `finalizeSession` logs errors and resolves without reporting failure. Callers cannot reliably distinguish absence, authorization denial, and persistence failure.

### 5. Current API containment

At the audited HEAD:
- `POST /api/zoon` returns 503 with `ZOON_CANONICAL_AUTHORITY_REQUIRED`.
- `GET /api/zoon/trace/stream` returns 503 with `ZOON_CANONICAL_AUTHORITY_REQUIRED`.
- `POST /api/zoon/pipelines/run` returns 503 with `ZOON_CANONICAL_AUTHORITY_REQUIRED`.

These routes do not currently invoke StateManager because they are fail-closed stubs. This is temporary containment, not a completed session authorization implementation.

## Evidence gaps — do not infer

1. The repository search endpoint did not return indexed references for `StateManager` methods. That search is not sufficient proof that no callsites exist on this non-default branch.
2. The checked schema files did not establish the live definitions, unique constraints, triggers, or RLS policies for `zoon_states` and `zoon_sessions`.
3. No remote database schema was queried. No migration was applied.
4. No tests, typecheck, build, or live JWT/two-user ownership tests were run.

## Required implementation contract before re-enabling session APIs

1. Accept an immutable, server-verified execution principal/context; never accept owner identity from serialized `ZoonState` as authority.
2. Read by both `session_id` and verified `user_id` (and canonical tenant/project scope once available).
3. Create session ownership once. Updates must preserve the existing owner; do not use an upsert that can replace `user_id` on session conflict.
4. Enforce database uniqueness and ownership constraints in the independent Zoon schema, with RLS as defense in depth.
5. Make finalize idempotent and owner-preserving; reject attempts to finalize another principal's session.
6. Return typed outcomes distinguishing not-found, forbidden, and persistence failure.
7. Add tests for cross-user load, save collision, finalize collision, owner immutability, duplicate requests, and database errors.
8. Enumerate and migrate every callsite before changing method signatures or restoring API routes.

## Next audit step

Complete branch-specific callsite inventory and inspect the actual schema/migration history for `zoon_states` and `zoon_sessions`. Only then implement the new owner-bound StateManager contract and tests. Do not apply any SQL to Remony. The independent Zoon Supabase project remains pending explicit B1 approval.
