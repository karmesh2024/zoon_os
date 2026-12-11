-- ZOON B1: atomic developer organization creation boundary.
-- Source migration only. It is NOT applied to the remote Supabase project by this commit.
-- The application receives EXECUTE on one SECURITY DEFINER function; it receives no
-- direct write grants on identity, governance, or internal tables.

begin;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'zoon_org_writer') then
    create role zoon_org_writer nologin inherit nosuperuser nocreatedb
      nocreaterole noreplication nobypassrls;
  end if;
end
$$;

comment on role zoon_org_writer is
  'ZOON B1 organization writer capability. LOGIN principal is provisioned out-of-band; application receives function EXECUTE only.';

insert into identity.permission_catalog(permission_key, scope, description)
values
  ('developer.organization.manage', 'ORGANIZATION', 'Manage own developer organization profile and settings'),
  ('developer.members.manage', 'ORGANIZATION', 'Manage memberships within the same organization'),
  ('developer.artifacts.read', 'ORGANIZATION', 'Read artifacts owned by the same organization'),
  ('developer.releases.read', 'ORGANIZATION', 'Read release records and evidence owned by the same organization')
on conflict (permission_key) do update
set description = excluded.description
where identity.permission_catalog.scope = excluded.scope;

do $$
begin
  if exists (
    select 1 from identity.permission_catalog
    where permission_key in (
      'developer.organization.manage',
      'developer.members.manage',
      'developer.artifacts.read',
      'developer.releases.read'
    )
    group by permission_key
    having count(*) <> 1
  ) or (
    select count(*) from identity.permission_catalog
    where permission_key in (
      'developer.organization.manage',
      'developer.members.manage',
      'developer.artifacts.read',
      'developer.releases.read'
    )
      and scope = 'ORGANIZATION'
  ) <> 4 then
    raise exception 'B1_PERMISSION_CATALOG_SCOPE_CONFLICT';
  end if;
end
$$;

create table governance.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references identity.users(id) on delete restrict,
  target_user_id uuid references identity.users(id) on delete restrict,
  organization_id uuid references identity.organizations(id) on delete restrict,
  event_key text not null,
  outcome text not null check (outcome in ('SUCCESS', 'FAILURE')),
  correlation_id text not null,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  occurred_at timestamptz not null default now()
);

create index ix_governance_audit_events_org_time
  on governance.audit_events(organization_id, occurred_at desc)
  where organization_id is not null;
create index ix_governance_audit_events_actor_time
  on governance.audit_events(actor_user_id, occurred_at desc);

alter table governance.audit_events enable row level security;
revoke all on governance.audit_events from public, anon, authenticated, service_role;

create table internal.idempotency_receipts (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references identity.users(id) on delete restrict,
  operation_key text not null,
  idempotency_key text not null,
  request_hash text not null check (request_hash ~ '^[a-f0-9]{64}$'),
  organization_id uuid not null references identity.organizations(id) on delete restrict,
  response_payload jsonb not null check (jsonb_typeof(response_payload) = 'object'),
  created_at timestamptz not null default now(),
  constraint uq_idempotency_actor_operation_key
    unique (actor_user_id, operation_key, idempotency_key)
);

alter table internal.idempotency_receipts enable row level security;
revoke all on internal.idempotency_receipts from public, anon, authenticated, service_role;

create or replace function governance.reject_audit_event_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception 'AUDIT_EVENTS_ARE_APPEND_ONLY';
end;
$$;

create trigger audit_events_no_update_or_delete
before update or delete on governance.audit_events
for each row execute function governance.reject_audit_event_mutation();

create trigger audit_events_no_truncate
before truncate on governance.audit_events
for each statement execute function governance.reject_audit_event_mutation();

create or replace function identity.assert_organization_owner_graph()
returns trigger
language plpgsql
set search_path = pg_catalog, identity
as $$
declare
  v_org_id uuid;
  v_org_type text;
  v_owner_id uuid;
  v_owner_role_key text;
  v_owner_count integer;
