-- ZOON B1: dedicated platform user-directory read boundary.
-- A separate LOGIN principal is provisioned out-of-band and receives this NOLOGIN role.
-- This role is not the identity resolver and is never granted to browser-facing clients.

begin;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'zoon_org_directory_reader') then
    create role zoon_org_directory_reader
      nologin inherit nosuperuser nocreatedb
      nocreaterole noreplication nobypassrls;
  end if;
end
$$;

comment on role zoon_org_directory_reader is
  'ZOON Mother Core directory read capability. Separate out-of-band LOGIN principal; active users and display names only.';

grant usage on schema identity to zoon_org_directory_reader;
grant usage on schema auth to zoon_org_directory_reader;
grant execute on function auth.uid() to zoon_org_directory_reader;

revoke all privileges on identity.users, identity.user_profiles
  from zoon_org_directory_reader;

grant select (id, status)
  on identity.users to zoon_org_directory_reader;
grant select (user_id, display_name)
  on identity.user_profiles to zoon_org_directory_reader;

create or replace function identity.can_read_platform_user_directory()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, identity, auth
as $$
  select exists (
    select 1
    from identity.auth_identities ai
    join identity.users actor on actor.id = ai.user_id
    join identity.platform_role_assignments pra on pra.user_id = actor.id
    join identity.platform_roles pr on pr.id = pra.role_id
    join identity.platform_role_permissions prp on prp.role_id = pr.id
    join identity.permission_catalog pc
      on pc.id = prp.permission_id
     and pc.scope = prp.permission_scope
    where ai.auth_user_id = auth.uid()
      and actor.status = 'ACTIVE'
      and pra.revoked_at is null
      and (pra.expires_at is null or pra.expires_at > now())
      and pr.role_key in ('PLATFORM_OWNER', 'PLATFORM_ADMIN')
      and pc.scope = 'PLATFORM'
      and pc.permission_key in (
        'platform.organizations.manage',
        'platform.users.read'
      )
    group by actor.id
    having count(distinct pc.permission_key) = 2
  );
$$;

alter function identity.can_read_platform_user_directory() owner to postgres;
revoke all on function identity.can_read_platform_user_directory()
  from public, anon, authenticated, service_role;
grant execute on function identity.can_read_platform_user_directory()
  to zoon_org_directory_reader;

alter table identity.users enable row level security;
alter table identity.user_profiles enable row level security;

drop policy if exists zoon_org_directory_reader_select
  on identity.users;
create policy zoon_org_directory_reader_select
  on identity.users
  for select to zoon_org_directory_reader
  using (
    status = 'ACTIVE'
    and identity.can_read_platform_user_directory()
  );

drop policy if exists zoon_org_directory_reader_select
  on identity.user_profiles;
create policy zoon_org_directory_reader_select
  on identity.user_profiles
  for select to zoon_org_directory_reader
  using (
    identity.can_read_platform_user_directory()
    and exists (
      select 1
      from identity.users u
      where u.id = user_profiles.user_id
        and u.status = 'ACTIVE'
    )
  );

commit;
