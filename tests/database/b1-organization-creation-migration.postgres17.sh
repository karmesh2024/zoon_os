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
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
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

"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261207103648_001_identity_organization_foundation.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261207103659_002_internal_schema_default_privileges.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261207104019_003_platform_authority_and_secure_invitations.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261207104047_004_seed_platform_roles_and_permissions.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261207104458_005_first_platform_owner_bootstrap.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261207142700_006_identity_runtime_reader_role.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261208105924_remove_temporary_identity_reader_membership.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261211180000_007_b1_atomic_organization_creation.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261211210000_008_b1_platform_user_directory_reader.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261213203000_009_b1_organization_creation_contract_hardening.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261214190000_010_b1_owner_graph_trigger_security_definer.sql"
"${psql_cmd[@]}" --file "$repo_root/tests/database/b1-organization-creation-migration.postgres17.sql"

run_actual_create() {
  psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --quiet --tuples-only --no-align \
    --set ON_ERROR_STOP=1 \
    --command "begin;
      set local role zoon_org_writer;
      select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
      select internal.create_developer_organization(
        'Concurrent Migration Test','FREELANCER','00000000-0000-4000-8000-000000000002',
        'migration-concurrent','migration-concurrent-key-0001',
        repeat('e',64),'migration-concurrent-test','AUTO'
      )->>'organizationId';
      commit;" | tail -n 1
}
tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT
run_actual_create > "$tmpdir/first.out" &
first_pid=$!
run_actual_create > "$tmpdir/second.out" &
second_pid=$!
wait "$first_pid"
wait "$second_pid"
first_id="$(tr -d '[:space:]' < "$tmpdir/first.out")"
second_id="$(tr -d '[:space:]' < "$tmpdir/second.out")"
if [[ -z "$first_id" || "$first_id" != "$second_id" ]]; then
  echo "Actual migration concurrent idempotency returned different IDs."
  cat "$tmpdir/first.out" "$tmpdir/second.out"
  exit 1
fi
count="$("${psql_cmd[@]}" --tuples-only --no-align --command \
  "select count(*) from identity.organizations where id='$first_id'::uuid;")"
if [[ "$count" != "1" ]]; then
  echo "Expected one organization from concurrent actual migration calls; got $count."
  exit 1
fi

echo "B1 production migration chain and concurrent idempotency on disposable PostgreSQL 17: PASS"
