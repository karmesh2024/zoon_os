#!/usr/bin/env bash
set -euo pipefail
: "${ZOON_TEST_DATABASE_URL:?ZOON_TEST_DATABASE_URL is required}"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
psql_cmd=(psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1)

# Reset disposable CI database cleanly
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

# Apply migrations 001..010 + unchanged P3-2 draft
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

# Create ephemeral LOGIN principals strictly inside this disposable CI database
reader_pw="$(openssl rand -hex 20)"
writer_pw="$(openssl rand -hex 20)"
trust_pw="$(openssl rand -hex 20)"

"${psql_cmd[@]}" --command "
  drop role if exists zoon_component_reader_login;
  drop role if exists zoon_component_writer_login;
  drop role if exists zoon_trust_anchor_admin_login;
  create role zoon_component_reader_login login inherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password '${reader_pw}';
  create role zoon_component_writer_login login inherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password '${writer_pw}';
  create role zoon_trust_anchor_admin_login login inherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls password '${trust_pw}';
  grant zoon_component_reader to zoon_component_reader_login;
  grant zoon_component_writer to zoon_component_writer_login;
  grant zoon_trust_anchor_admin to zoon_trust_anchor_admin_login;
  alter role zoon_component_reader_login set default_transaction_read_only = on;
"

# Seed two isolated DEVELOPER_COMPANY organizations with valid active primary owners + DEVELOPER_OWNER roles
"${psql_cmd[@]}" --command "
do \$\$
declare
  v_org_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_org_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_dev_a_auth uuid := '11111111-1111-4111-8111-111111111111';
  v_dev_a_user uuid := '11111111-1111-4111-8111-111111111112';
  v_dev_b_auth uuid := '22222222-2222-4222-8222-222222222221';
  v_dev_b_user uuid := '22222222-2222-4222-8222-222222222222';
  v_plat_auth  uuid := '33333333-3333-4333-8333-333333333331';
  v_plat_user  uuid := '33333333-3333-4333-8333-333333333332';
  v_owner_role_a uuid;
  v_owner_role_b uuid;
  v_role_a uuid;
  v_role_b uuid;
  v_mem_a uuid;
  v_mem_b uuid;
  v_plat_role_id uuid;
begin
  insert into auth.users(id, email, email_confirmed_at) values
    (v_dev_a_auth, 'deva@example.test', now()),
    (v_dev_b_auth, 'devb@example.test', now()),
    (v_plat_auth,  'plat@example.test', now());
  insert into identity.users(id, status) values
    (v_dev_a_user, 'ACTIVE'), (v_dev_b_user, 'ACTIVE'), (v_plat_user, 'ACTIVE');
  insert into identity.auth_identities(user_id, provider, issuer, provider_subject, auth_user_id, provider_email, email_verified) values
    (v_dev_a_user, 'supabase', 'test', v_dev_a_auth::text, v_dev_a_auth, 'deva@example.test', true),
    (v_dev_b_user, 'supabase', 'test', v_dev_b_auth::text, v_dev_b_auth, 'devb@example.test', true),
    (v_plat_user,  'supabase', 'test', v_plat_auth::text,  v_plat_auth,  'plat@example.test', true);
  insert into identity.organizations(id, slug, name, organization_type, status) values
    (v_org_a, 'org-a-int', 'Org A', 'DEVELOPER_COMPANY', 'ACTIVE'),
    (v_org_b, 'org-b-int', 'Org B', 'DEVELOPER_COMPANY', 'ACTIVE');
  insert into identity.organization_memberships(organization_id, user_id, status, joined_at)
    values (v_org_a, v_dev_a_user, 'ACTIVE', now()) returning id into v_mem_a;
  insert into identity.organization_memberships(organization_id, user_id, status, joined_at)
    values (v_org_b, v_dev_b_user, 'ACTIVE', now()) returning id into v_mem_b;
  insert into identity.organization_ownerships(organization_id, user_id, is_primary, started_at, ended_at) values
    (v_org_a, v_dev_a_user, true, now(), null),
    (v_org_b, v_dev_b_user, true, now(), null);
  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_a, 'DEVELOPER_OWNER', 'Developer Owner', true) returning id into v_owner_role_a;
  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_b, 'DEVELOPER_OWNER', 'Developer Owner', true) returning id into v_owner_role_b;
  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_a, 'DEV_MANAGER', 'Dev Manager', true) returning id into v_role_a;
  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_b, 'DEV_MANAGER', 'Dev Manager', true) returning id into v_role_b;
  insert into identity.role_permissions(organization_id, role_id, permission_id, permission_scope)
    select v_org_a, v_role_a, id, 'ORGANIZATION' from identity.permission_catalog
    where permission_key in ('developer.components.manage','developer.components.validate','developer.components.deprecate','developer.components.resolve');
  insert into identity.role_permissions(organization_id, role_id, permission_id, permission_scope)
    select v_org_b, v_role_b, id, 'ORGANIZATION' from identity.permission_catalog
    where permission_key in ('developer.components.manage','developer.components.validate','developer.components.deprecate','developer.components.resolve');
  insert into identity.membership_role_assignments(membership_id, organization_id, role_id) values
    (v_mem_a, v_org_a, v_owner_role_a),
    (v_mem_b, v_org_b, v_owner_role_b),
    (v_mem_a, v_org_a, v_role_a),
    (v_mem_b, v_org_b, v_role_b);
  select id into v_plat_role_id from identity.platform_roles where role_key = 'PLATFORM_SECURITY_ADMIN';
  insert into identity.platform_role_permissions(role_id, permission_id, permission_scope)
    select v_plat_role_id, id, 'PLATFORM' from identity.permission_catalog
    where permission_key in ('platform.components.sign','platform.components.publish','platform.components.revoke','platform.components.retire','platform.components.resolve','platform.trust_anchors.manage')
    on conflict do nothing;
  insert into identity.platform_role_assignments(user_id, role_id) values (v_plat_user, v_plat_role_id);
end \$\$;
"

# Build role-specific URLs sharing host/port/db from ZOON_TEST_DATABASE_URL
db_base="$(echo "$ZOON_TEST_DATABASE_URL" | sed -E 's#postgresql://[^@]+@#postgresql://#')"
export ZOON_TEST_COMPONENT_READER_URL="${db_base/postgresql:\/\//postgresql:\/\/zoon_component_reader_login:${reader_pw}@}"
export ZOON_TEST_COMPONENT_WRITER_URL="${db_base/postgresql:\/\//postgresql:\/\/zoon_component_writer_login:${writer_pw}@}"
export ZOON_TEST_TRUST_ANCHOR_ADMIN_URL="${db_base/postgresql:\/\//postgresql:\/\/zoon_trust_anchor_admin_login:${trust_pw}@}"
export ZOON_TEST_LOCAL_PASSPHRASE="$(openssl rand -hex 24)"

npx tsx "$repo_root/tests/database/p3-3-component-registry-integration.ts"
