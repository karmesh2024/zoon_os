-- Disposable PostgreSQL 17 integration harness for the B1 directory RLS design.
-- This file is CI-only test setup. It is NOT a Supabase migration and must never
-- be applied to the live Zoon database.
\set ON_ERROR_STOP on

drop schema if exists identity cascade;
drop schema if exists auth cascade;
drop role if exists zoon_org_directory_reader_login;
drop role if exists zoon_org_directory_reader;

create role zoon_org_directory_reader nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role zoon_org_directory_reader_login login nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant zoon_org_directory_reader to zoon_org_directory_reader_login;

create schema auth;
create schema identity;

create function auth.uid() returns uuid
language sql stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create table identity.users (
  id uuid primary key,
  status text not null check (status in ('ACTIVE','SUSPENDED','DEACTIVATED','PENDING_DELETION'))
);
create table identity.user_profiles (
  user_id uuid primary key references identity.users(id),
  display_name text,
  avatar_storage_path text,
  locale text
);
create table identity.auth_identities (
  auth_user_id uuid unique,
  user_id uuid not null references identity.users(id)
);
create table identity.platform_role_assignments (
  user_id uuid not null,
  role_id uuid not null,
  revoked_at timestamptz,
  expires_at timestamptz
);
create table identity.platform_role_permissions (
  role_id uuid not null,
  permission_id uuid not null,
  permission_scope text not null
);
create table identity.permission_catalog (
  id uuid primary key,
  permission_key text not null unique,
  scope text not null check (scope in ('PLATFORM','ORGANIZATION','PROJECT','TENANT'))
);

insert into identity.users(id,status) values
 ('00000000-0000-4000-8000-000000000001','ACTIVE'),
 ('00000000-0000-4000-8000-000000000002','ACTIVE'),
 ('00000000-0000-4000-8000-000000000003','ACTIVE'),
 ('00000000-0000-4000-8000-000000000004','ACTIVE'),
 ('00000000-0000-4000-8000-000000000005','ACTIVE'),
 ('00000000-0000-4000-8000-000000000006','ACTIVE'),
 ('00000000-0000-4000-8000-000000000007','SUSPENDED');
insert into identity.user_profiles(user_id,display_name,avatar_storage_path,locale) values
 ('00000000-0000-4000-8000-000000000001','Authorized operator','private/avatar-1','ar'),
 ('00000000-0000-4000-8000-000000000007','Suspended profile','private/avatar-7','en');
insert into identity.auth_identities(auth_user_id,user_id) values
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000004'),
 ('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005'),
 ('10000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000006');

insert into identity.permission_catalog(id,permission_key,scope) values
 ('20000000-0000-4000-8000-000000000001','platform.organizations.manage','PLATFORM'),
 ('20000000-0000-4000-8000-000000000002','platform.users.read','PLATFORM');

insert into identity.platform_role_assignments(user_id,role_id,revoked_at,expires_at) values
 ('00000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',null,null),
 ('00000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002',null,null),
 ('00000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000003',null,null),
 ('00000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000004',null,null),
 ('00000000-0000-4000-8000-000000000005','30000000-0000-4000-8000-000000000005',now(),null),
 ('00000000-0000-4000-8000-000000000006','30000000-0000-4000-8000-000000000006',null,now() - interval '1 minute');

insert into identity.platform_role_permissions(role_id,permission_id,permission_scope) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','PLATFORM'),
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','PLATFORM'),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','PLATFORM'),
 ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','PLATFORM'),
 ('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','ORGANIZATION'),
 ('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','ORGANIZATION'),
 ('30000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000001','PLATFORM'),
 ('30000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000002','PLATFORM'),
 ('30000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000001','PLATFORM'),
 ('30000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000002','PLATFORM');

alter table identity.users enable row level security;
alter table identity.user_profiles enable row level security;
alter table identity.auth_identities enable row level security;
alter table identity.platform_role_assignments enable row level security;
alter table identity.platform_role_permissions enable row level security;
alter table identity.permission_catalog enable row level security;

-- Subject-scoped authorization graph policies. The dependency is acyclic:
-- auth_identities -> assignments -> role_permissions -> permission_catalog.
create policy directory_actor_identity on identity.auth_identities
for select to zoon_org_directory_reader
using (auth_user_id = auth.uid());

