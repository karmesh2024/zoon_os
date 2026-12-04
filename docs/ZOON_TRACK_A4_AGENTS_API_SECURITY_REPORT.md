# Zoon Track A4 — Agents API Security Report

- Date: 2026-12-04
- Status: Containment implemented; canonical write authorization pending A3
- Branch: `security/track-a-zoon-independent-identity-2026-12-04`
- Scope: `/api/zoon/agents` and `/api/zoon/agents/[id]`
- Database changes: None
- Production/environment/secrets changes: None

## Findings confirmed before remediation

1. `GET /api/zoon/agents` queried the full `zoon_agents` table without authenticated actor resolution.
2. `POST /api/zoon/agents` passed client-controlled ownership context into an upsert-oriented save path.
3. `DELETE /api/zoon/agents/[id]` deleted by ID alone, without identity, project membership, or entity ownership verification.
4. The existing trusted actor resolver still has transitional behavior: `DEFAULT_ORG`, declared organization context, and a legacy `dev_projects` membership check. Query errors against that legacy membership source are swallowed.
5. The repository's available SQL artifacts do not establish a canonical `zoon_agents` schema plus a canonical organization/project membership relation that can safely authorize all agent mutations.

## Implemented containment

### GET /api/zoon/agents

- Requires `resolveTrustedActorScope(..., READ)`; unauthenticated access is rejected.
- A project-scoped query is used only when the resolver reports database-verified project membership.
- The query is bounded to the verified project plus `is_system = true` catalog records.
- Without verified project membership, only `is_system = true` records are queried.
- Invalid project identifier characters are rejected before constructing the PostgREST OR filter.
- Database errors return a controlled failure and are not treated as an empty authorized result.

### POST /api/zoon/agents

- Requires the existing mutation authentication/scope gate.
- Returns `503 CANONICAL_SCOPE_NOT_READY` after authentication until A3 establishes canonical organization/project membership.
- Does not parse or trust body-supplied `project_id` / `organization_id`.
- Does not call the agent upsert/save path.

### DELETE /api/zoon/agents/[id]

- Requires the existing mutation authentication/scope gate.
- Returns `503 CANONICAL_AGENT_OWNERSHIP_NOT_READY` until the canonical agent owner relation is verified.
- Does not issue a delete by ID alone.

## Regression tests added

`src/tests/developer-platform/agents-api-security.test.ts` covers:
- unauthenticated GET, POST, and DELETE rejection before database access;
- project read bounded to verified project plus system catalog;
- unverified declared project sees system catalog only;
- POST blocked before any database write;
- DELETE blocked before any database delete.

## Explicit limitations / follow-up gates

- This is a security containment step, not completion of agent CRUD.
- The read path relies on the existing resolver's legacy `dev_projects` membership signal. A3 must replace it with canonical membership and fail closed on membership-query errors.
- System catalog classification relies on the existing `is_system` column referenced by current agent APIs. A canonical schema audit must confirm this column and its constraints before production enablement.
- No claim is made that the new tests or build passed; execution was not available through the GitHub repository connector.
- Re-enable POST/DELETE only after canonical membership tables/resolver, agent ownership constraints, and database-backed cross-project tests are implemented.

## Acceptance status

| Gate | Status |
|---|---|
| Unauthenticated GET blocked | Implemented; test added |
| Project read bounded by verified membership | Implemented; test added |
| Unverified project read restricted to system catalog | Implemented; test added |
| POST cannot upsert without canonical scope | Implemented; test added |
| DELETE cannot delete by ID alone | Implemented; test added |
| Canonical membership implementation | Pending A3 |
| Canonical agent schema/ownership verification | Pending schema audit |
| Local Jest/build execution | Not run |
| CI verification | Pending status check |
