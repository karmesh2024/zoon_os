-- ZOON OS — Employee Release Package Persistent Schema Draft (Developer Domain)
-- STATUS: SOURCE DRAFT ONLY. NOT APPLIED TO REMOTE SUPABASE.
-- Target testing: Disposable PostgreSQL 17 CI instance only.
--
-- Architectural guarantees:
-- 1. Completely independent from Component Registry tables (`developer.components` /
--    `developer.component_releases`). NOT a 6th component type.
-- 2. Owned by Developer Domain (`developer.employee_release_*`) scoped to `organization_id`.
-- 3. Minimal 3-state release lifecycle: DRAFT -> VERIFIED -> ISSUED.
-- 4. Canonical UTF-8 `canonical_payload_text` (text <= 256 KiB, NEVER jsonb).
-- 5. Post-VERIFIED / ISSUED immutability enforced by triggers; edits require a new version
--    linked via `previous_package_id` + `previous_package_version`.
-- 6. Zero DELETE / TRUNCATE on packages, normalized bindings, and transition history.
-- 7. Separate reader and writer roles; writer has ZERO direct SQL table privileges.
-- 8. Every SECURITY DEFINER function pins search_path and verifies actor via Zoon's
--    request.jwt.claim.sub / auth.uid() -> identity.auth_identities -> identity.users.

begin;

-- ── 1. Isolated roles (no LOGIN provisioned in source draft) ─────────────────
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'zoon_employee_reader') then
    create role zoon_employee_reader nologin inherit nosuperuser nocreatedb
      nocreaterole noreplication nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'zoon_employee_writer') then
    create role zoon_employee_writer nologin inherit nosuperuser nocreatedb
      nocreaterole noreplication nobypassrls;
  end if;
end
$$;

-- ── 2. Organization-scoped permissions (NOT applied to remote Supabase) ──────
insert into identity.permission_catalog(permission_key, scope, description)
values
  ('developer.employees.read',   'ORGANIZATION', 'Read employee release packages owned by the organization'),
  ('developer.employees.manage', 'ORGANIZATION', 'Create and update DRAFT employee release packages within the organization'),
  ('developer.employees.verify', 'ORGANIZATION', 'Verify and seal employee release package composition and digest'),
  ('developer.employees.issue',  'ORGANIZATION', 'Issue a verified immutable employee release package')
on conflict (permission_key) do update
set description = excluded.description
where identity.permission_catalog.scope = excluded.scope;

-- ── 3. Tables ────────────────────────────────────────────────────────────────
create table developer.employee_release_packages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references identity.organizations(id) on delete restrict,
  employee_key text not null check (
    length(employee_key) between 2 and 120
    and employee_key ~ '^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$'
  ),
  version text not null check (
    length(version) <= 64
    and version ~ '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?(\+[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$'
  ),
  previous_package_id uuid,
  previous_package_version text,
  publisher_key text not null check (publisher_key ~ '^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$'),
  publisher_display_name text,
  employee_display_name text not null check (length(trim(employee_display_name)) between 2 and 120),
  employee_role_title text not null check (length(trim(employee_role_title)) between 2 and 120),
  employee_responsibility_summary text not null check (length(trim(employee_responsibility_summary)) between 10 and 2000),
  operating_scope text not null check (length(trim(operating_scope)) between 5 and 1000),
  lifecycle_state text not null default 'DRAFT' check (
    lifecycle_state in ('DRAFT', 'VERIFIED', 'ISSUED')
  ),
  draft_revision integer not null default 1 check (draft_revision >= 1),
  payload_format text not null default 'ZOON_EMPLOYEE_RELEASE_PACKAGE_V1' check (
    payload_format = 'ZOON_EMPLOYEE_RELEASE_PACKAGE_V1'
  ),
  -- Canonical UTF-8 text from serializeCanonicalJsonV12 (NEVER jsonb)
  canonical_payload_text text check (
    canonical_payload_text is null
    or (length(trim(canonical_payload_text)) > 0 and octet_length(canonical_payload_text) <= 262144)
  ),
  package_digest text check (package_digest is null or package_digest ~ '^[a-f0-9]{64}$'),
  dependency_closure_digest text check (dependency_closure_digest is null or dependency_closure_digest ~ '^[a-f0-9]{64}$'),
  component_bindings_json jsonb not null check (jsonb_typeof(component_bindings_json) = 'array' and jsonb_array_length(component_bindings_json) >= 1),
  compatibility_json jsonb not null check (jsonb_typeof(compatibility_json) = 'object'),
  verification_evidence_json jsonb check (
    verification_evidence_json is null or jsonb_typeof(verification_evidence_json) = 'object'
  ),
  verified_at timestamptz,
  issued_at timestamptz,
  created_by_user_id uuid not null references identity.users(id) on delete restrict,
  verified_by_user_id uuid references identity.users(id) on delete restrict,
  issued_by_user_id uuid references identity.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_emp_pkg_org_key_version unique (organization_id, employee_key, version),
  constraint uq_emp_pkg_id_org unique (id, organization_id),
  constraint uq_emp_pkg_id_org_key_ver unique (id, organization_id, employee_key, version),
  constraint fk_emp_pkg_previous
    foreign key (previous_package_id, organization_id, employee_key, previous_package_version)
    references developer.employee_release_packages(id, organization_id, employee_key, version)
    on delete restrict,
  constraint ck_emp_pkg_lineage_not_self check (
    previous_package_id is null or previous_package_id <> id
  ),
  constraint ck_emp_pkg_lineage_pair check (
    (previous_package_id is null) = (previous_package_version is null)
  ),
  constraint ck_emp_pkg_lineage_diff_version check (
    previous_package_version is null or previous_package_version <> version
  ),
  constraint ck_emp_pkg_state_requirements check (
    (lifecycle_state = 'DRAFT' and verified_at is null and issued_at is null)
    or (lifecycle_state = 'VERIFIED' and verified_at is not null and package_digest is not null and canonical_payload_text is not null and verification_evidence_json is not null and issued_at is null)
    or (lifecycle_state = 'ISSUED' and verified_at is not null and issued_at is not null and package_digest is not null and canonical_payload_text is not null and verification_evidence_json is not null and issued_by_user_id is not null)
  )
);

