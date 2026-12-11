-- CI-only transaction/invariant harness for the B1 organization writer design.
-- Disposable PostgreSQL 17 only. NOT a Supabase migration; never apply remotely.
\set ON_ERROR_STOP on

drop schema if exists identity cascade;
drop schema if exists governance cascade;
drop schema if exists internal cascade;
drop schema if exists auth cascade;
create schema identity;
create schema governance;
create schema internal;
create schema auth;

create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create table identity.users (
  id uuid primary key,
  status text not null check (status in ('ACTIVE','SUSPENDED','DEACTIVATED','PENDING_DELETION'))
);
create table identity.auth_identities (
  user_id uuid not null references identity.users(id),
  auth_user_id uuid unique
);
create table identity.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  organization_type text not null check (organization_type in ('FREELANCER','DEVELOPER_COMPANY','CUSTOMER','PLATFORM')),
  status text not null check (status in ('ACTIVE','SUSPENDED','CLOSED')),
  created_by uuid references identity.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table identity.organization_roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references identity.organizations(id) on delete cascade,
  role_key text not null,
  name text not null,
  description text,
  is_system boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, role_key),
  unique (id, organization_id)
);
create table identity.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references identity.organizations(id) on delete cascade,
  user_id uuid not null references identity.users(id),
  status text not null check (status in ('INVITED','ACTIVE','SUSPENDED','LEFT','REVOKED')),
  joined_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, organization_id)
);
create unique index uq_current_org_membership
  on identity.organization_memberships(organization_id,user_id)
  where status in ('INVITED','ACTIVE','SUSPENDED') and ended_at is null;
create table identity.organization_ownerships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references identity.organizations(id) on delete cascade,
  user_id uuid not null references identity.users(id),
  is_primary boolean not null default false,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index uq_active_primary_owner on identity.organization_ownerships(organization_id)
  where is_primary and ended_at is null;
create table identity.membership_role_assignments (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null,
  organization_id uuid not null,
  role_id uuid not null,
  assigned_by uuid references identity.users(id),
  assigned_at timestamptz not null default now(),
  revoked_at timestamptz,
  foreign key (membership_id,organization_id)
    references identity.organization_memberships(id,organization_id) on delete cascade,
  foreign key (role_id,organization_id)
    references identity.organization_roles(id,organization_id) on delete cascade
);
create unique index uq_active_membership_role
  on identity.membership_role_assignments(membership_id,role_id) where revoked_at is null;
create table identity.permission_catalog (
  id uuid primary key default gen_random_uuid(),
  permission_key text not null unique,
  scope text not null check (scope in ('PLATFORM','ORGANIZATION','PROJECT','TENANT')),
  description text,
  created_at timestamptz not null default now()
);
create table identity.role_permissions (
  organization_id uuid not null,
  role_id uuid not null,
  permission_id uuid not null references identity.permission_catalog(id),
  permission_scope text not null check (permission_scope='ORGANIZATION'),
  created_at timestamptz not null default now(),
  primary key(role_id,permission_id),
  foreign key(role_id,organization_id)
    references identity.organization_roles(id,organization_id) on delete cascade
);
create table governance.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references identity.users(id),
  target_user_id uuid references identity.users(id),
  organization_id uuid references identity.organizations(id),
  event_key text not null,
  outcome text not null check (outcome in ('SUCCESS','FAILURE')),
  correlation_id text not null,
  occurred_at timestamptz not null default now()
);
create table internal.idempotency_receipts (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references identity.users(id),
  operation_key text not null,
  idempotency_key text not null,
  request_hash text not null,
  organization_id uuid references identity.organizations(id),
  created_at timestamptz not null default now(),
  unique(actor_user_id,operation_key,idempotency_key)
);

insert into identity.users(id,status) values
 ('00000000-0000-4000-8000-000000000001','ACTIVE'),
 ('00000000-0000-4000-8000-000000000002','ACTIVE'),
 ('00000000-0000-4000-8000-000000000003','SUSPENDED');
insert into identity.auth_identities(user_id,auth_user_id) values
 ('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003');
insert into identity.permission_catalog(permission_key,scope) values
 ('developer.organization.manage','ORGANIZATION'),
 ('developer.members.manage','ORGANIZATION'),
 ('developer.artifacts.read','ORGANIZATION'),
 ('developer.releases.read','ORGANIZATION');

-- Enforce the owner + membership + owner-role invariant at transaction commit.
create function identity.assert_organization_owner_invariant() returns trigger
language plpgsql as $$
declare v_org uuid;
  v_owner uuid;
  v_membership uuid;
  v_owner_role uuid;
  v_count integer;
