# Track A15-I5 — Agent Store, Knowledge, Test & Version API Containment

**Status:** Targeted source containment committed; runtime tests and build not executed.  
**Branch:** `security/track-a-zoon-independent-identity-2026-12-04`

## Scope

Reviewed and remediated the privileged API family:
- `/api/admin/agent-store`
- `/api/admin/agents/[agentKey]/knowledge`
- `/api/admin/agents/[agentKey]/knowledge/upload`
- `/api/admin/agents/[agentKey]/test`
- `/api/admin/agents/[agentKey]/versions`

## Findings

1. Agent Store methods used a generic Supabase service-role client without verified request identity. PATCH accepted an arbitrary client-supplied field name. DELETE performed multiple table deletions without a transaction and without canonical ownership.
2. Knowledge GET/POST/DELETE had no verified identity boundary. POST could create/upsert an agent record based on a caller-provided agent key, replace knowledge rows, and configure database connectors or external URLs.
3. Knowledge upload wrote to a privileged Storage bucket and database table without verifying the caller or agent ownership. The existing bucket policy inventory did not prove tenant/project path isolation.
4. Agent test accepted caller-supplied `customDsn`, then created an outbound database adapter. This exposed an arbitrary outbound connection/SSRF and credential-handling boundary. It also had legacy direct reads of `custom_dsn`.
5. Version history and rollback had no verified identity boundary. Rollback could rewrite executable agent configuration and recorded a literal `admin` actor.

## Changes

- Agent Store GET now requires verified Zoon Auth plus an active server-side admin record and uses the Zoon-only server admin client.
- Agent Store PATCH and DELETE now fail closed with `503 MOTHER_CORE_PERMISSION_MODEL_REQUIRED`.
- Knowledge GET now requires the verified Zoon admin boundary and uses the Zoon-only client. Missing agents return 404 rather than a fabricated empty success.
- Knowledge POST and DELETE now fail closed with `503 CANONICAL_AGENT_OWNERSHIP_REQUIRED`; arbitrary agent upsert and unscoped source mutations are no longer reachable through this route.
- Knowledge upload now fails closed with `503 CANONICAL_AGENT_OWNERSHIP_REQUIRED`.
- Agent test now fails closed with `503 SECURE_CONNECTION_EXECUTION_REQUIRED`; caller-provided DSNs and legacy direct custom_dsn resolution are removed from the route.
- Version GET now requires verified Zoon admin identity and uses the Zoon-only client. Rollback now fails closed with `503 MOTHER_CORE_PERMISSION_MODEL_REQUIRED`.

## Deliberate limitations

The active `admins` row is only a transitional platform-admin boundary. It is not a replacement for Mother Core operator permissions or canonical organization/project membership. Therefore, high-impact mutations and execution remain disabled rather than granting broad authority to any active admin.

This containment is expected to temporarily disable the corresponding UI actions. Re-enable them only after:
1. Canonical organization/project membership and ownership are implemented.
2. Mother Core permission checks are enforced server-side per action and resource.
3. Agent test execution resolves a saved connection ID through the encrypted secret provider, with outbound network/SSRF controls and a dedicated read-only database identity.
4. Storage policies enforce tenant/project/agent path ownership.
5. Negative cross-tenant tests and route-level authorization tests pass.

## Verification

- GitHub source writes completed on the Track A branch.
- No SQL or database changes were made.
- No Supabase project, production environment, or secrets were changed.
- No tests, typecheck, or build were run in this environment. Compilation and behavior remain unverified.
- B0 remains OPEN; B1 remains pending explicit approval.
