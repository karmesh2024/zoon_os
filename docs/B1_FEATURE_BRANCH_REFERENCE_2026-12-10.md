# Branch Reference — B1 Developer Organization Foundation

**Branch:** `feature/b1-developer-organization-foundation-2026-12-10`  
**Base branch:** `security/b3-01-organization-workspace-evolution-2026-12-09`  
**Base commit:** `745be15a6732873bd070df09932a2659ddee03de`  
**Scope:** B1 design and implementation preparation for creating the first Zoon developer organization.  
**Architecture:** Zoon v2.0; Modular Monolith; independent Zoon Supabase only.

## Guardrails

- No Remony access, migration, identity reuse, or runtime dependency.
- No main/production merge.
- No live database DDL/DML, grants, revokes, role changes, or migration application without a separate explicit approval.
- No `service_role`, `postgres`, or BYPASSRLS runtime writer.
- Keep `zoon_identity_reader` unchanged and subject-bound.
- Do not broaden generic Supabase clients or generic environment aliases.
- Keep changes limited to B1; do not open B2 UI or C runtime implementation except contracts needed by B1.
- Security work is limited to the controls and focused tests required by B1. No broad penetration-test program is a release gate.

## Required branch workflow

- Verify the base ref before rebasing or syncing.
- Use fast-forward-only synchronization.
- Preserve local work and existing patch files.
- Record changed files, migrations, tests, and evidence in the execution record.
- Do not merge this branch without explicit approval.

## Current status

- Branch created from the verified base commit above.
- B1 design is being documented.
- No application source files or migrations have been changed.
- No database writes have been performed.
