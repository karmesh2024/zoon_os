#!/usr/bin/env bash
set -euo pipefail
: "${ZOON_TEST_DATABASE_URL:?ZOON_TEST_DATABASE_URL is required}"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
psql_cmd=(psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1)

"${psql_cmd[@]}" --command "
  drop schema if exists identity cascade;
  drop schema if exists governance cascade;
  drop schema if exists internal cascade;
  drop schema if exists platform cascade;
  drop schema if exists developer cascade;
  drop schema if exists connect cascade;
  drop schema if exists customer cascade;
  drop schema if exists chat cascade;
  drop schema if exists execution cascade;
  drop schema if exists memory cascade;
  drop schema if exists billing cascade;
  drop schema if exists auth cascade;
"

"${psql_cmd[@]}" --command "
  do \$\$ begin
    if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
    if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
  end \$\$;
  create schema auth;
  create table auth.users (
    id uuid primary key,
    email text,
    email_confirmed_at timestamptz
  );
  create function auth.uid() returns uuid
    language sql stable
    as \$\$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
"

# Apply existing migrations 001..011 + P3-2 draft (disposable DB only)
for migration in \
  "20261207103648_001_identity_organization_foundation.sql" \
  "20261207103659_002_internal_schema_default_privileges.sql" \
  "20261207104019_003_platform_authority_and_secure_invitations.sql" \
  "20261207104047_004_seed_platform_roles_and_permissions.sql" \
  "20261207104458_005_first_platform_owner_bootstrap.sql" \
  "20261207142700_006_identity_runtime_reader_role.sql" \
  "20261208105924_remove_temporary_identity_reader_membership.sql" \
  "20261211180000_007_b1_atomic_organization_creation.sql" \
  "20261211210000_008_b1_platform_user_directory_reader.sql" \
  "20261213203000_009_b1_organization_creation_contract_hardening.sql" \
  "20261227101240_010_b1_owner_graph_trigger_security_definer.sql"; do
  "${psql_cmd[@]}" --file "$repo_root/supabase/migrations/$migration"
done

"${psql_cmd[@]}" --file "$repo_root/docs/sql-drafts/p3_2_component_registry.draft.sql"
"${psql_cmd[@]}" --file "$repo_root/tests/database/p3-component-registry.postgres17.sql"

# Concurrent idempotency test for draft creation
run_concurrent_draft() {
  psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --quiet --tuples-only --no-align \
    --set ON_ERROR_STOP=1 \
    --command "begin;
      set local role zoon_component_writer;
      select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
      select internal.create_component_release_draft(
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'org-a-pub', 'Agent', 'zoon.agents.concurrent', '1.0.0',
        'Concurrent Agent', 'Race test', '{\"agent\":\"c\"}', null, 'EMPTY', null,
        'NOT_APPLICABLE', null, null, '{\"mode\":\"NOT_APPLICABLE\"}'::jsonb, '{}'::jsonb,
        '{\"visibility\":\"PRIVATE_ORG\"}'::jsonb, 'PRIVATE_ORG', '{}'::uuid[],
        '91000000-0000-4000-8000-000000000001', '2026-12-31T12:00:00Z',
        'idem-concurrent-draft-1', repeat('7',64), 'corr-concurrent'
      )->>'releaseId';
      commit;" | tail -n 1
}

tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT
run_concurrent_draft > "$tmpdir/r1.out" &
p1=$!
run_concurrent_draft > "$tmpdir/r2.out" &
p2=$!
wait "$p1"
wait "$p2"
id1="$(tr -d '[:space:]' < "$tmpdir/r1.out")"
id2="$(tr -d '[:space:]' < "$tmpdir/r2.out")"
if [[ -z "$id1" || "$id1" != "$id2" ]]; then
  echo "Concurrent P3-2 draft creation returned mismatched IDs: $id1 vs $id2"
  exit 1
fi

echo "P3-2 PostgreSQL 17 draft verification and concurrent idempotency: PASS"
