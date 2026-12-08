-- ZOON 006: Least-privilege, subject-bound read boundary for the server-side identity resolver.
--
-- IMPORTANT:
-- - This migration is prepared for the independent ZOON project; it does not create a LOGIN principal.
-- - It creates only a NOLOGIN group role. A dedicated LOGIN principal must be provisioned
--   out-of-band, granted membership in this role, and stored in the deployment secret manager.
-- - The server must set request.jwt.claim.sub transaction-locally from the Auth subject
--   returned by verified ZOON Auth. Never accept this value from request input.
-- - RLS policies bind every user-specific row to auth.uid(); fixed repository SQL adds
--   the same subject predicate as defense in depth.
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
  'ZOON server-side identity resolver: SELECT-only column allowlist with subject-bound RLS; not a browser or customer role.';

revoke all on schema identity from zoon_identity_reader;
grant usage on schema identity to zoon_identity_reader;
grant usage on schema auth to zoon_identity_reader;
grant execute on function auth.uid() to zoon_identity_reader;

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

-- Subject-bound RLS: the repository sets request.jwt.claim.sub inside the
-- same transaction as the SELECT, using only the already verified Auth subject.
create policy zoon_identity_reader_select
  on identity.auth_identities
  for select to zoon_identity_reader
  using (
    auth_user_id = (select auth.uid())
  );

create policy zoon_identity_reader_select
  on identity.users
  for select to zoon_identity_reader
  using (
    id = (
      select ai.user_id
      from identity.auth_identities as ai
      where ai.auth_user_id = (select auth.uid())
    )
  );

create policy zoon_identity_reader_select
  on identity.platform_role_assignments
  for select to zoon_identity_reader
  using (
    user_id = (
      select ai.user_id
      from identity.auth_identities as ai
      where ai.auth_user_id = (select auth.uid())
    )
  );

create policy zoon_identity_reader_select
  on identity.platform_roles
  for select to zoon_identity_reader
  using (
    exists (
      select 1
      from identity.platform_role_assignments as pra
      inner join identity.auth_identities as ai
        on ai.user_id = pra.user_id
      where ai.auth_user_id = (select auth.uid())
        and pra.role_id = platform_roles.id
        and pra.revoked_at is null
        and (pra.expires_at is null or pra.expires_at > now())
    )
  );

create policy zoon_identity_reader_select
  on identity.platform_role_permissions
  for select to zoon_identity_reader
  using (
    exists (
      select 1
      from identity.platform_role_assignments as pra
      inner join identity.auth_identities as ai
        on ai.user_id = pra.user_id
      where ai.auth_user_id = (select auth.uid())
        and pra.role_id = platform_role_permissions.role_id
        and pra.revoked_at is null
        and (pra.expires_at is null or pra.expires_at > now())
    )
  );

create policy zoon_identity_reader_select
  on identity.permission_catalog
  for select to zoon_identity_reader
  using (
    exists (
      select 1
      from identity.platform_role_permissions as prp
      inner join identity.platform_role_assignments as pra
        on pra.role_id = prp.role_id
      inner join identity.auth_identities as ai
        on ai.user_id = pra.user_id
      where ai.auth_user_id = (select auth.uid())
        and prp.permission_id = permission_catalog.id
        and prp.permission_scope = 'PLATFORM'
        and pra.revoked_at is null
        and (pra.expires_at is null or pra.expires_at > now())
    )
  );

commit;
