-- ZOON Component Registry v1.2 — P3-2 Persistent Database Draft
-- STATUS: SOURCE DRAFT ONLY. NOT AN APPLIED SUPABASE MIGRATION.
-- Target testing: Disposable PostgreSQL 17 CI instance only.
--
-- Guarantees:
-- 1. Five canonical component types only (no DIGITAL_EMPLOYEE / EmployeeReleasePackage).
-- 2. Immutable canonical_payload_text (UTF-8 text, NEVER jsonb) <= 256 KiB, or external content_storage_ref.
-- 3. Post-VALIDATED immutability enforced by database triggers.
-- 4. Append-only releases, transitions, and historical signatures (DELETE/TRUNCATE blocked).
-- 5. Multi-signature key rotation support without deleting prior signatures.
-- 6. Zero private keys or provider secrets stored in database tables.
-- 7. Separate writer, reader, and trust-anchor-admin roles; writer has ZERO direct table grants.
-- 8. Every SECURITY DEFINER function pins search_path, verifies actor from verified
--    request.jwt.claim.sub / auth.uid() -> identity.auth_identities -> identity.users,
--    and rejects actor/organization spoofing.
-- 9. Signing permission (platform.components.sign) is strictly separate from publishing
--    permission (platform.components.publish).
-- 10. DEPRECATED -> RETIRED fails closed until an authoritative eligibility verifier exists.

begin;

-- ── 1. Isolated roles (no LOGIN provisioned in source draft) ─────────────────
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'zoon_component_reader') then
    create role zoon_component_reader nologin inherit nosuperuser nocreatedb
      nocreaterole noreplication nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'zoon_component_writer') then
    create role zoon_component_writer nologin inherit nosuperuser nocreatedb
      nocreaterole noreplication nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'zoon_trust_anchor_admin') then
    create role zoon_trust_anchor_admin nologin inherit nosuperuser nocreatedb
      nocreaterole noreplication nobypassrls;
  end if;
end
$$;

-- ── 2. Proposed permission catalog entries (NOT applied to remote Supabase) ──
insert into identity.permission_catalog(permission_key, scope, description)
values
  ('developer.components.manage',   'ORGANIZATION', 'Create and update DRAFT component releases within own organization'),
  ('developer.components.validate', 'ORGANIZATION', 'Validate and freeze component release legal payload within own organization'),
  ('developer.components.deprecate','ORGANIZATION', 'Deprecate published component releases within own organization'),
  ('developer.components.resolve',  'ORGANIZATION', 'Resolve component releases visible to own organization'),
  ('platform.components.sign',      'PLATFORM',     'Attach cryptographic signature record to VALIDATED component release'),
  ('platform.components.publish',   'PLATFORM',     'Publish a SIGNED component release independently of signing authority'),
  ('platform.components.revoke',    'PLATFORM',     'Emergency revocation of component releases'),
  ('platform.components.retire',    'PLATFORM',     'Retire DEPRECATED releases when eligibility verifier clears'),
  ('platform.components.resolve',   'PLATFORM',     'Resolve platform-internal and marketplace component releases'),
  ('platform.trust_anchors.manage', 'PLATFORM',     'Register, deprecate, and revoke public signing trust anchors')
on conflict (permission_key) do update
set description = excluded.description
where identity.permission_catalog.scope = excluded.scope;

-- ── 3. Persistent tables ─────────────────────────────────────────────────────
create table developer.components (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references identity.organizations(id) on delete restrict,
  publisher_key text not null check (publisher_key ~ '^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$'),
  component_type text not null check (component_type in ('Agent', 'Tool', 'Skill', 'Workflow', 'Swarm')),
  component_key text not null check (
    length(component_key) between 2 and 120
    and component_key ~ '^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$'
  ),
  display_name text not null check (length(trim(display_name)) between 2 and 120),
  description text not null check (length(trim(description)) between 1 and 2000),
  created_by_user_id uuid not null references identity.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_components_identity unique (organization_id, component_type, component_key),
  constraint uq_components_composite_ref unique (id, organization_id, component_type, component_key)
);