begin
  if tg_table_name = 'organizations' then
    v_org := coalesce(new.id, old.id);
  else
    v_org := coalesce(new.organization_id, old.organization_id);
  end if;
  if not exists (select 1 from identity.organizations where id=v_org) then
    return null;
  end if;
  select count(*), (array_agg(user_id))[1] into v_count, v_owner
    from identity.organization_ownerships
   where organization_id=v_org and is_primary and ended_at is null;
  if v_count <> 1 then
    raise exception 'ORG_PRIMARY_OWNER_INVARIANT';
  end if;
  select id into v_membership from identity.organization_memberships
   where organization_id=v_org and user_id=v_owner and status='ACTIVE' and ended_at is null;
  if v_membership is null then raise exception 'ORG_OWNER_MEMBERSHIP_INVARIANT'; end if;
  select id into v_owner_role from identity.organization_roles
   where organization_id=v_org
     and role_key in ('FREELANCER_OWNER','DEVELOPER_OWNER');
  if v_owner_role is null then raise exception 'ORG_OWNER_ROLE_TEMPLATE_INVARIANT'; end if;
  if not exists (
    select 1 from identity.membership_role_assignments
     where membership_id=v_membership and organization_id=v_org
       and role_id=v_owner_role and revoked_at is null
  ) then raise exception 'ORG_OWNER_ROLE_ASSIGNMENT_INVARIANT'; end if;
  return null;
end $$;
create constraint trigger organizations_owner_invariant
  after insert or update on identity.organizations
  deferrable initially deferred for each row
  execute function identity.assert_organization_owner_invariant();
create constraint trigger ownership_owner_invariant
  after insert or update or delete on identity.organization_ownerships
  deferrable initially deferred for each row
  execute function identity.assert_organization_owner_invariant();
create constraint trigger membership_owner_invariant
  after insert or update or delete on identity.organization_memberships
  deferrable initially deferred for each row
  execute function identity.assert_organization_owner_invariant();
create constraint trigger assignment_owner_invariant
  after insert or update or delete on identity.membership_role_assignments
  deferrable initially deferred for each row
  execute function identity.assert_organization_owner_invariant();

create function identity.test_create_organization(
  p_owner_auth uuid, p_type text, p_name text, p_slug_base text,
  p_key text, p_hash text, p_fail_at text default null
) returns uuid language plpgsql as $$
declare v_actor uuid;
  v_owner uuid;
  v_org uuid;
  v_membership uuid;
  v_role uuid;
  v_permission record;
  v_slug text;
  v_role_key text;
  v_roles text[];
  v_existing_hash text;
