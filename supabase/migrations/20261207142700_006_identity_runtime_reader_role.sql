-- ZOON 006: Least-privilege read boundary for the server-side identity resolver.
--
-- IMPORTANT:
-- - This file is prepared for review and is NOT applied automatically by this commit.
-- - It creates only a NOLOGIN group role. The LOGIN principal and its password
--   must be provisioned out-of-band and stored directly in the deployment secret manager.
-- - The shared reader role is NOT per-user row isolation. See the DB-03A threat model.
-- - Do not grant this role to browser, desktop, worker, connector, or customer principals.

begin;

create role zoon_identity_reader
  nologin
  inherit
  nosuperuser
  nocreatedb
  nocreaterole
  noreplication
  nobypassrls;

comment on role zoon_identity_reader is
  'ZOON server-side identity resolver: SELECT-only access to the explicitly allowlisted identity columns; not a per-user RLS boundary.';

revoke all on schema identity from zoon_identity_reader;
grant usage on schema identity to zoon_identity_reader;

-- Remove any table-level access before granting the exact column allowlist.
revoke all privileges on all tables in schema identity from zoon_identity_reader;

grant select (auth_user_id, user_id)
  on identity.auth_identities to zoon_identity_reader;

grant select (id, status)
  on identity.users to zoon_identity_reader;

grant select (user_id, role_id, expires_at, revoked_at)
  on identity.platform_role_assignments to zoon_identity_reader;

grant select (id, role_key)
  on identity.platform_roles to zoon_identity_reader;

grant select (role_id, permission_id, permission_scope)
  on identity.platform_role_permissions to zoon_identity_reader;

grant select (id, permission_key, scope)
  on identity.permission_catalog to zoon_identity_reader;

-- RLS is already enabled on all identity tables. These policies allow the
-- dedicated reader role to pass RLS only on the six approved tables.
-- They intentionally do not claim per-user row isolation: this is a shared
-- backend credential and subject binding is enforced by fixed repository SQL.
create policy zoon_identity_reader_select
  on identity.auth_identities
  for select to zoon_identity_reader
  using (true);

create policy zoon_identity_reader_select
  on identity.users
  for select to zoon_identity_reader
  using (true);

create policy zoon_identity_reader_select
  on identity.platform_role_assignments
  for select to zoon_identity_reader
  using (true);

create policy zoon_identity_reader_select
  on identity.platform_roles
  for select to zoon_identity_reader
  using (true);

create policy zoon_identity_reader_select
  on identity.platform_role_permissions
  for select to zoon_identity_reader
  using (true);

create policy zoon_identity_reader_select
  on identity.permission_catalog
  for select to zoon_identity_reader
  using (true);

commit;