create table developer.component_releases (
  id uuid primary key default gen_random_uuid(),
  component_id uuid not null,
  organization_id uuid not null,
  publisher_key text not null check (publisher_key ~ '^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$'),
  component_type text not null check (component_type in ('Agent', 'Tool', 'Skill', 'Workflow', 'Swarm')),
  component_key text not null,
  version text not null check (
    length(version) <= 64
    and version ~ '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?(\+[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$'
  ),
  lifecycle_state text not null default 'DRAFT' check (
    lifecycle_state in ('DRAFT', 'VALIDATED', 'SIGNED', 'PUBLISHED', 'DEPRECATED', 'REVOKED', 'RETIRED')
  ),
  payload_format text not null default 'ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2' check (
    payload_format = 'ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2'
  ),
  -- Canonical UTF-8 text from serializeCanonicalJsonV12 (NEVER jsonb)
  canonical_payload_text text check (
    canonical_payload_text is null
    or (length(trim(canonical_payload_text)) > 0 and octet_length(canonical_payload_text) <= 262144)
  ),
  content_storage_ref text check (
    content_storage_ref is null
    or (length(trim(content_storage_ref)) between 3 and 512)
  ),
  legal_payload_digest text check (legal_payload_digest is null or legal_payload_digest ~ '^[a-f0-9]{64}$'),
  dependency_closure_status text not null check (dependency_closure_status in ('EMPTY', 'SEALED')),
  dependency_closure_digest text check (dependency_closure_digest is null or dependency_closure_digest ~ '^[a-f0-9]{64}$'),
  executable_mode text not null check (executable_mode in ('NOT_APPLICABLE', 'EXECUTABLE')),
  source_digest text check (source_digest is null or source_digest ~ '^[a-f0-9]{64}$'),
  artifact_digest text check (artifact_digest is null or artifact_digest ~ '^[a-f0-9]{64}$'),
  executable_material_json jsonb not null check (jsonb_typeof(executable_material_json) = 'object'),
  capability_contract_json jsonb not null check (jsonb_typeof(capability_contract_json) = 'object'),
  rights_scope_json jsonb not null check (jsonb_typeof(rights_scope_json) = 'object'),
  visibility text not null check (visibility in ('PRIVATE_ORG', 'PLATFORM_INTERNAL', 'MARKETPLACE_LISTED')),
  allowed_organization_ids uuid[] not null default '{}',
  validated_at timestamptz,
  created_by_user_id uuid not null references identity.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_release_component_identity
    foreign key (component_id, organization_id, component_type, component_key)
    references developer.components(id, organization_id, component_type, component_key)
    on delete restrict,
  constraint uq_release_org_type_key_version unique (organization_id, component_type, component_key, version),
  constraint uq_release_component_version unique (component_id, version),
  constraint uq_release_id_org unique (id, organization_id),
  constraint ck_release_payload_source_exclusive check (
    (canonical_payload_text is not null) <> (content_storage_ref is not null)
  ),
  constraint ck_release_closure_digest check (
    (dependency_closure_status = 'EMPTY' and dependency_closure_digest is null)
    or (dependency_closure_status = 'SEALED' and dependency_closure_digest is not null)
  ),
  constraint ck_release_executable_digests check (
    (executable_mode = 'NOT_APPLICABLE' and source_digest is null and artifact_digest is null)
    or (executable_mode = 'EXECUTABLE' and source_digest is not null and artifact_digest is not null)
  ),
  constraint ck_release_post_validation_required check (
    (lifecycle_state = 'DRAFT' and validated_at is null)
    or (lifecycle_state <> 'DRAFT' and validated_at is not null and legal_payload_digest is not null)
  ),
  constraint ck_release_visibility_matches_rights_json check (
    rights_scope_json->>'visibility' = visibility
  )
);

create table developer.component_release_transitions (
  transition_id uuid primary key,
  release_id uuid not null,
  organization_id uuid not null,
  previous_state text check (
    previous_state is null
    or previous_state in ('DRAFT', 'VALIDATED', 'SIGNED', 'PUBLISHED', 'DEPRECATED', 'REVOKED', 'RETIRED')
  ),
  next_state text not null check (
    next_state in ('DRAFT', 'VALIDATED', 'SIGNED', 'PUBLISHED', 'DEPRECATED', 'REVOKED', 'RETIRED')
  ),
  actor_user_id uuid not null references identity.users(id) on delete restrict,
  actor_role text not null check (
    actor_role in ('DEVELOPER_AUTHOR', 'ORGANIZATION_ADMIN', 'PLATFORM_SECURITY', 'PLATFORM_OWNER', 'SYSTEM_AUTHORITY')
  ),
  occurred_at timestamptz not null,
  reason text check (reason is null or length(trim(reason)) between 1 and 1000),
  revocation_scope text check (
    revocation_scope is null
    or revocation_scope in ('VERSION_ONLY', 'COMPONENT_SERIES', 'ORGANIZATION_PUBLISHER', 'EMERGENCY_GLOBAL')
  ),
  revocation_without_full_notification boolean not null default false,
  constraint fk_transition_release_org
    foreign key (release_id, organization_id)
    references developer.component_releases(id, organization_id)
    on delete restrict,
  constraint ck_transition_initial_state check (
    (previous_state is null and next_state = 'DRAFT')
    or (previous_state is not null and next_state <> 'DRAFT')
  ),
  constraint ck_transition_revocation_fields check (
    (
      next_state = 'REVOKED'
      and reason is not null and length(trim(reason)) >= 5
      and revocation_scope is not null
    )
    or (
      next_state <> 'REVOKED'
      and revocation_scope is null
      and revocation_without_full_notification = false
    )
  ),
  constraint ck_transition_governance_reason check (
    next_state not in ('DEPRECATED', 'RETIRED')
    or (reason is not null and length(trim(reason)) >= 3)
  )
);

create index ix_component_transitions_release_time
  on developer.component_release_transitions(release_id, occurred_at desc);

create table platform.signing_trust_anchors (
  id uuid primary key default gen_random_uuid(),
  issuer text not null check (issuer = 'ZOON_CERTIFICATION_AUTHORITY'),
  key_ref_id text not null check (length(trim(key_ref_id)) between 2 and 200),
  key_version integer not null check (key_version >= 1),
  algorithm text not null check (algorithm = 'ED25519_BASE64'),
  purpose text not null check (purpose = 'artifact-signing'),
  environment text not null check (environment in ('development', 'test', 'staging', 'production')),
  allowed_provider_id text not null check (length(trim(allowed_provider_id)) between 2 and 120),
  public_key_pem text not null check (public_key_pem like '-----BEGIN PUBLIC KEY-----%'),
  public_key_fingerprint text not null check (public_key_fingerprint ~ '^[a-f0-9]{64}$'),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'DEPRECATED', 'REVOKED')),
  created_by_user_id uuid not null references identity.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  rotated_at timestamptz,
  revoked_at timestamptz,
  constraint uq_trust_anchor_ref_ver_env unique (key_ref_id, key_version, environment),
  constraint ck_trust_anchor_no_private_key check (public_key_pem not ilike '%PRIVATE KEY%'),
  constraint ck_trust_anchor_status_timestamps check (
    (status = 'ACTIVE' and rotated_at is null and revoked_at is null)
    or (status = 'DEPRECATED' and rotated_at is not null and revoked_at is null)
    or (status = 'REVOKED' and revoked_at is not null)
  )
);