begin
  if tg_table_name = 'organizations' then
    if tg_op = 'DELETE' then
      v_org_id := old.id;
    else
      v_org_id := new.id;
    end if;
  else
    if tg_op = 'DELETE' then
      v_org_id := old.organization_id;
    else
      v_org_id := new.organization_id;
    end if;
  end if;

  select o.organization_type
    into v_org_type
  from identity.organizations o
  where o.id = v_org_id;

  -- A deleted organization has no remaining owner graph to validate.
  if not found then
    return null;
  end if;

  -- B1 owns the invariant for developer organizations only. CUSTOMER and
  -- PLATFORM organization lifecycles will define their own owner model later.
  if v_org_type not in ('FREELANCER', 'DEVELOPER_COMPANY') then
    return null;
  end if;

  select count(*), (array_agg(ow.user_id))[1]
    into v_owner_count, v_owner_id
  from identity.organization_ownerships ow
  where ow.organization_id = v_org_id
    and ow.is_primary = true
    and ow.ended_at is null;

  if v_owner_count <> 1 or v_owner_id is null then
    raise exception 'ORGANIZATION_REQUIRES_EXACTLY_ONE_ACTIVE_PRIMARY_OWNER';
  end if;

  v_owner_role_key := case
    when v_org_type = 'FREELANCER' then 'FREELANCER_OWNER'
    when v_org_type = 'DEVELOPER_COMPANY' then 'DEVELOPER_OWNER'
    else null
  end;

  if v_owner_role_key is null or not exists (
    select 1
    from identity.organization_memberships m
    join identity.membership_role_assignments mra
      on mra.membership_id = m.id
     and mra.organization_id = m.organization_id
    join identity.organization_roles r
      on r.id = mra.role_id
     and r.organization_id = mra.organization_id
    where m.organization_id = v_org_id
      and m.user_id = v_owner_id
      and m.status = 'ACTIVE'
      and m.ended_at is null
      and mra.revoked_at is null
      and r.role_key = v_owner_role_key
  ) then
    raise exception 'ORGANIZATION_OWNER_MEMBERSHIP_ROLE_GRAPH_INVALID';
  end if;

  return null;
end;
$$;

create constraint trigger organizations_owner_graph_ck
after insert or update or delete on identity.organizations
deferrable initially deferred
for each row execute function identity.assert_organization_owner_graph();

create constraint trigger ownerships_owner_graph_ck
after insert or update or delete on identity.organization_ownerships
deferrable initially deferred
for each row execute function identity.assert_organization_owner_graph();

create constraint trigger memberships_owner_graph_ck
after insert or update or delete on identity.organization_memberships
deferrable initially deferred
for each row execute function identity.assert_organization_owner_graph();

create constraint trigger organization_roles_owner_graph_ck
after insert or update or delete on identity.organization_roles
deferrable initially deferred
for each row execute function identity.assert_organization_owner_graph();

create constraint trigger membership_role_assignments_owner_graph_ck
after insert or update or delete on identity.membership_role_assignments
deferrable initially deferred
for each row execute function identity.assert_organization_owner_graph();