begin
  select u.id into v_actor
    from identity.auth_identities ai join identity.users u on u.id=ai.user_id
   where ai.auth_user_id=auth.uid() and u.status='ACTIVE';
  if v_actor is null then raise exception 'PLATFORM_ACTOR_UNAVAILABLE'; end if;
  select u.id into v_owner
    from identity.auth_identities ai join identity.users u on u.id=ai.user_id
   where ai.auth_user_id=p_owner_auth and u.status='ACTIVE';
  if v_owner is null then raise exception 'INITIAL_OWNER_NOT_ACTIVE'; end if;
  if p_type not in ('FREELANCER','DEVELOPER_COMPANY') then raise exception 'INVALID_ORGANIZATION_TYPE'; end if;
  -- Serialize identical actor/operation/key requests before checking the receipt.
  perform pg_advisory_xact_lock(hashtextextended(v_actor::text || ':platform.organizations.create:' || p_key, 0));

  select organization_id,request_hash into v_org,v_existing_hash
    from internal.idempotency_receipts
   where actor_user_id=v_actor and operation_key='platform.organizations.create' and idempotency_key=p_key
   for update;
  if found then
    if v_existing_hash <> p_hash then
      raise exception 'IDEMPOTENCY_KEY_REUSED';
    end if;
    return v_org;
  end if;

  v_slug := p_slug_base || '-' || left(md5(p_key),8);
  insert into identity.organizations(slug,name,organization_type,status,created_by)
  values(v_slug,p_name,p_type,'ACTIVE',v_actor) returning id into v_org;
  if p_fail_at='organization' then raise exception 'INJECTED_FAILURE_ORGANIZATION'; end if;

  v_roles := case when p_type='FREELANCER'
    then array['FREELANCER_OWNER']
    else array['DEVELOPER_OWNER','DEVELOPER_ADMIN','DEVELOPER_ENGINEER','DEVELOPER_PUBLISHER','DEVELOPER_AUDITOR'] end;
  foreach v_role_key in array v_roles loop
    insert into identity.organization_roles(organization_id,role_key,name)
    values(v_org,v_role_key,replace(v_role_key,'_',' ')) returning id into v_role;
    if v_role_key in ('FREELANCER_OWNER','DEVELOPER_OWNER','DEVELOPER_ADMIN') then
      for v_permission in
        select id from identity.permission_catalog
         where permission_key in ('developer.organization.manage','developer.members.manage','developer.artifacts.read','developer.releases.read')
      loop
        if v_role_key in ('FREELANCER_OWNER','DEVELOPER_OWNER','DEVELOPER_ADMIN')
          or v_permission.id is not null then
          insert into identity.role_permissions(organization_id,role_id,permission_id,permission_scope)
          values(v_org,v_role,v_permission.id,'ORGANIZATION');
        end if;
      end loop;
    elsif v_role_key in ('DEVELOPER_ENGINEER','DEVELOPER_PUBLISHER','DEVELOPER_AUDITOR') then
      for v_permission in
        select id from identity.permission_catalog
         where permission_key in (
           case when v_role_key='DEVELOPER_ENGINEER' then 'developer.artifacts.read'
                else 'developer.artifacts.read' end,
           case when v_role_key in ('DEVELOPER_PUBLISHER','DEVELOPER_AUDITOR') then 'developer.releases.read'
                else 'developer.artifacts.read' end
         )
      loop
        insert into identity.role_permissions(organization_id,role_id,permission_id,permission_scope)
        values(v_org,v_role,v_permission.id,'ORGANIZATION')
        on conflict do nothing;
      end loop;
    end if;
  end loop;
  if p_fail_at='roles' then raise exception 'INJECTED_FAILURE_ROLES'; end if;

  insert into identity.organization_memberships(organization_id,user_id,status,joined_at)
  values(v_org,v_owner,'ACTIVE',now()) returning id into v_membership;
  if p_fail_at='membership' then raise exception 'INJECTED_FAILURE_MEMBERSHIP'; end if;
  insert into identity.organization_ownerships(organization_id,user_id,is_primary,started_at)
  values(v_org,v_owner,true,now());
  if p_fail_at='ownership' then raise exception 'INJECTED_FAILURE_OWNERSHIP'; end if;

  select id into v_role from identity.organization_roles
   where organization_id=v_org and role_key=case when p_type='FREELANCER' then 'FREELANCER_OWNER' else 'DEVELOPER_OWNER' end;
  insert into identity.membership_role_assignments(membership_id,organization_id,role_id,assigned_by)
  values(v_membership,v_org,v_role,v_actor);
  if p_fail_at='assignment' then raise exception 'INJECTED_FAILURE_ASSIGNMENT'; end if;

  insert into governance.audit_events(actor_user_id,target_user_id,organization_id,event_key,outcome,correlation_id)
  values(v_actor,v_owner,v_org,'platform.organization.created','SUCCESS',p_key);
  if p_fail_at='audit' then raise exception 'INJECTED_FAILURE_AUDIT'; end if;
  insert into internal.idempotency_receipts(actor_user_id,operation_key,idempotency_key,request_hash,organization_id)
  values(v_actor,'platform.organizations.create',p_key,p_hash,v_org);
  if p_fail_at='receipt' then raise exception 'INJECTED_FAILURE_RECEIPT'; end if;
  return v_org;
end $$;

-- Successful freelancer organization: one owner, one membership, one role.
begin;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select identity.test_create_organization(
 '10000000-0000-4000-8000-000000000002','FREELANCER','Freelancer One','freelancer','key-success-00000001',
 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
) as created_org \gset
commit;
do $$ begin
  if (select count(*) from identity.organizations where slug like 'freelancer-%') <> 1 then
    raise exception 'successful organization missing';
  end if;
end $$;

-- Developer company receives the five exact role templates and the proposed matrix.
begin;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select identity.test_create_organization(
 '10000000-0000-4000-8000-000000000002','DEVELOPER_COMPANY','Developer Co','developer-co',
 'key-company-success-0001',repeat('f',64)
);
commit;
do $$ declare v_org uuid;
begin
  select id into v_org from identity.organizations
   where slug='developer-co-'||left(md5('key-company-success-0001'),8);
  if v_org is null then raise exception 'developer company missing'; end if;
  if (select count(*) from identity.organization_roles where organization_id=v_org) <> 5 then
    raise exception 'developer company must have five role templates';
  end if;
  if (select count(*) from identity.role_permissions rp join identity.organization_roles r on r.id=rp.role_id
      where r.organization_id=v_org and r.role_key='DEVELOPER_ENGINEER') <> 1 then
    raise exception 'engineer permission matrix mismatch';
  end if;
  if (select count(*) from identity.role_permissions rp join identity.organization_roles r on r.id=rp.role_id
      where r.organization_id=v_org and r.role_key in ('DEVELOPER_PUBLISHER','DEVELOPER_AUDITOR')) <> 4 then
    raise exception 'publisher/auditor permission matrix mismatch';
  end if;
  if (select count(*) from identity.role_permissions rp join identity.organization_roles r on r.id=rp.role_id
      where r.organization_id=v_org and r.role_key in ('DEVELOPER_OWNER','DEVELOPER_ADMIN')) <> 8 then
    raise exception 'owner/admin permission matrix mismatch';
  end if;