create table platform.component_release_signatures (
  id uuid primary key default gen_random_uuid(),
  release_id uuid not null,
  organization_id uuid not null,
  certification_id uuid not null unique,
  publisher_organization_id uuid not null references identity.organizations(id) on delete restrict,
  publisher_key text not null check (publisher_key ~ '^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$'),
  digest_algorithm text not null check (digest_algorithm = 'SHA-256'),
  signed_legal_payload_digest text not null check (signed_legal_payload_digest ~ '^[a-f0-9]{64}$'),
  signature_algorithm text not null check (signature_algorithm = 'ED25519_BASE64'),
  trust_anchor_id uuid not null references platform.signing_trust_anchors(id) on delete restrict,
  key_ref_id text not null,
  key_version integer not null check (key_version >= 1),
  provider_id text not null check (length(trim(provider_id)) between 2 and 120),
  provider_environment text not null check (provider_environment in ('development', 'test', 'staging', 'production')),
  trust_level text not null check (
    trust_level in ('NON_PRODUCTION_LOCAL', 'NON_PRODUCTION_STAGING', 'UNTRUSTED_PROVIDER', 'PRODUCTION_PROVIDER')
  ),
  -- Canonical serialized ArtifactCertificationEnvelopeV1 stored strictly OUTSIDE legal payload
  certification_envelope_text text not null check (
    length(trim(certification_envelope_text)) > 0
    and octet_length(certification_envelope_text) <= 65536
  ),
  signed_by_user_id uuid not null references identity.users(id) on delete restrict,
  signed_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint fk_signature_release_org
    foreign key (release_id, organization_id)
    references developer.component_releases(id, organization_id)
    on delete restrict,
  constraint ck_signature_publisher_org_matches check (publisher_organization_id = organization_id),
  constraint uq_release_trust_anchor unique (release_id, trust_anchor_id)
);

-- ── 4. Integrity & append-only triggers ──────────────────────────────────────
create or replace function internal.is_valid_component_transition(
  p_from text,
  p_to text
)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select case
    when p_from = 'DRAFT'      and p_to = 'VALIDATED' then true
    when p_from = 'VALIDATED'  and p_to = 'SIGNED' then true
    when p_from = 'SIGNED'     and p_to in ('PUBLISHED', 'REVOKED') then true
    when p_from = 'PUBLISHED'  and p_to in ('DEPRECATED', 'REVOKED') then true
    when p_from = 'DEPRECATED' and p_to in ('REVOKED', 'RETIRED') then true
    else false
  end;
$$;

create or replace function internal.reject_registry_delete_or_truncate()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception 'COMPONENT_REGISTRY_RECORDS_ARE_NON_DELETABLE';
end;
$$;

create or replace function internal.reject_registry_update_or_delete()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception 'COMPONENT_REGISTRY_LEDGER_IS_APPEND_ONLY';
end;
$$;

create or replace function developer.enforce_component_release_immutability()
returns trigger
language plpgsql
set search_path = pg_catalog, internal
as $$
begin
  if old.lifecycle_state in ('REVOKED', 'RETIRED') then
    raise exception 'TERMINAL_STATE_LOCKED';
  end if;

  if new.lifecycle_state <> old.lifecycle_state
     and not internal.is_valid_component_transition(old.lifecycle_state, new.lifecycle_state) then
    raise exception 'INVALID_STATE_TRANSITION';
  end if;

  if old.lifecycle_state <> 'DRAFT' then
    if new.id is distinct from old.id
       or new.component_id is distinct from old.component_id
       or new.organization_id is distinct from old.organization_id
       or new.publisher_key is distinct from old.publisher_key
       or new.component_type is distinct from old.component_type
       or new.component_key is distinct from old.component_key
       or new.version is distinct from old.version
       or new.payload_format is distinct from old.payload_format
       or new.canonical_payload_text is distinct from old.canonical_payload_text
       or new.content_storage_ref is distinct from old.content_storage_ref
       or new.legal_payload_digest is distinct from old.legal_payload_digest
       or new.dependency_closure_status is distinct from old.dependency_closure_status
       or new.dependency_closure_digest is distinct from old.dependency_closure_digest
       or new.executable_mode is distinct from old.executable_mode
       or new.source_digest is distinct from old.source_digest
       or new.artifact_digest is distinct from old.artifact_digest
       or new.executable_material_json is distinct from old.executable_material_json
       or new.capability_contract_json is distinct from old.capability_contract_json
       or new.rights_scope_json is distinct from old.rights_scope_json
       or new.visibility is distinct from old.visibility
       or new.allowed_organization_ids is distinct from old.allowed_organization_ids
       or new.validated_at is distinct from old.validated_at
       or new.created_by_user_id is distinct from old.created_by_user_id
       or new.created_at is distinct from old.created_at then
      raise exception 'IMMUTABLE_POST_VALIDATION_MUTATION';
    end if;
  end if;

  return new;
end;
$$;

create or replace function platform.enforce_trust_anchor_immutability()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if new.id is distinct from old.id
     or new.issuer is distinct from old.issuer
     or new.key_ref_id is distinct from old.key_ref_id
     or new.key_version is distinct from old.key_version
     or new.algorithm is distinct from old.algorithm
     or new.purpose is distinct from old.purpose
     or new.environment is distinct from old.environment
     or new.allowed_provider_id is distinct from old.allowed_provider_id
     or new.public_key_pem is distinct from old.public_key_pem
     or new.public_key_fingerprint is distinct from old.public_key_fingerprint
     or new.created_by_user_id is distinct from old.created_by_user_id
     or new.created_at is distinct from old.created_at then
    raise exception 'TRUST_ANCHOR_MATERIAL_IS_IMMUTABLE';
  end if;

  if old.status = 'REVOKED' and new.status <> 'REVOKED' then
    raise exception 'TRUST_ANCHOR_REVOKED_IS_TERMINAL';
  end if;
  if old.status = 'DEPRECATED' and new.status = 'ACTIVE' then
    raise exception 'TRUST_ANCHOR_INVALID_STATUS_TRANSITION';
  end if;

  return new;