create or replace function internal.create_developer_organization(
  p_name text,
  p_organization_type text,
  p_initial_owner_user_id uuid,
  p_slug_base text,
  p_idempotency_key text,
  p_request_hash text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, identity, governance, internal, auth
as $$
declare
  v_auth_subject uuid;
  v_actor_user_id uuid;
  v_owner_status text;
  v_has_permission boolean;
  v_prior_hash text;
  v_prior_payload jsonb;
  v_slug_base text;
  v_candidate_slug text;
  v_org_id uuid;
  v_org_slug text;
  v_role_id uuid;
  v_membership_id uuid;
  v_owner_role_key text;
  v_result jsonb;
  v_attempt integer;
  v_role record;
  v_permission record;
begin
  if p_name is null or length(btrim(p_name)) < 2 or length(btrim(p_name)) > 120 then
    raise exception 'INVALID_ORGANIZATION_NAME' using errcode = '22023';
  end if;

  if p_organization_type not in ('FREELANCER', 'DEVELOPER_COMPANY') then
    raise exception 'UNSUPPORTED_ORGANIZATION_TYPE' using errcode = '22023';
  end if;

  if p_initial_owner_user_id is null
     or p_idempotency_key is null
     or length(p_idempotency_key) < 16
     or length(p_idempotency_key) > 128
     or p_idempotency_key !~ '^[A-Za-z0-9._:-]+$'
     or p_request_hash is null
     or p_request_hash !~ '^[a-f0-9]{64}$'
     or p_correlation_id is null
     or length(p_correlation_id) > 128 then
    raise exception 'INVALID_ORGANIZATION_REQUEST_METADATA' using errcode = '22023';
  end if;

  v_auth_subject := auth.uid();
  if v_auth_subject is null then
    raise exception 'VERIFIED_AUTH_SUBJECT_REQUIRED' using errcode = '42501';
  end if;

  select ai.user_id
    into v_actor_user_id
  from identity.auth_identities ai
  join identity.users u on u.id = ai.user_id
  where ai.auth_user_id = v_auth_subject
    and u.status = 'ACTIVE';

  if v_actor_user_id is null then
    raise exception 'ACTIVE_CANONICAL_ACTOR_REQUIRED' using errcode = '42501';
  end if;

  select exists (
    select 1
    from identity.platform_role_assignments pra
    join identity.platform_roles pr on pr.id = pra.role_id
    join identity.platform_role_permissions prp on prp.role_id = pr.id
    join identity.permission_catalog pc
      on pc.id = prp.permission_id
     and pc.scope = prp.permission_scope
    where pra.user_id = v_actor_user_id
      and pra.revoked_at is null
      and (pra.expires_at is null or pra.expires_at > now())
      and pr.role_key in ('PLATFORM_OWNER', 'PLATFORM_ADMIN')
      and pc.permission_key = 'platform.organizations.manage'
      and pc.scope = 'PLATFORM'
  ) into v_has_permission;

  if not v_has_permission then
    raise exception 'PLATFORM_ORGANIZATION_MANAGEMENT_REQUIRED' using errcode = '42501';
  end if;

  select u.status
    into v_owner_status
  from identity.users u
  where u.id = p_initial_owner_user_id;

  if v_owner_status is distinct from 'ACTIVE' then
    raise exception 'ACTIVE_INITIAL_OWNER_REQUIRED' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      v_actor_user_id::text || ':organization.create:' || p_idempotency_key,
      0
    )
  );

  select r.request_hash, r.response_payload
    into v_prior_hash, v_prior_payload
  from internal.idempotency_receipts r
  where r.actor_user_id = v_actor_user_id
    and r.operation_key = 'organization.create'
    and r.idempotency_key = p_idempotency_key;

  if found then
    if v_prior_hash <> p_request_hash then
      raise exception 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' using errcode = '22023';
    end if;
    return v_prior_payload;
  end if;

  v_slug_base := lower(coalesce(nullif(btrim(p_slug_base), ''), 'organization'));
  if v_slug_base !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'INVALID_ORGANIZATION_SLUG' using errcode = '22023';
  end if;
  v_slug_base := left(v_slug_base, 48);

  for v_attempt in 1..12 loop
    if v_attempt = 1 then
      v_candidate_slug := v_slug_base;
    else
      v_candidate_slug := left(v_slug_base, 37) || '-' ||
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    end if;

    insert into identity.organizations (
      slug, name, organization_type, status, created_by
    ) values (
      v_candidate_slug, btrim(p_name), p_organization_type, 'ACTIVE', v_actor_user_id
    )
    on conflict (slug) do nothing
    returning id, slug into v_org_id, v_org_slug;

    exit when v_org_id is not null;
  end loop;

  if v_org_id is null then
    raise exception 'ORGANIZATION_SLUG_ALLOCATION_FAILED';
  end if;

  if p_organization_type = 'FREELANCER' then
    v_owner_role_key := 'FREELANCER_OWNER';
  else
    v_owner_role_key := 'DEVELOPER_OWNER';
  end if;

  if p_organization_type = 'FREELANCER' then
    insert into identity.organization_roles (
      organization_id, role_key, name, description, is_system
    ) values (
      v_org_id, 'FREELANCER_OWNER', 'Freelancer Owner',
      'Owner of the freelancer organization', true
    );
  else
    insert into identity.organization_roles (
      organization_id, role_key, name, description, is_system
    )
    values
      (v_org_id, 'DEVELOPER_OWNER', 'Developer Owner', 'Accountable owner of the developer company', true),
      (v_org_id, 'DEVELOPER_ADMIN', 'Developer Administrator', 'Organization administration without ownership transfer', true),
      (v_org_id, 'DEVELOPER_ENGINEER', 'Developer Engineer', 'Read-only artifact access', true),
      (v_org_id, 'DEVELOPER_PUBLISHER', 'Developer Publisher', 'Read-only artifact and release access', true),
      (v_org_id, 'DEVELOPER_AUDITOR', 'Developer Auditor', 'Read-only artifact and release evidence access', true);
  end if;

  for v_role in
    select r.id, r.role_key
    from identity.organization_roles r
    where r.organization_id = v_org_id
  loop
    for v_permission in
      select pc.id, pc.permission_key
      from identity.permission_catalog pc
      where pc.scope = 'ORGANIZATION'
        and (
          (v_role.role_key in ('FREELANCER_OWNER','DEVELOPER_OWNER','DEVELOPER_ADMIN')
            and pc.permission_key in (
              'developer.organization.manage','developer.members.manage',
              'developer.artifacts.read','developer.releases.read'
            ))
          or (v_role.role_key = 'DEVELOPER_ENGINEER'
            and pc.permission_key = 'developer.artifacts.read')
          or (v_role.role_key in ('DEVELOPER_PUBLISHER','DEVELOPER_AUDITOR')
            and pc.permission_key in ('developer.artifacts.read','developer.releases.read'))
        )
    loop
      insert into identity.role_permissions (
        organization_id, role_id, permission_id, permission_scope
      ) values (
        v_org_id, v_role.id, v_permission.id, 'ORGANIZATION'
      );
    end loop;
  end loop;

  insert into identity.organization_memberships (
    organization_id, user_id, status, joined_at
  ) values (
    v_org_id, p_initial_owner_user_id, 'ACTIVE', now()
  ) returning id into v_membership_id;

  insert into identity.organization_ownerships (
    organization_id, user_id, is_primary, started_at
  ) values (
    v_org_id, p_initial_owner_user_id, true, now()
  );

  select r.id
    into v_role_id
  from identity.organization_roles r
  where r.organization_id = v_org_id
    and r.role_key = v_owner_role_key;

  insert into identity.membership_role_assignments (
    membership_id, organization_id, role_id, assigned_by
  ) values (
    v_membership_id, v_org_id, v_role_id, v_actor_user_id
  );

  v_result := jsonb_build_object(
    'organizationId', v_org_id,
    'slug', v_org_slug,
    'name', btrim(p_name),
    'organizationType', p_organization_type,
    'initialOwnerUserId', p_initial_owner_user_id
  );

  insert into governance.audit_events (
    actor_user_id, target_user_id, organization_id,
    event_key, outcome, correlation_id, payload
  ) values (
    v_actor_user_id, p_initial_owner_user_id, v_org_id,
    'platform.organization.created', 'SUCCESS', p_correlation_id,
    jsonb_build_object(
      'organizationType', p_organization_type,
      'slug', v_org_slug,
      'ownerMembershipId', v_membership_id
    )
  );

  insert into internal.idempotency_receipts (
    actor_user_id, operation_key, idempotency_key,
    request_hash, organization_id, response_payload
  ) values (
    v_actor_user_id, 'organization.create', p_idempotency_key,
    p_request_hash, v_org_id, v_result
  );

  return v_result;
end;
$$;

alter function internal.create_developer_organization(
  text, text, uuid, text, text, text, text
) owner to postgres;

revoke all on function internal.create_developer_organization(
  text, text, uuid, text, text, text, text
) from public, anon, authenticated, service_role;

grant usage on schema internal to zoon_org_writer;
grant execute on function internal.create_developer_organization(
  text, text, uuid, text, text, text, text
) to zoon_org_writer;

comment on function internal.create_developer_organization(
  text, text, uuid, text, text, text, text
) is
  'Atomic B1 organization creation. Requires verified transaction-local Zoon Auth subject and active PLATFORM_OWNER/PLATFORM_ADMIN organization-management permission.';

commit;