create policy directory_actor_assignments on identity.platform_role_assignments
for select to zoon_org_directory_reader
using (exists (
  select 1 from identity.auth_identities ai
  where ai.auth_user_id = auth.uid() and ai.user_id = platform_role_assignments.user_id
));

create policy directory_actor_role_permissions on identity.platform_role_permissions
for select to zoon_org_directory_reader
using (exists (
  select 1
  from identity.platform_role_assignments pra
  join identity.auth_identities ai on ai.user_id = pra.user_id
  where ai.auth_user_id = auth.uid()
    and pra.role_id = platform_role_permissions.role_id
    and pra.revoked_at is null
    and (pra.expires_at is null or pra.expires_at > now())
));

create policy directory_actor_permission_catalog on identity.permission_catalog
for select to zoon_org_directory_reader
using (exists (
  select 1
  from identity.platform_role_permissions prp
  join identity.platform_role_assignments pra on pra.role_id = prp.role_id
  join identity.auth_identities ai on ai.user_id = pra.user_id
  where ai.auth_user_id = auth.uid()
    and prp.permission_id = permission_catalog.id
    and prp.permission_scope = 'PLATFORM'
    and permission_catalog.scope = 'PLATFORM'
    and pra.revoked_at is null
    and (pra.expires_at is null or pra.expires_at > now())
));

-- The directory predicate is duplicated deliberately in both target policies:
-- no SECURITY DEFINER helper and no policy cycle back through users/profiles.
create policy directory_authorized_active_users on identity.users
for select to zoon_org_directory_reader
using (
  status = 'ACTIVE'
  and exists (
    select 1
    from identity.auth_identities ai
    join identity.platform_role_assignments pra on pra.user_id = ai.user_id
    join identity.platform_role_permissions prp on prp.role_id = pra.role_id
    join identity.permission_catalog pc
      on pc.id = prp.permission_id
     and pc.scope = prp.permission_scope
    where ai.auth_user_id = auth.uid()
      and pra.revoked_at is null
      and (pra.expires_at is null or pra.expires_at > now())
      and prp.permission_scope = 'PLATFORM'
      and pc.scope = 'PLATFORM'
      and pc.permission_key in ('platform.organizations.manage','platform.users.read')
    group by ai.user_id
    having count(distinct pc.permission_key) = 2
  )
);

create policy directory_authorized_profiles on identity.user_profiles
for select to zoon_org_directory_reader
using (
  -- Profiles are visible only when their owning user is ACTIVE. This
  -- references the users policy in one direction only; users never query profiles.
  exists (
    select 1
    from identity.users u
    where u.id = user_profiles.user_id
      and u.status = 'ACTIVE'
  )
  and exists (
    select 1
    from identity.auth_identities ai
    join identity.platform_role_assignments pra on pra.user_id = ai.user_id
    join identity.platform_role_permissions prp on prp.role_id = pra.role_id
    join identity.permission_catalog pc
      on pc.id = prp.permission_id
     and pc.scope = prp.permission_scope
    where ai.auth_user_id = auth.uid()
      and pra.revoked_at is null
      and (pra.expires_at is null or pra.expires_at > now())
      and prp.permission_scope = 'PLATFORM'
      and pc.scope = 'PLATFORM'
      and pc.permission_key in ('platform.organizations.manage','platform.users.read')
    group by ai.user_id
    having count(distinct pc.permission_key) = 2
  )
);

grant usage on schema auth, identity to zoon_org_directory_reader;
grant execute on function auth.uid() to zoon_org_directory_reader;
grant select (auth_user_id,user_id) on identity.auth_identities to zoon_org_directory_reader;
grant select (user_id,role_id,revoked_at,expires_at) on identity.platform_role_assignments to zoon_org_directory_reader;
grant select (role_id,permission_id,permission_scope) on identity.platform_role_permissions to zoon_org_directory_reader;
grant select (id,permission_key,scope) on identity.permission_catalog to zoon_org_directory_reader;
grant select (id,status) on identity.users to zoon_org_directory_reader;
grant select (user_id,display_name) on identity.user_profiles to zoon_org_directory_reader;