end;
$$;

create trigger trg_component_releases_immutability
before update on developer.component_releases
for each row execute function developer.enforce_component_release_immutability();

create trigger trg_component_releases_no_delete
before delete on developer.component_releases
for each row execute function internal.reject_registry_delete_or_truncate();

create trigger trg_component_releases_no_truncate
before truncate on developer.component_releases
for each statement execute function internal.reject_registry_delete_or_truncate();

create trigger trg_component_transitions_append_only
before update or delete on developer.component_release_transitions
for each row execute function internal.reject_registry_update_or_delete();

create trigger trg_component_transitions_no_truncate
before truncate on developer.component_release_transitions
for each statement execute function internal.reject_registry_delete_or_truncate();

create trigger trg_component_signatures_append_only
before update or delete on platform.component_release_signatures
for each row execute function internal.reject_registry_update_or_delete();

create trigger trg_component_signatures_no_truncate
before truncate on platform.component_release_signatures
for each statement execute function internal.reject_registry_delete_or_truncate();

create trigger trg_trust_anchors_immutability
before update on platform.signing_trust_anchors
for each row execute function platform.enforce_trust_anchor_immutability();

create trigger trg_trust_anchors_no_delete
before delete on platform.signing_trust_anchors
for each row execute function internal.reject_registry_delete_or_truncate();

create trigger trg_trust_anchors_no_truncate
before truncate on platform.signing_trust_anchors
for each statement execute function internal.reject_registry_delete_or_truncate();

-- ── 5. Verified actor resolution (matches Zoon request.jwt.claim.sub / auth.uid()) ──
create or replace function internal.resolve_component_actor_user_id()
returns uuid
language plpgsql
stable
security definer
set search_path = pg_catalog, identity, auth
as $$
declare
  v_auth_uid uuid;
  v_user_id uuid;
begin
  v_auth_uid := auth.uid();
  if v_auth_uid is null then
    raise exception 'COMPONENT_ACTOR_AUTH_REQUIRED';
  end if;

  select actor.id into v_user_id
  from identity.auth_identities ai
  join identity.users actor on actor.id = ai.user_id
  where ai.auth_user_id = v_auth_uid
    and ai.email_verified = true
    and actor.status = 'ACTIVE'
  limit 1;

  if v_user_id is null then
    raise exception 'COMPONENT_ACTOR_NOT_ACTIVE_OR_UNVERIFIED';
  end if;

  return v_user_id;
end;
$$;
alter function internal.resolve_component_actor_user_id() owner to postgres;
revoke all on function internal.resolve_component_actor_user_id() from public, anon, authenticated;