create table developer.employee_release_package_components (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null,
  organization_id uuid not null,
  slot_key text,
  role_in_employee text,
  is_transitive boolean not null default false,
  component_organization_id uuid not null,
  component_type text not null check (component_type in ('Agent', 'Tool', 'Skill', 'Workflow', 'Swarm')),
  component_key text not null,
  component_version text not null,
  component_digest text not null check (component_digest ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  constraint fk_emp_pkg_comp_pkg
    foreign key (package_id, organization_id)
    references developer.employee_release_packages(id, organization_id)
    on delete restrict,
  constraint ck_emp_pkg_comp_slot check (
    (is_transitive = false and slot_key is not null and role_in_employee is not null)
    or (is_transitive = true)
  )
);

create unique index uq_emp_pkg_comp_direct_slot
  on developer.employee_release_package_components(package_id, slot_key)
  where is_transitive = false;

create unique index uq_emp_pkg_comp_pin
  on developer.employee_release_package_components(
    package_id, is_transitive, component_organization_id, component_type, component_key, component_version, component_digest
  );

create table developer.employee_release_package_transitions (
  transition_id uuid primary key,
  package_id uuid not null,
  organization_id uuid not null,
  previous_state text check (previous_state is null or previous_state in ('DRAFT', 'VERIFIED', 'ISSUED')),
  next_state text not null check (next_state in ('DRAFT', 'VERIFIED', 'ISSUED')),
  actor_user_id uuid not null references identity.users(id) on delete restrict,
  occurred_at timestamptz not null,
  reason text,
  constraint fk_emp_pkg_tx_pkg
    foreign key (package_id, organization_id)
    references developer.employee_release_packages(id, organization_id)
    on delete restrict,
  constraint ck_emp_pkg_tx_edge check (
    (previous_state is null and next_state = 'DRAFT')
    or (previous_state = 'DRAFT' and next_state = 'VERIFIED')
    or (previous_state = 'VERIFIED' and next_state = 'ISSUED')
  )
);

create index ix_emp_pkg_transitions_pkg_time
  on developer.employee_release_package_transitions(package_id, occurred_at desc);

-- ── 4. Immutability & append-only triggers ───────────────────────────────────
create or replace function developer.enforce_employee_package_immutability()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if old.lifecycle_state = 'ISSUED' then
    raise exception 'EMPLOYEE_PACKAGE_ISSUED_IS_IMMUTABLE';
  end if;

  if new.lifecycle_state <> old.lifecycle_state then
    if not (
      (old.lifecycle_state = 'DRAFT' and new.lifecycle_state = 'VERIFIED')
      or (old.lifecycle_state = 'VERIFIED' and new.lifecycle_state = 'ISSUED')
    ) then
      raise exception 'EMPLOYEE_PACKAGE_INVALID_STATE_TRANSITION';
    end if;
  end if;

  if old.lifecycle_state = 'DRAFT' and new.lifecycle_state = 'DRAFT' then
    if (
         new.employee_display_name is distinct from old.employee_display_name
         or new.employee_role_title is distinct from old.employee_role_title
         or new.employee_responsibility_summary is distinct from old.employee_responsibility_summary
         or new.operating_scope is distinct from old.operating_scope
         or new.component_bindings_json is distinct from old.component_bindings_json
         or new.compatibility_json is distinct from old.compatibility_json
       )
       and new.draft_revision is distinct from (old.draft_revision + 1) then
      raise exception 'DRAFT_REVISION_NOT_INCREMENTED';
    end if;
  end if;

  if old.lifecycle_state = 'DRAFT' and new.lifecycle_state = 'VERIFIED' then
    if new.draft_revision is distinct from old.draft_revision
       or new.employee_display_name is distinct from old.employee_display_name
       or new.employee_role_title is distinct from old.employee_role_title
       or new.employee_responsibility_summary is distinct from old.employee_responsibility_summary
       or new.operating_scope is distinct from old.operating_scope
       or new.component_bindings_json is distinct from old.component_bindings_json
       or new.compatibility_json is distinct from old.compatibility_json then
      raise exception 'EMPLOYEE_PACKAGE_DRAFT_MUTATED_DURING_VERIFY';
    end if;
  end if;

  if old.lifecycle_state = 'VERIFIED' then
    if new.id is distinct from old.id
       or new.organization_id is distinct from old.organization_id
       or new.draft_revision is distinct from old.draft_revision
       or new.employee_key is distinct from old.employee_key
       or new.version is distinct from old.version
       or new.previous_package_id is distinct from old.previous_package_id
       or new.previous_package_version is distinct from old.previous_package_version
       or new.publisher_key is distinct from old.publisher_key
       or new.publisher_display_name is distinct from old.publisher_display_name
       or new.employee_display_name is distinct from old.employee_display_name
       or new.employee_role_title is distinct from old.employee_role_title
       or new.employee_responsibility_summary is distinct from old.employee_responsibility_summary
       or new.operating_scope is distinct from old.operating_scope
       or new.payload_format is distinct from old.payload_format
       or new.canonical_payload_text is distinct from old.canonical_payload_text
       or new.package_digest is distinct from old.package_digest
       or new.dependency_closure_digest is distinct from old.dependency_closure_digest
       or new.component_bindings_json is distinct from old.component_bindings_json
       or new.compatibility_json is distinct from old.compatibility_json
       or new.verification_evidence_json is distinct from old.verification_evidence_json
       or new.verified_at is distinct from old.verified_at
       or new.verified_by_user_id is distinct from old.verified_by_user_id
       or new.created_by_user_id is distinct from old.created_by_user_id
       or new.created_at is distinct from old.created_at then
      raise exception 'EMPLOYEE_PACKAGE_VERIFIED_IS_IMMUTABLE';
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_emp_pkg_immutability
before update on developer.employee_release_packages
for each row execute function developer.enforce_employee_package_immutability();

create trigger trg_emp_pkg_no_delete
before delete on developer.employee_release_packages
for each row execute function internal.reject_registry_delete_or_truncate();

create trigger trg_emp_pkg_no_truncate
before truncate on developer.employee_release_packages
for each statement execute function internal.reject_registry_delete_or_truncate();

create trigger trg_emp_pkg_comp_append_only
before update or delete on developer.employee_release_package_components
for each row execute function internal.reject_registry_update_or_delete();

create trigger trg_emp_pkg_comp_no_truncate
before truncate on developer.employee_release_package_components
for each statement execute function internal.reject_registry_delete_or_truncate();

create trigger trg_emp_pkg_tx_append_only
before update or delete on developer.employee_release_package_transitions
for each row execute function internal.reject_registry_update_or_delete();

create trigger trg_emp_pkg_tx_no_truncate
before truncate on developer.employee_release_package_transitions
for each statement execute function internal.reject_registry_delete_or_truncate();

-- ── 5. Reader RLS helper ─────────────────────────────────────────────────────
create or replace function internal.can_read_employee_package(
  p_organization_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, identity, internal, auth
as $$
declare
  v_actor_id uuid;
begin
  begin
    v_actor_id := internal.resolve_component_actor_user_id();
  exception when others then
    return false;
  end;

  return internal.has_component_permission(
    v_actor_id, 'developer.employees.read', 'ORGANIZATION', p_organization_id
  );
end;
$$;
alter function internal.can_read_employee_package(uuid) owner to postgres;
revoke all on function internal.can_read_employee_package(uuid) from public, anon, authenticated;
grant execute on function internal.can_read_employee_package(uuid) to zoon_employee_reader;

-- ── 6. SECURITY DEFINER narrow write functions ───────────────────────────────
create or replace function internal.create_employee_release_draft(
  p_organization_id uuid,
  p_employee_key text,
  p_version text,
  p_previous_package_id uuid,
  p_previous_package_version text,
  p_publisher_key text,
  p_publisher_display_name text,
  p_employee_display_name text,
  p_employee_role_title text,
  p_employee_responsibility_summary text,
  p_operating_scope text,
  p_component_bindings_json jsonb,
  p_compatibility_json jsonb,
  p_transition_id uuid,
  p_occurred_at timestamptz,
  p_idempotency_key text,
  p_request_hash text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, identity, developer, governance, internal
as $$
declare
  v_actor_id uuid;
  v_pkg_id uuid;
  v_prev developer.employee_release_packages%rowtype;
  v_existing internal.idempotency_receipts%rowtype;
  v_new_revision integer;
  v_response jsonb;
begin
  v_actor_id := internal.resolve_component_actor_user_id();
  if not internal.has_component_permission(v_actor_id, 'developer.employees.manage', 'ORGANIZATION', p_organization_id) then
    raise exception 'EMPLOYEE_AUTHORIZATION_DENIED';
  end if;

  if p_previous_package_id is not null then
    select * into v_prev
    from developer.employee_release_packages
    where id = p_previous_package_id
      and organization_id = p_organization_id;

    if not found then
      raise exception 'PREVIOUS_EMPLOYEE_PACKAGE_NOT_FOUND';
    end if;
    if v_prev.employee_key is distinct from p_employee_key then
      raise exception 'PREVIOUS_EMPLOYEE_PACKAGE_EMPLOYEE_MISMATCH';
    end if;
    if v_prev.version is distinct from p_previous_package_version then
      raise exception 'PREVIOUS_EMPLOYEE_PACKAGE_VERSION_MISMATCH';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_actor_id::text || ':employee.pkg.draft.create:' || p_idempotency_key, 0));

  select * into v_existing
  from internal.idempotency_receipts
  where actor_user_id = v_actor_id
    and operation_key = 'employee.pkg.draft.create'
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_hash <> p_request_hash then
      raise exception 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_existing.response_payload;
  end if;

  insert into developer.employee_release_packages(
    organization_id, employee_key, version, previous_package_id, previous_package_version,
    publisher_key, publisher_display_name, employee_display_name, employee_role_title,
    employee_responsibility_summary, operating_scope, lifecycle_state,
    component_bindings_json, compatibility_json, created_by_user_id
  )
  values (
    p_organization_id, p_employee_key, p_version, p_previous_package_id, p_previous_package_version,
    p_publisher_key, p_publisher_display_name, p_employee_display_name, p_employee_role_title,
    p_employee_responsibility_summary, p_operating_scope, 'DRAFT',
    p_component_bindings_json, p_compatibility_json, v_actor_id
  )
  returning id into v_pkg_id;

  insert into developer.employee_release_package_transitions(
    transition_id, package_id, organization_id, previous_state, next_state,
    actor_user_id, occurred_at, reason
  )
  values (
    p_transition_id, v_pkg_id, p_organization_id, null, 'DRAFT',
    v_actor_id, p_occurred_at, 'Initial employee release draft created'
  );

  v_response := jsonb_build_object(
    'packageId', v_pkg_id,
    'lifecycleState', 'DRAFT',
    'draftRevision', 1
  );

  insert into internal.idempotency_receipts(
    actor_user_id, operation_key, idempotency_key, request_hash, organization_id, response_payload
  )
  values (
    v_actor_id, 'employee.pkg.draft.create', p_idempotency_key, p_request_hash, p_organization_id, v_response
  );

  insert into governance.audit_events(
    actor_user_id, organization_id, event_key, outcome, correlation_id, payload
  )
  values (
    v_actor_id, p_organization_id, 'developer.employee_package.draft_created', 'SUCCESS', p_correlation_id, v_response
  );

  return v_response;
end;
$$;
alter function internal.create_employee_release_draft(uuid,text,text,uuid,text,text,text,text,text,text,text,jsonb,jsonb,uuid,timestamptz,text,text,text) owner to postgres;
revoke all on function internal.create_employee_release_draft(uuid,text,text,uuid,text,text,text,text,text,text,text,jsonb,jsonb,uuid,timestamptz,text,text,text) from public, anon, authenticated;
grant execute on function internal.create_employee_release_draft(uuid,text,text,uuid,text,text,text,text,text,text,text,jsonb,jsonb,uuid,timestamptz,text,text,text) to zoon_employee_writer;

create or replace function internal.update_employee_release_draft(
  p_package_id uuid,
  p_employee_display_name text,
  p_employee_role_title text,
  p_employee_responsibility_summary text,
  p_operating_scope text,
  p_component_bindings_json jsonb,
  p_compatibility_json jsonb,
  p_idempotency_key text,
  p_request_hash text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, identity, developer, governance, internal
as $$
declare
  v_actor_id uuid;
  v_pkg developer.employee_release_packages%rowtype;
  v_existing internal.idempotency_receipts%rowtype;
  v_new_revision integer;
  v_response jsonb;
begin
  v_actor_id := internal.resolve_component_actor_user_id();

  select * into v_pkg
  from developer.employee_release_packages
  where id = p_package_id
  for update;

  if not found then
    raise exception 'EMPLOYEE_PACKAGE_NOT_FOUND';
  end if;

  if not internal.has_component_permission(v_actor_id, 'developer.employees.manage', 'ORGANIZATION', v_pkg.organization_id) then
    raise exception 'EMPLOYEE_AUTHORIZATION_DENIED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_actor_id::text || ':employee.pkg.draft.update:' || p_idempotency_key, 0));

  select * into v_existing
  from internal.idempotency_receipts
  where actor_user_id = v_actor_id
    and operation_key = 'employee.pkg.draft.update'
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_hash <> p_request_hash then
      raise exception 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_existing.response_payload;
  end if;

  if v_pkg.lifecycle_state <> 'DRAFT' then
    raise exception 'EMPLOYEE_PACKAGE_IMMUTABLE_POST_VERIFICATION';
  end if;

  update developer.employee_release_packages
  set employee_display_name = p_employee_display_name,
      employee_role_title = p_employee_role_title,
      employee_responsibility_summary = p_employee_responsibility_summary,
      operating_scope = p_operating_scope,
      component_bindings_json = p_component_bindings_json,
      compatibility_json = p_compatibility_json,
      draft_revision = v_pkg.draft_revision + 1,
      updated_at = now()
  where id = v_pkg.id
  returning draft_revision into v_new_revision;

  v_response := jsonb_build_object(
    'packageId', v_pkg.id,
    'lifecycleState', 'DRAFT',
    'draftRevision', v_new_revision
  );

  insert into internal.idempotency_receipts(
    actor_user_id, operation_key, idempotency_key, request_hash, organization_id, response_payload
  )
  values (
    v_actor_id, 'employee.pkg.draft.update', p_idempotency_key, p_request_hash, v_pkg.organization_id, v_response
  );

  insert into governance.audit_events(
    actor_user_id, organization_id, event_key, outcome, correlation_id, payload
  )
  values (
    v_actor_id, v_pkg.organization_id, 'developer.employee_package.draft_updated', 'SUCCESS', p_correlation_id, v_response
  );

  return v_response;
end;
$$;
alter function internal.update_employee_release_draft(uuid,text,text,text,text,jsonb,jsonb,text,text,text) owner to postgres;
revoke all on function internal.update_employee_release_draft(uuid,text,text,text,text,jsonb,jsonb,text,text,text) from public, anon, authenticated;
grant execute on function internal.update_employee_release_draft(uuid,text,text,text,text,jsonb,jsonb,text,text,text) to zoon_employee_writer;

create or replace function internal.verify_employee_release_package(
  p_package_id uuid,
  p_expected_draft_revision integer,
  p_canonical_payload_text text,
  p_package_digest text,
  p_dependency_closure_digest text,
  p_verification_evidence_json jsonb,
  p_pinned_components_json jsonb,
  p_transition_id uuid,
  p_occurred_at timestamptz,
  p_idempotency_key text,
  p_request_hash text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, identity, developer, governance, internal
as $$
declare
  v_actor_id uuid;
  v_pkg developer.employee_release_packages%rowtype;
  v_existing internal.idempotency_receipts%rowtype;
  v_last_occurred timestamptz;
  v_updated_rows integer;
  v_item jsonb;
  v_response jsonb;
begin
  v_actor_id := internal.resolve_component_actor_user_id();

  select * into v_pkg
  from developer.employee_release_packages
  where id = p_package_id
  for update;

  if not found then
    raise exception 'EMPLOYEE_PACKAGE_NOT_FOUND';
  end if;

  if not internal.has_component_permission(v_actor_id, 'developer.employees.verify', 'ORGANIZATION', v_pkg.organization_id) then
    raise exception 'EMPLOYEE_AUTHORIZATION_DENIED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_actor_id::text || ':employee.pkg.verify:' || p_idempotency_key, 0));

  select * into v_existing
  from internal.idempotency_receipts
  where actor_user_id = v_actor_id
    and operation_key = 'employee.pkg.verify'
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_hash <> p_request_hash then
      raise exception 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_existing.response_payload;
  end if;

  if v_pkg.lifecycle_state <> 'DRAFT' then
    raise exception 'EMPLOYEE_PACKAGE_INVALID_STATE_TRANSITION';
  end if;

  if p_expected_draft_revision is null or p_expected_draft_revision < 1 then
    raise exception 'DRAFT_REVISION_REQUIRED';
  end if;

  if v_pkg.draft_revision is distinct from p_expected_draft_revision then
    raise exception 'DRAFT_REVISION_CONFLICT';
  end if;

  if p_package_digest is null or p_package_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'EMPLOYEE_PACKAGE_DIGEST_REQUIRED';
  end if;

  if coalesce(p_verification_evidence_json->>'overallStatus', '') <> 'VERIFIED' then
    raise exception 'EMPLOYEE_PACKAGE_VERIFICATION_FAILED';
  end if;

  select max(occurred_at) into v_last_occurred
  from developer.employee_release_package_transitions
  where package_id = v_pkg.id;

  if v_last_occurred is not null and p_occurred_at < v_last_occurred then
    raise exception 'NON_MONOTONIC_TIMESTAMP';
  end if;

  update developer.employee_release_packages
  set lifecycle_state = 'VERIFIED',
      canonical_payload_text = p_canonical_payload_text,
      package_digest = p_package_digest,
      dependency_closure_digest = p_dependency_closure_digest,
      verification_evidence_json = p_verification_evidence_json,
      verified_at = p_occurred_at,
      verified_by_user_id = v_actor_id,
      updated_at = now()
  where id = v_pkg.id
    and lifecycle_state = 'DRAFT'
    and draft_revision = p_expected_draft_revision;

  get diagnostics v_updated_rows = row_count;
  if v_updated_rows <> 1 then
    raise exception 'DRAFT_REVISION_CONFLICT';
  end if;

  for v_item in select * from jsonb_array_elements(p_pinned_components_json)
  loop
    insert into developer.employee_release_package_components(
      package_id, organization_id, slot_key, role_in_employee, is_transitive,
      component_organization_id, component_type, component_key, component_version, component_digest
    )
    values (
      v_pkg.id,
      v_pkg.organization_id,
      nullif(v_item->>'slotKey', ''),
      nullif(v_item->>'roleInEmployee', ''),
      coalesce((v_item->>'isTransitive')::boolean, false),
      (v_item->>'organizationId')::uuid,
      v_item->>'componentType',
      v_item->>'componentKey',
      v_item->>'version',
      v_item->>'digest'
    )
    on conflict do nothing;
  end loop;

  insert into developer.employee_release_package_transitions(
    transition_id, package_id, organization_id, previous_state, next_state,
    actor_user_id, occurred_at, reason
  )
  values (
    p_transition_id, v_pkg.id, v_pkg.organization_id, 'DRAFT', 'VERIFIED',
    v_actor_id, p_occurred_at, 'Composition, dependencies, and canonical digest verified'
  );

  v_response := jsonb_build_object(
    'packageId', v_pkg.id,
    'lifecycleState', 'VERIFIED',
    'draftRevision', v_pkg.draft_revision,
    'packageDigest', p_package_digest
  );

  insert into internal.idempotency_receipts(
    actor_user_id, operation_key, idempotency_key, request_hash, organization_id, response_payload
  )
  values (
    v_actor_id, 'employee.pkg.verify', p_idempotency_key, p_request_hash, v_pkg.organization_id, v_response
  );

  insert into governance.audit_events(
    actor_user_id, organization_id, event_key, outcome, correlation_id, payload
  )
  values (
    v_actor_id, v_pkg.organization_id, 'developer.employee_package.verified', 'SUCCESS', p_correlation_id, v_response
  );

  return v_response;
end;
$$;
alter function internal.verify_employee_release_package(uuid,integer,text,text,text,jsonb,jsonb,uuid,timestamptz,text,text,text) owner to postgres;
revoke all on function internal.verify_employee_release_package(uuid,integer,text,text,text,jsonb,jsonb,uuid,timestamptz,text,text,text) from public, anon, authenticated;
grant execute on function internal.verify_employee_release_package(uuid,integer,text,text,text,jsonb,jsonb,uuid,timestamptz,text,text,text) to zoon_employee_writer;

create or replace function internal.issue_employee_release_package(
  p_package_id uuid,
  p_expected_package_digest text,
  p_transition_id uuid,
  p_occurred_at timestamptz,
  p_reason text,
  p_idempotency_key text,
  p_request_hash text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, identity, developer, platform, governance, internal
as $$
declare
  v_actor_id uuid;
  v_pkg developer.employee_release_packages%rowtype;
  v_existing internal.idempotency_receipts%rowtype;
  v_last_occurred timestamptz;
  v_comp_count integer;
  v_comp record;
  v_release developer.component_releases%rowtype;
  v_has_active_sig boolean;
  v_response jsonb;
begin
  v_actor_id := internal.resolve_component_actor_user_id();

  select * into v_pkg
  from developer.employee_release_packages
  where id = p_package_id
  for update;

  if not found then
    raise exception 'EMPLOYEE_PACKAGE_NOT_FOUND';
  end if;

  if not internal.has_component_permission(v_actor_id, 'developer.employees.issue', 'ORGANIZATION', v_pkg.organization_id) then
    raise exception 'EMPLOYEE_AUTHORIZATION_DENIED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_actor_id::text || ':employee.pkg.issue:' || p_idempotency_key, 0));

  select * into v_existing
  from internal.idempotency_receipts
  where actor_user_id = v_actor_id
    and operation_key = 'employee.pkg.issue'
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_hash <> p_request_hash then
      raise exception 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_existing.response_payload;
  end if;

  if v_pkg.lifecycle_state <> 'VERIFIED' then
    raise exception 'EMPLOYEE_PACKAGE_INVALID_STATE_TRANSITION';
  end if;

  if v_pkg.package_digest is distinct from p_expected_package_digest then
    raise exception 'EMPLOYEE_PACKAGE_DIGEST_MISMATCH';
  end if;

  select count(*) into v_comp_count
  from developer.employee_release_package_components
  where package_id = v_pkg.id
    and organization_id = v_pkg.organization_id;

  if v_comp_count < 1 then
    raise exception 'EMPLOYEE_PACKAGE_COMPONENTS_EMPTY';
  end if;

  -- Lock order: package (FOR UPDATE) -> component_releases (ORDER BY id, FOR SHARE)
  -- -> signing_trust_anchors (ORDER BY id, FOR SHARE).
  -- FOR SHARE (NOT FOR KEY SHARE) strictly blocks concurrent UPDATEs to lifecycle_state/status.
  perform r.id
  from developer.component_releases r
  join developer.employee_release_package_components c
    on c.component_organization_id = r.organization_id
   and c.component_type = r.component_type
   and c.component_key = r.component_key
   and c.component_version = r.version
  where c.package_id = v_pkg.id
    and c.organization_id = v_pkg.organization_id
  order by r.id asc
  for share of r;

  perform a.id
  from platform.signing_trust_anchors a
  join platform.component_release_signatures s
    on s.trust_anchor_id = a.id
  join developer.component_releases r
    on r.id = s.release_id
  join developer.employee_release_package_components c
    on c.component_organization_id = r.organization_id
   and c.component_type = r.component_type
   and c.component_key = r.component_key
   and c.component_version = r.version
  where c.package_id = v_pkg.id
    and c.organization_id = v_pkg.organization_id
  order by a.id asc
  for share of a;

  -- Re-verify every pinned component AFTER locks are acquired (strict: PUBLISHED + ACTIVE only).
  for v_comp in
    select
      c.component_organization_id,
      c.component_type,
      c.component_key,
      c.component_version,
      c.component_digest
    from developer.employee_release_package_components c
    where c.package_id = v_pkg.id
      and c.organization_id = v_pkg.organization_id
    order by c.component_organization_id, c.component_type, c.component_key, c.component_version
  loop
    select * into v_release
    from developer.component_releases r
    where r.organization_id = v_comp.component_organization_id
      and r.component_type = v_comp.component_type
      and r.component_key = v_comp.component_key
      and r.version = v_comp.component_version;

    if not found or v_release.lifecycle_state <> 'PUBLISHED' then
      raise exception 'COMPONENT_NOT_PUBLISHED';
    end if;

    if v_release.legal_payload_digest is distinct from v_comp.component_digest then
      raise exception 'COMPONENT_DIGEST_MISMATCH';
    end if;

    if v_release.visibility = 'PRIVATE_ORG'
       and v_release.organization_id <> v_pkg.organization_id
       and not (v_pkg.organization_id = any(v_release.allowed_organization_ids)) then
      raise exception 'COMPONENT_PRIVATE_ORG_ACCESS_DENIED';
    end if;

    select exists (
      select 1
      from platform.component_release_signatures s
      join platform.signing_trust_anchors a on a.id = s.trust_anchor_id
      where s.release_id = v_release.id
        and s.organization_id = v_release.organization_id
        and s.signed_legal_payload_digest = v_comp.component_digest
        and a.status = 'ACTIVE'
    ) into v_has_active_sig;

    if not v_has_active_sig then
      raise exception 'COMPONENT_SIGNATURE_OR_ANCHOR_INVALID';
    end if;
  end loop;

  select max(occurred_at) into v_last_occurred
  from developer.employee_release_package_transitions
  where package_id = v_pkg.id;

  if v_last_occurred is not null and p_occurred_at < v_last_occurred then
    raise exception 'NON_MONOTONIC_TIMESTAMP';
  end if;

  update developer.employee_release_packages
  set lifecycle_state = 'ISSUED',
      issued_at = p_occurred_at,
      issued_by_user_id = v_actor_id,
      updated_at = now()
  where id = v_pkg.id;

  insert into developer.employee_release_package_transitions(
    transition_id, package_id, organization_id, previous_state, next_state,
    actor_user_id, occurred_at, reason
  )
  values (
    p_transition_id, v_pkg.id, v_pkg.organization_id, 'VERIFIED', 'ISSUED',
    v_actor_id, p_occurred_at, coalesce(nullif(trim(p_reason), ''), 'Employee release package issued')
  );

  v_response := jsonb_build_object(
    'packageId', v_pkg.id,
    'lifecycleState', 'ISSUED',
    'packageDigest', v_pkg.package_digest
  );

  insert into internal.idempotency_receipts(
    actor_user_id, operation_key, idempotency_key, request_hash, organization_id, response_payload
  )
  values (
    v_actor_id, 'employee.pkg.issue', p_idempotency_key, p_request_hash, v_pkg.organization_id, v_response
  );

  insert into governance.audit_events(
    actor_user_id, organization_id, event_key, outcome, correlation_id, payload
  )
  values (
    v_actor_id, v_pkg.organization_id, 'developer.employee_package.issued', 'SUCCESS', p_correlation_id, v_response
  );

  return v_response;
end;
$$;
alter function internal.issue_employee_release_package(uuid,text,uuid,timestamptz,text,text,text,text) owner to postgres;
revoke all on function internal.issue_employee_release_package(uuid,text,uuid,timestamptz,text,text,text,text) from public, anon, authenticated;
grant execute on function internal.issue_employee_release_package(uuid,text,uuid,timestamptz,text,text,text,text) to zoon_employee_writer;

-- ── 7. RLS and strict least-privilege grants ─────────────────────────────────
alter table developer.employee_release_packages enable row level security;
alter table developer.employee_release_package_components enable row level security;
alter table developer.employee_release_package_transitions enable row level security;

revoke all on developer.employee_release_packages from public, anon, authenticated, zoon_employee_writer;
revoke all on developer.employee_release_package_components from public, anon, authenticated, zoon_employee_writer;
revoke all on developer.employee_release_package_transitions from public, anon, authenticated, zoon_employee_writer;

grant usage on schema developer, internal to zoon_employee_reader;
grant usage on schema internal to zoon_employee_writer;

grant select on developer.employee_release_packages to zoon_employee_reader;
grant select on developer.employee_release_package_components to zoon_employee_reader;
grant select on developer.employee_release_package_transitions to zoon_employee_reader;

create policy emp_pkg_reader_select on developer.employee_release_packages
  for select to zoon_employee_reader
  using (internal.can_read_employee_package(organization_id));

create policy emp_pkg_comp_reader_select on developer.employee_release_package_components
  for select to zoon_employee_reader
  using (internal.can_read_employee_package(organization_id));

create policy emp_pkg_tx_reader_select on developer.employee_release_package_transitions
  for select to zoon_employee_reader
  using (internal.can_read_employee_package(organization_id));

commit;