-- Test as the LOGIN principal inheriting only the NOLOGIN capability role.
begin;
set local role zoon_org_directory_reader_login;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
declare row_count integer;
begin
  select count(*) into row_count
  from identity.users u
  left join identity.user_profiles p on p.user_id=u.id;
  if row_count <> 6 then
    raise exception 'authorized operator expected six ACTIVE users, got %', row_count;
  end if;
  if (select count(*) from identity.users where status='SUSPENDED') <> 0 then
    raise exception 'suspended users must not be visible';
  end if;
  if (select count(*) from identity.user_profiles where user_id='00000000-0000-4000-8000-000000000007') <> 0 then
    raise exception 'profile for suspended user unexpectedly visible';
  end if;
  if has_table_privilege(current_user,'identity.users','UPDATE')
     or has_table_privilege(current_user,'identity.users','DELETE')
     or has_table_privilege(current_user,'identity.users','INSERT') then
    raise exception 'directory role has unexpected write privilege';
  end if;
  if (select rolbypassrls from pg_roles where rolname=current_user) then
    raise exception 'directory login unexpectedly bypasses RLS';
  end if;
  begin
    perform avatar_storage_path from identity.user_profiles limit 1;
    raise exception 'directory role unexpectedly read avatar_storage_path';
  exception when insufficient_privilege then
    null;
  end;
end $$;
rollback;

-- Actor missing organizations.manage: zero rows.
begin;
set local role zoon_org_directory_reader_login;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
  if (select count(*) from identity.users) <> 0 then
    raise exception 'actor missing organizations.manage was authorized';
  end if;
  if (select count(*) from identity.user_profiles) <> 0 then
    raise exception 'profile rows leaked without organizations.manage';
  end if;
end $$;
rollback;

-- Actor missing users.read: zero rows.
begin;
set local role zoon_org_directory_reader_login;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
  if (select count(*) from identity.users) <> 0 then
    raise exception 'actor missing users.read was authorized';
  end if;
  if (select count(*) from identity.user_profiles) <> 0 then
    raise exception 'profile rows leaked without users.read';
  end if;
end $$;
rollback;

-- Same permission keys in ORGANIZATION scope must not authorize.
begin;
set local role zoon_org_directory_reader_login;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
do $$ begin
  if (select count(*) from identity.users) <> 0 then
    raise exception 'non-PLATFORM permissions authorized directory access';
  end if;
  if (select count(*) from identity.user_profiles) <> 0 then
    raise exception 'profile rows leaked for non-PLATFORM permissions';
  end if;
end $$;
rollback;

-- Revoked and expired assignments must not authorize.
begin;
set local role zoon_org_directory_reader_login;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',true);
do $$ begin
  if (select count(*) from identity.users) <> 0 then
    raise exception 'revoked assignment authorized directory access';
  end if;
  if (select count(*) from identity.user_profiles) <> 0 then
    raise exception 'profile rows leaked for revoked assignment';
  end if;
end $$;
rollback;

begin;
set local role zoon_org_directory_reader_login;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000006',true);
do $$ begin
  if (select count(*) from identity.users) <> 0 then
    raise exception 'expired assignment authorized directory access';
  end if;
  if (select count(*) from identity.user_profiles) <> 0 then
    raise exception 'profile rows leaked for expired assignment';
  end if;
end $$;
rollback;

-- Missing/empty subject must not authorize.
begin;
set local role zoon_org_directory_reader_login;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
  if (select count(*) from identity.users) <> 0 then
    raise exception 'empty subject authorized directory access';
  end if;
  if (select count(*) from identity.user_profiles) <> 0 then
    raise exception 'profile rows leaked with empty subject';
  end if;
end $$;
rollback;

-- A profile-less ACTIVE user remains visible with NULL display_name.
begin;
set local role zoon_org_directory_reader_login;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
  if not exists (
    select 1 from identity.users u
    left join identity.user_profiles p on p.user_id=u.id
    where u.id='00000000-0000-4000-8000-000000000002'
      and p.display_name is null
  ) then
    raise exception 'missing profile did not produce NULL display_name';
  end if;
end $$;
rollback;

reset role;