create or replace function internal.has_component_permission(
  p_actor_user_id uuid,
  p_permission_key text,
  p_permission_scope text,
  p_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, identity
as $$
  select case
    when p_permission_scope = 'PLATFORM' then exists (
      select 1
      from identity.platform_role_assignments pra
      join identity.platform_roles pr on pr.id = pra.role_id
      join identity.platform_role_permissions prp on prp.role_id = pr.id
      join identity.permission_catalog pc
        on pc.id = prp.permission_id and pc.scope = prp.permission_scope
      where pra.user_id = p_actor_user_id
        and pra.revoked_at is null
        and (pra.expires_at is null or pra.expires_at > now())
        and pc.scope = 'PLATFORM'
        and pc.permission_key = p_permission_key
    )
    when p_permission_scope = 'ORGANIZATION' and p_organization_id is not null then exists (
      select 1
      from identity.organization_memberships om
      join identity.membership_role_assignments mra
        on mra.membership_id = om.id and mra.organization_id = om.organization_id
      join identity.role_permissions rp
        on rp.role_id = mra.role_id and rp.organization_id = om.organization_id
      join identity.permission_catalog pc
        on pc.id = rp.permission_id and pc.scope = rp.permission_scope
      where om.user_id = p_actor_user_id
        and om.organization_id = p_organization_id
        and om.status = 'ACTIVE'
        and om.ended_at is null
        and mra.revoked_at is null
        and pc.scope = 'ORGANIZATION'
        and pc.permission_key = p_permission_key
    )
    else false
  end;
$$;
alter function internal.has_component_permission(uuid, text, text, uuid) owner to postgres;
revoke all on function internal.has_component_permission(uuid, text, text, uuid) from public, anon, authenticated;

-- ── 6. Reader RLS helper ─────────────────────────────────────────────────────
create or replace function internal.can_read_component_release(
  p_organization_id uuid,
  p_visibility text,
  p_allowed_orgs uuid[],
  p_lifecycle_state text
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

  if p_visibility = 'MARKETPLACE_LISTED' and p_lifecycle_state in ('PUBLISHED', 'DEPRECATED') then
    return true;
  end if;

  if internal.has_component_permission(v_actor_id, 'platform.components.resolve', 'PLATFORM', null)
     and p_visibility in ('PLATFORM_INTERNAL', 'MARKETPLACE_LISTED') then
    return true;
  end if;

  if internal.has_component_permission(v_actor_id, 'developer.components.resolve', 'ORGANIZATION', p_organization_id) then
    return true;
  end if;

  if p_lifecycle_state in ('PUBLISHED', 'DEPRECATED')
     and p_allowed_orgs is not null
     and exists (
       select 1
       from unnest(p_allowed_orgs) as allowed_org
       where internal.has_component_permission(v_actor_id, 'developer.components.resolve', 'ORGANIZATION', allowed_org)
     ) then
    return true;
  end if;

  return false;
end;
$$;
alter function internal.can_read_component_release(uuid, text, uuid[], text) owner to postgres;
revoke all on function internal.can_read_component_release(uuid, text, uuid[], text) from public, anon, authenticated;
grant execute on function internal.can_read_component_release(uuid, text, uuid[], text) to zoon_component_reader;

-- ── 7. SECURITY DEFINER narrow write functions (NO direct table grants for writer) ──
create or replace function internal.create_component_release_draft(
  p_organization_id uuid,
  p_publisher_key text,
  p_component_type text,
  p_component_key text,
  p_version text,
  p_display_name text,
  p_description text,
  p_canonical_payload_text text,
  p_content_storage_ref text,
  p_dependency_closure_status text,
  p_dependency_closure_digest text,
  p_executable_mode text,
  p_source_digest text,
  p_artifact_digest text,
  p_executable_material_json jsonb,
  p_capability_contract_json jsonb,
  p_rights_scope_json jsonb,
  p_visibility text,
  p_allowed_organization_ids uuid[],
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
  v_component_id uuid;
  v_release_id uuid;
  v_existing_receipt internal.idempotency_receipts%rowtype;
  v_response jsonb;
begin
  v_actor_id := internal.resolve_component_actor_user_id();
  if not internal.has_component_permission(v_actor_id, 'developer.components.manage', 'ORGANIZATION', p_organization_id) then
    raise exception 'COMPONENT_AUTHORIZATION_DENIED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_actor_id::text || ':component.draft.create:' || p_idempotency_key, 0));

  select * into v_existing_receipt
  from internal.idempotency_receipts
  where actor_user_id = v_actor_id
    and operation_key = 'component.draft.create'
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing_receipt.request_hash <> p_request_hash then
      raise exception 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_existing_receipt.response_payload;
  end if;

  insert into developer.components(
    organization_id, publisher_key, component_type, component_key,
    display_name, description, created_by_user_id
  )
  values (
    p_organization_id, p_publisher_key, p_component_type, p_component_key,
    p_display_name, p_description, v_actor_id
  )
  on conflict (organization_id, component_type, component_key)
  do update set updated_at = now()
  returning id into v_component_id;

  insert into developer.component_releases(
    component_id, organization_id, publisher_key, component_type, component_key, version,
    lifecycle_state, canonical_payload_text, content_storage_ref,
    dependency_closure_status, dependency_closure_digest,
    executable_mode, source_digest, artifact_digest,
    executable_material_json, capability_contract_json, rights_scope_json,
    visibility, allowed_organization_ids, created_by_user_id
  )
  values (
    v_component_id, p_organization_id, p_publisher_key, p_component_type, p_component_key, p_version,
    'DRAFT', p_canonical_payload_text, p_content_storage_ref,
    p_dependency_closure_status, p_dependency_closure_digest,
    p_executable_mode, p_source_digest, p_artifact_digest,
    p_executable_material_json, p_capability_contract_json, p_rights_scope_json,
    p_visibility, coalesce(p_allowed_organization_ids, '{}'), v_actor_id
  )
  returning id into v_release_id;

  insert into developer.component_release_transitions(
    transition_id, release_id, organization_id, previous_state, next_state,
    actor_user_id, actor_role, occurred_at, reason
  )
  values (
    p_transition_id, v_release_id, p_organization_id, null, 'DRAFT',
    v_actor_id, 'DEVELOPER_AUTHOR', p_occurred_at, 'Initial draft created'
  );

  v_response := jsonb_build_object(
    'componentId', v_component_id,
    'releaseId', v_release_id,
    'lifecycleState', 'DRAFT'
  );

  insert into internal.idempotency_receipts(
    actor_user_id, operation_key, idempotency_key, request_hash, organization_id, response_payload
  )
  values (
    v_actor_id, 'component.draft.create', p_idempotency_key, p_request_hash, p_organization_id, v_response
  );

  insert into governance.audit_events(
    actor_user_id, organization_id, event_key, outcome, correlation_id, payload
  )
  values (
    v_actor_id, p_organization_id, 'component.release.draft_created', 'SUCCESS', p_correlation_id, v_response
  );

  return v_response;
end;
$$;
alter function internal.create_component_release_draft(uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb,jsonb,jsonb,text,uuid[],uuid,timestamptz,text,text,text) owner to postgres;
revoke all on function internal.create_component_release_draft(uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb,jsonb,jsonb,text,uuid[],uuid,timestamptz,text,text,text) from public, anon, authenticated;
grant execute on function internal.create_component_release_draft(uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb,jsonb,jsonb,text,uuid[],uuid,timestamptz,text,text,text) to zoon_component_writer;

create or replace function internal.transition_component_release_state(
  p_release_id uuid,
  p_target_state text,
  p_legal_payload_digest text,
  p_transition_id uuid,
  p_occurred_at timestamptz,
  p_reason text,
  p_revocation_scope text,
  p_revocation_without_full_notification boolean,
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
  v_release developer.component_releases%rowtype;
  v_last_occurred timestamptz;
  v_actor_role text;
  v_existing_receipt internal.idempotency_receipts%rowtype;
  v_has_matching_sig boolean;
  v_response jsonb;
begin
  v_actor_id := internal.resolve_component_actor_user_id();

  select * into v_release
  from developer.component_releases
  where id = p_release_id
  for update;

  if not found then
    raise exception 'COMPONENT_RELEASE_NOT_FOUND';
  end if;

  -- Separate authorization strictly per transition
  if p_target_state = 'VALIDATED' then
    if not internal.has_component_permission(v_actor_id, 'developer.components.validate', 'ORGANIZATION', v_release.organization_id) then
      raise exception 'COMPONENT_AUTHORIZATION_DENIED';
    end if;
    v_actor_role := 'DEVELOPER_AUTHOR';
  elsif p_target_state = 'SIGNED' then
    raise exception 'USE_SIGN_COMPONENT_RELEASE_FUNCTION';
  elsif p_target_state = 'PUBLISHED' then
    if not internal.has_component_permission(v_actor_id, 'platform.components.publish', 'PLATFORM', null) then
      raise exception 'COMPONENT_AUTHORIZATION_DENIED';
    end if;
    v_actor_role := 'PLATFORM_SECURITY';
  elsif p_target_state = 'DEPRECATED' then
    if not internal.has_component_permission(v_actor_id, 'developer.components.deprecate', 'ORGANIZATION', v_release.organization_id) then
      raise exception 'COMPONENT_AUTHORIZATION_DENIED';
    end if;
    v_actor_role := 'ORGANIZATION_ADMIN';
  elsif p_target_state = 'REVOKED' then
    if not internal.has_component_permission(v_actor_id, 'platform.components.revoke', 'PLATFORM', null) then
      raise exception 'COMPONENT_AUTHORIZATION_DENIED';
    end if;
    v_actor_role := 'PLATFORM_SECURITY';
  elsif p_target_state = 'RETIRED' then
    if not internal.has_component_permission(v_actor_id, 'platform.components.retire', 'PLATFORM', null) then
      raise exception 'COMPONENT_AUTHORIZATION_DENIED';
    end if;
    -- Fail closed until an authoritative retirement eligibility verifier exists
    raise exception 'RETIREMENT_ELIGIBILITY_VERIFICATION_UNAVAILABLE';
  else
    raise exception 'INVALID_STATE_TRANSITION';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_actor_id::text || ':component.release.transition:' || p_idempotency_key, 0));

  select * into v_existing_receipt
  from internal.idempotency_receipts
  where actor_user_id = v_actor_id
    and operation_key = 'component.release.transition'
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing_receipt.request_hash <> p_request_hash then
      raise exception 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_existing_receipt.response_payload;
  end if;

  if not internal.is_valid_component_transition(v_release.lifecycle_state, p_target_state) then
    raise exception 'INVALID_STATE_TRANSITION';
  end if;

  select max(occurred_at) into v_last_occurred
  from developer.component_release_transitions
  where release_id = v_release.id;

  if v_last_occurred is not null and p_occurred_at < v_last_occurred then
    raise exception 'NON_MONOTONIC_TIMESTAMP';
  end if;

  if p_target_state = 'PUBLISHED' then
    select exists (
      select 1
      from platform.component_release_signatures s
      join platform.signing_trust_anchors a on a.id = s.trust_anchor_id
      where s.release_id = v_release.id
        and s.signed_legal_payload_digest = v_release.legal_payload_digest
        and a.status = 'ACTIVE'
    ) into v_has_matching_sig;

    if not v_has_matching_sig then
      raise exception 'VALID_ACTIVE_SIGNATURE_REQUIRED_FOR_PUBLISH';
    end if;
  end if;

  if p_target_state = 'VALIDATED' then
    if p_legal_payload_digest is null or p_legal_payload_digest !~ '^[a-f0-9]{64}$' then
      raise exception 'LEGAL_PAYLOAD_DIGEST_REQUIRED';
    end if;
    update developer.component_releases
    set lifecycle_state = 'VALIDATED',
        legal_payload_digest = p_legal_payload_digest,
        validated_at = p_occurred_at,
        updated_at = now()
    where id = v_release.id;
  else
    update developer.component_releases
    set lifecycle_state = p_target_state,
        updated_at = now()
    where id = v_release.id;
  end if;

  insert into developer.component_release_transitions(
    transition_id, release_id, organization_id, previous_state, next_state,
    actor_user_id, actor_role, occurred_at, reason, revocation_scope, revocation_without_full_notification
  )
  values (
    p_transition_id, v_release.id, v_release.organization_id, v_release.lifecycle_state, p_target_state,
    v_actor_id, v_actor_role, p_occurred_at, p_reason, p_revocation_scope, coalesce(p_revocation_without_full_notification, false)
  );

  v_response := jsonb_build_object(
    'releaseId', v_release.id,
    'previousState', v_release.lifecycle_state,
    'lifecycleState', p_target_state,
    'transitionId', p_transition_id
  );

  insert into internal.idempotency_receipts(
    actor_user_id, operation_key, idempotency_key, request_hash, organization_id, response_payload
  )
  values (
    v_actor_id, 'component.release.transition', p_idempotency_key, p_request_hash, v_release.organization_id, v_response
  );

  insert into governance.audit_events(
    actor_user_id, organization_id, event_key, outcome, correlation_id, payload
  )
  values (
    v_actor_id, v_release.organization_id, 'component.release.transitioned', 'SUCCESS', p_correlation_id, v_response
  );

  return v_response;
end;
$$;
alter function internal.transition_component_release_state(uuid,text,text,uuid,timestamptz,text,text,boolean,text,text,text) owner to postgres;
revoke all on function internal.transition_component_release_state(uuid,text,text,uuid,timestamptz,text,text,boolean,text,text,text) from public, anon, authenticated;
grant execute on function internal.transition_component_release_state(uuid,text,text,uuid,timestamptz,text,text,boolean,text,text,text) to zoon_component_writer;

create or replace function internal.sign_component_release(
  p_release_id uuid,
  p_certification_id uuid,
  p_trust_anchor_id uuid,
  p_signed_legal_payload_digest text,
  p_provider_id text,
  p_provider_environment text,
  p_trust_level text,
  p_certification_envelope_text text,
  p_signed_at timestamptz,
  p_transition_id uuid,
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
  v_release developer.component_releases%rowtype;
  v_anchor platform.signing_trust_anchors%rowtype;
  v_last_occurred timestamptz;
  v_existing_receipt internal.idempotency_receipts%rowtype;
  v_signature_id uuid;
  v_new_state text;
  v_response jsonb;
begin
  v_actor_id := internal.resolve_component_actor_user_id();
  if not internal.has_component_permission(v_actor_id, 'platform.components.sign', 'PLATFORM', null) then
    raise exception 'COMPONENT_AUTHORIZATION_DENIED';
  end if;

  select * into v_release
  from developer.component_releases
  where id = p_release_id
  for update;

  if not found then
    raise exception 'COMPONENT_RELEASE_NOT_FOUND';
  end if;

  if v_release.lifecycle_state not in ('VALIDATED', 'SIGNED', 'PUBLISHED', 'DEPRECATED') then
    raise exception 'INVALID_STATE_FOR_SIGNING';
  end if;

  if v_release.legal_payload_digest is distinct from p_signed_legal_payload_digest then
    raise exception 'LEGAL_PAYLOAD_DIGEST_MISMATCH';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_actor_id::text || ':component.release.sign:' || p_idempotency_key, 0));

  select * into v_existing_receipt
  from internal.idempotency_receipts
  where actor_user_id = v_actor_id
    and operation_key = 'component.release.sign'
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing_receipt.request_hash <> p_request_hash then
      raise exception 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_existing_receipt.response_payload;
  end if;

  select * into v_anchor
  from platform.signing_trust_anchors
  where id = p_trust_anchor_id;

  if not found or v_anchor.status <> 'ACTIVE' then
    raise exception 'TRUST_ANCHOR_NOT_ACTIVE';
  end if;
  if v_anchor.allowed_provider_id <> p_provider_id or v_anchor.environment <> p_provider_environment then
    raise exception 'PROVIDER_METADATA_MISMATCH';
  end if;

  insert into platform.component_release_signatures(
    release_id, organization_id, certification_id, publisher_organization_id, publisher_key,
    digest_algorithm, signed_legal_payload_digest, signature_algorithm, trust_anchor_id,
    key_ref_id, key_version, provider_id, provider_environment, trust_level,
    certification_envelope_text, signed_by_user_id, signed_at
  )
  values (
    v_release.id, v_release.organization_id, p_certification_id, v_release.organization_id, v_release.publisher_key,
    'SHA-256', p_signed_legal_payload_digest, 'ED25519_BASE64', v_anchor.id,
    v_anchor.key_ref_id, v_anchor.key_version, p_provider_id, p_provider_environment, p_trust_level,
    p_certification_envelope_text, v_actor_id, p_signed_at
  )
  returning id into v_signature_id;

  v_new_state := v_release.lifecycle_state;
  if v_release.lifecycle_state = 'VALIDATED' then
    select max(occurred_at) into v_last_occurred
    from developer.component_release_transitions
    where release_id = v_release.id;

    if v_last_occurred is not null and p_signed_at < v_last_occurred then
      raise exception 'NON_MONOTONIC_TIMESTAMP';
    end if;

    update developer.component_releases
    set lifecycle_state = 'SIGNED', updated_at = now()
    where id = v_release.id;

    insert into developer.component_release_transitions(
      transition_id, release_id, organization_id, previous_state, next_state,
      actor_user_id, actor_role, occurred_at, reason
    )
    values (
      p_transition_id, v_release.id, v_release.organization_id, 'VALIDATED', 'SIGNED',
      v_actor_id, 'PLATFORM_SECURITY', p_signed_at, 'Signed via approved trust anchor'
    );
    v_new_state := 'SIGNED';
  end if;

  v_response := jsonb_build_object(
    'signatureId', v_signature_id,
    'releaseId', v_release.id,
    'lifecycleState', v_new_state,
    'trustAnchorId', v_anchor.id
  );

  insert into internal.idempotency_receipts(
    actor_user_id, operation_key, idempotency_key, request_hash, organization_id, response_payload
  )
  values (
    v_actor_id, 'component.release.sign', p_idempotency_key, p_request_hash, v_release.organization_id, v_response
  );

  insert into governance.audit_events(
    actor_user_id, organization_id, event_key, outcome, correlation_id, payload
  )
  values (
    v_actor_id, v_release.organization_id, 'component.release.signed', 'SUCCESS', p_correlation_id, v_response
  );

  return v_response;
end;
$$;
alter function internal.sign_component_release(uuid,uuid,uuid,text,text,text,text,text,timestamptz,uuid,text,text,text) owner to postgres;
revoke all on function internal.sign_component_release(uuid,uuid,uuid,text,text,text,text,text,timestamptz,uuid,text,text,text) from public, anon, authenticated;
grant execute on function internal.sign_component_release(uuid,uuid,uuid,text,text,text,text,text,timestamptz,uuid,text,text,text) to zoon_component_writer;

create or replace function internal.register_signing_trust_anchor(
  p_key_ref_id text,
  p_key_version integer,
  p_environment text,
  p_allowed_provider_id text,
  p_public_key_pem text,
  p_public_key_fingerprint text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, identity, platform, internal
as $$
declare
  v_actor_id uuid;
  v_anchor_id uuid;
begin
  v_actor_id := internal.resolve_component_actor_user_id();
  if not internal.has_component_permission(v_actor_id, 'platform.trust_anchors.manage', 'PLATFORM', null) then
    raise exception 'TRUST_ANCHOR_AUTHORIZATION_DENIED';
  end if;

  insert into platform.signing_trust_anchors(
    issuer, key_ref_id, key_version, algorithm, purpose,
    environment, allowed_provider_id, public_key_pem, public_key_fingerprint,
    status, created_by_user_id
  )
  values (
    'ZOON_CERTIFICATION_AUTHORITY', p_key_ref_id, p_key_version, 'ED25519_BASE64', 'artifact-signing',
    p_environment, p_allowed_provider_id, p_public_key_pem, p_public_key_fingerprint,
    'ACTIVE', v_actor_id
  )
  returning id into v_anchor_id;

  return v_anchor_id;
end;
$$;
alter function internal.register_signing_trust_anchor(text,integer,text,text,text,text) owner to postgres;
revoke all on function internal.register_signing_trust_anchor(text,integer,text,text,text,text) from public, anon, authenticated;
grant execute on function internal.register_signing_trust_anchor(text,integer,text,text,text,text) to zoon_trust_anchor_admin;

-- ── 8. RLS and strict least-privilege grants ─────────────────────────────────
alter table developer.components enable row level security;
alter table developer.component_releases enable row level security;
alter table developer.component_release_transitions enable row level security;
alter table platform.signing_trust_anchors enable row level security;
alter table platform.component_release_signatures enable row level security;

revoke all on developer.components from public, anon, authenticated, zoon_component_writer, zoon_trust_anchor_admin;
revoke all on developer.component_releases from public, anon, authenticated, zoon_component_writer, zoon_trust_anchor_admin;
revoke all on developer.component_release_transitions from public, anon, authenticated, zoon_component_writer, zoon_trust_anchor_admin;
revoke all on platform.signing_trust_anchors from public, anon, authenticated, zoon_component_writer;
revoke all on platform.component_release_signatures from public, anon, authenticated, zoon_component_writer, zoon_trust_anchor_admin;

grant usage on schema developer, platform, internal to zoon_component_reader;
grant usage on schema internal to zoon_component_writer, zoon_trust_anchor_admin;

grant select (id, organization_id, publisher_key, component_type, component_key, display_name, description, created_by_user_id, created_at, updated_at)
  on developer.components to zoon_component_reader;
grant select (
  id, component_id, organization_id, publisher_key, component_type, component_key, version,
  lifecycle_state, payload_format, canonical_payload_text, content_storage_ref,
  legal_payload_digest, dependency_closure_status, dependency_closure_digest,
  executable_mode, source_digest, artifact_digest, executable_material_json,
  capability_contract_json, rights_scope_json, visibility, allowed_organization_ids,
  validated_at, created_by_user_id, created_at, updated_at
) on developer.component_releases to zoon_component_reader;
grant select (
  transition_id, release_id, organization_id, previous_state, next_state,
  actor_user_id, actor_role, occurred_at, reason, revocation_scope, revocation_without_full_notification
) on developer.component_release_transitions to zoon_component_reader;
grant select (
  id, issuer, key_ref_id, key_version, algorithm, purpose, environment,
  allowed_provider_id, public_key_pem, public_key_fingerprint, status, created_at, rotated_at, revoked_at
) on platform.signing_trust_anchors to zoon_component_reader;
grant select (
  id, release_id, organization_id, certification_id, publisher_organization_id, publisher_key,
  digest_algorithm, signed_legal_payload_digest, signature_algorithm, trust_anchor_id,
  key_ref_id, key_version, provider_id, provider_environment, trust_level,
  certification_envelope_text, signed_by_user_id, signed_at, created_at
) on platform.component_release_signatures to zoon_component_reader;

create or replace function internal.can_read_component(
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
    v_actor_id, 'developer.components.resolve', 'ORGANIZATION', p_organization_id
  );
end;
$$;
alter function internal.can_read_component(uuid) owner to postgres;
revoke all on function internal.can_read_component(uuid) from public, anon, authenticated;
grant execute on function internal.can_read_component(uuid) to zoon_component_reader;

create or replace function internal.can_read_trust_anchors()
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, identity, internal, auth
as $$
begin
  perform internal.resolve_component_actor_user_id();
  return true;
exception when others then
  return false;
end;
$$;
alter function internal.can_read_trust_anchors() owner to postgres;
revoke all on function internal.can_read_trust_anchors() from public, anon, authenticated;
grant execute on function internal.can_read_trust_anchors() to zoon_component_reader;

create policy components_reader_select on developer.components
  for select to zoon_component_reader
  using (
    exists (
      select 1 from developer.component_releases r
      where r.component_id = developer.components.id
        and internal.can_read_component_release(r.organization_id, r.visibility, r.allowed_organization_ids, r.lifecycle_state)
    )
    or internal.can_read_component(developer.components.organization_id)
  );

create policy component_releases_reader_select on developer.component_releases
  for select to zoon_component_reader
  using (internal.can_read_component_release(organization_id, visibility, allowed_organization_ids, lifecycle_state));

create policy component_transitions_reader_select on developer.component_release_transitions
  for select to zoon_component_reader
  using (
    exists (
      select 1 from developer.component_releases r
      where r.id = developer.component_release_transitions.release_id
        and internal.can_read_component_release(r.organization_id, r.visibility, r.allowed_organization_ids, r.lifecycle_state)
    )
  );

create policy trust_anchors_reader_select on platform.signing_trust_anchors
  for select to zoon_component_reader
  using (internal.can_read_trust_anchors());

create policy component_signatures_reader_select on platform.component_release_signatures
  for select to zoon_component_reader
  using (
    exists (
      select 1 from developer.component_releases r
      where r.id = platform.component_release_signatures.release_id
        and internal.can_read_component_release(r.organization_id, r.visibility, r.allowed_organization_ids, r.lifecycle_state)
    )
  );

commit;
