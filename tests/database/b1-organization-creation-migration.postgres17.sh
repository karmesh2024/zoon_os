#!/usr/bin/env bash
set -euo pipefail
: "${ZOON_TEST_DATABASE_URL:?ZOON_TEST_DATABASE_URL is required}"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
psql_cmd=(psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1)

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
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261207104019_003_platform_authority_and_secure_invitations.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261207104047_004_seed_platform_roles_and_permissions.sql"
"${psql_cmd[@]}" --file "$repo_root/supabase/migrations/20261211180000_007_b1_atomic_organization_creation.sql"
"${psql_cmd[@]}" --file "$repo_root/tests/database/b1-organization-creation-migration.postgres17.sql"

echo "B1 production migration chain on disposable PostgreSQL 17: PASS"
