# Track A15-I6 — Workflow, Plugin, Swarm & Knowledge Graph API Containment

**Status:** Targeted source containment committed; tests/typecheck/build not executed.  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`

## Scope reviewed

- `/api/admin/swarm-templates` (GET/POST/DELETE)
- `/api/zoon/pipelines` (GET/POST)
- `/api/zoon/pipelines/[id]` (DELETE)
- `/api/zoon/plugins` (GET/POST)
- `/api/zoon/plugins/[id]` (DELETE)
- `/api/memory/kg-graph` (GET)
- Generic Supabase admin-client imports in `/api/zoon/functions/**` and `/api/zoon/skills/[id]`

## Findings

1. Swarm templates used a generic service-role client. GET returned all templates before applying a client-selected project filter. POST trusted body/header project and organization IDs, performed name-based upsert, and DELETE did not check ownership.
2. Pipeline GET had no identity check and read the entire table before filtering by caller-selected project. POST trusted body/header project IDs; DELETE had no identity or ownership check.
3. Plugin GET/POST/DELETE had no verified identity boundary and used the generic Supabase admin client.
4. Knowledge Graph GET directly constructed a Supabase service-role client using generic Remony-compatible environment variables and returned all graph edges without user/tenant scoping.
5. Functions and skill item routes already call the legacy trusted-actor resolver, but imported the generic `@/lib/supabase/admin` client. This client boundary needed isolation independently of the resolver.

## Changes

- Swarm template GET now requires verified Zoon Auth plus an active server-side admin record, uses `zoon-admin`, and returns only system templates plus explicitly selected project-owned templates. POST/DELETE fail closed with `503 CANONICAL_PROJECT_OWNERSHIP_REQUIRED`.
- Pipeline GET now requires the same Zoon admin boundary, uses `zoon-admin`, and only returns system templates plus templates for an explicitly selected project. POST and DELETE fail closed with `503 CANONICAL_PROJECT_OWNERSHIP_REQUIRED`.
- Plugin GET now requires verified Zoon admin identity and uses `zoon-admin`. POST/DELETE fail closed with `503 PLUGIN_LIFECYCLE_AUTHORITY_REQUIRED`.
- Knowledge Graph GET now uses the Zoon-only server client, requires verified Zoon admin identity, and no longer constructs a client from generic Supabase environment variables.
- Functions collection/item and skill item routes now import the isolated Zoon admin client instead of the generic admin module. Their current trusted-actor checks remain transitional and still depend on the legacy resolver/membership implementation.

## Knowledge Vault route discovery limitation

The inventory previously identified `/api/admin/knowledge-vault/**`, but the exact route files could not be resolved from the known path candidates on the Track A branch. No Knowledge Vault API route was changed in this pass. The SQL policy finding remains open: the tracked Knowledge Vault migration contains broad authenticated read access and must be replaced with canonical membership/resource-scoped RLS before B0 can close.

## Deliberate limitations

The active `admins` record is a transitional platform-admin gate, not a substitute for Mother Core action permissions or canonical project membership. Mutations are intentionally disabled until the system can prove resource ownership and authorize each action.

This may temporarily disable workflow, swarm, and plugin editing from the UI. Re-enable only after:
1. Canonical organization/project membership and resource ownership are implemented.
2. Mother Core action permissions are enforced server-side.
3. Plugin install/update/remove operations have source provenance, package integrity, and lifecycle authorization.
4. Knowledge Vault and Storage policies are tenant/project/resource scoped.
5. Cross-tenant negative tests and route authorization tests pass.

## Verification and safety

- Source writes completed only on the Track A branch.
- No SQL, database, Supabase project, production environment, or secrets were changed.
- No tests, typecheck, or build were run. Compilation and runtime behavior remain unverified.
- B0 remains OPEN. B1 remains pending explicit user approval.