end $$;

-- Same idempotency key and same semantic hash returns the original result.
begin;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select identity.test_create_organization(
 '10000000-0000-4000-8000-000000000002','FREELANCER','Freelancer One','freelancer','key-success-00000001',
 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
);
commit;
do $$ begin
  if (select count(*) from identity.organizations where slug like 'freelancer-%') <> 1 then
    raise exception 'idempotent retry created a duplicate organization';
  end if;
end $$;

-- Distinct requests with the same slug base receive distinct collision-resistant suffixes.
begin;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select identity.test_create_organization(
 '10000000-0000-4000-8000-000000000002','FREELANCER','Freelancer Two','freelancer','key-slug-collision-0000001',
 repeat('e',64)
);
commit;
do $$ begin
  if (select count(distinct slug) from identity.organizations where slug like 'freelancer-%') <> 2 then
    raise exception 'slug base collision did not produce distinct slugs';
  end if;
end $$;

-- Same key with a different semantic hash is rejected.
do $$ begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
  begin
    perform identity.test_create_organization(
     '10000000-0000-4000-8000-000000000002','FREELANCER','Changed','freelancer','key-success-00000001',
     'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
    );
    raise exception 'different hash unexpectedly accepted';
  exception when others then
    if sqlerrm <> 'IDEMPOTENCY_KEY_REUSED' then raise; end if;
  end;
end $$;

-- Failure at each transactional stage leaves no partial organization/audit/receipt.
do $$
declare v_stage text;
  v_before integer;
begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
  foreach v_stage in array array['organization','roles','membership','ownership','assignment','audit','receipt'] loop
    select count(*) into v_before from identity.organizations;
    begin
      perform identity.test_create_organization(
       '10000000-0000-4000-8000-000000000002','DEVELOPER_COMPANY','Rollback Test','rollback',
       'key-fail-'||v_stage||'0000000001',repeat('c',64),v_stage
      );
    exception when others then
      if position('INJECTED_FAILURE_' in sqlerrm)=0 then raise; end if;
    end;
    if (select count(*) from identity.organizations) <> v_before then
      raise exception 'organization not rolled back at stage %',v_stage;
    end if;
    if exists(select 1 from governance.audit_events where correlation_id='key-fail-'||v_stage||'0000000001')
       or exists(select 1 from internal.idempotency_receipts where idempotency_key='key-fail-'||v_stage||'0000000001') then
      raise exception 'audit or receipt escaped rollback at stage %',v_stage;
    end if;
  end loop;
end $$;

-- Inactive owner mapping is rejected.
do $$ begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
  begin
    perform identity.test_create_organization(
     '10000000-0000-4000-8000-000000000003','FREELANCER','Bad Owner','bad-owner','key-bad-owner-00000001',
     repeat('d',64)
    );
    raise exception 'inactive owner unexpectedly accepted';
  exception when others then
    if sqlerrm <> 'INITIAL_OWNER_NOT_ACTIVE' then raise; end if;
  end;
end $$;

-- Deferred invariant rejects an organization committed without its complete owner graph.
do $$ begin
  begin
    insert into identity.organizations(slug,name,organization_type,status,created_by)
    values('broken-owner','Broken','FREELANCER','ACTIVE','00000000-0000-4000-8000-000000000001');
    set constraints all immediate;
    raise exception 'incomplete owner graph unexpectedly passed';
  exception when others then
    if position('ORG_PRIMARY_OWNER_INVARIANT' in sqlerrm)=0 then raise; end if;
  end;
end $$;

-- Append-only audit behavior is modeled by a trigger; application writer has INSERT only.
create function governance.reject_audit_mutation() returns trigger language plpgsql as $$
begin raise exception 'AUDIT_EVENTS_APPEND_ONLY'; end $$;
create trigger audit_events_immutable before update or delete on governance.audit_events
for each row execute function governance.reject_audit_mutation();
do $$ begin
  begin
    update governance.audit_events set event_key='tampered';
    raise exception 'audit update unexpectedly succeeded';
  exception when others then
    if sqlerrm <> 'AUDIT_EVENTS_APPEND_ONLY' then raise; end if;
  end;
end $$;

\echo 'B1 organization transaction fixture: PASS'
