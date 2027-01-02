-- ZOON OS — P5-R3-A (F1): Developer Domain & Employee Release Permissions, Backfill & New-Org Seeding
-- STATUS: SOURCE DRAFT ONLY. NOT APPLIED TO REMOTE SUPABASE.
-- Target testing: Disposable PostgreSQL 17 CI instance only.
--
-- Prerequisites (exact order):
--   1. Applied baseline migrations 001..010 (011 optional; independent B2 reader)
--   2. docs/sql-drafts/p3_2_component_registry.draft.sql
--   3. docs/sql-drafts/p5_employee_release_packages.draft.sql
--   4. THIS draft (p5_r3_a_developer_permissions_and_backfill.draft.sql)
--
-- Architectural guarantees:
-- - Least-privilege ORGANIZATION-scoped matrix for all 6 developer/freelancer system roles.
-- - Strict separation of duties:
--     * DEVELOPER_ADMIN manages/verifies but CANNOT issue.
--     * DEVELOPER_ENGINEER manages drafts/components but CANNOT verify or issue.
--     * DEVELOPER_PUBLISHER verifies/issues but CANNOT author/manage drafts or components.
--     * DEVELOPER_AUDITOR is strictly read-only.
--     * PLATFORM_SECURITY_ADMIN signs/revokes/manages trust anchors but CANNOT publish.
--     * PLATFORM_OWNER / PLATFORM_ADMIN publish but CANNOT sign.
-- - Zero PLATFORM permissions granted to any organization role.
-- - Zero ORGANIZATION permissions granted to any platform role.
-- - Backfills all existing FREELANCER / DEVELOPER_COMPANY organizations idempotently.
-- - Updates internal.create_developer_organization so newly created organizations
--   receive the exact matrix atomically at creation time.
-- - Adds internal.resolve_developer_org_principal(uuid) (zoon_employee_reader only)
--   so server auth resolves active membership & ORGANIZATION permissions directly from DB.

begin;

-- ── 1. Ensure required permission catalog entries exist with exact scope ─────
insert into identity.permission_catalog(permission_key, scope, description)
values
  ('developer.components.resolve',  'ORGANIZATION', 'Resolve component releases visible to own organization'),
  ('developer.components.manage',   'ORGANIZATION', 'Create and update DRAFT component releases within own organization'),
  ('developer.components.validate', 'ORGANIZATION', 'Validate and freeze component release legal payload within own organization'),
  ('developer.components.deprecate','ORGANIZATION', 'Deprecate published component releases within own organization'),
  ('developer.employees.read',      'ORGANIZATION', 'Read employee release packages owned by the organization'),
  ('developer.employees.manage',    'ORGANIZATION', 'Create and update DRAFT employee release packages within the organization'),
  ('developer.employees.verify',    'ORGANIZATION', 'Verify and seal employee release package composition and digest'),
  ('developer.employees.issue',     'ORGANIZATION', 'Issue a verified immutable employee release package'),
  ('platform.components.resolve',   'PLATFORM',     'Resolve platform-internal and marketplace component releases'),
  ('platform.components.sign',      'PLATFORM',     'Attach cryptographic signature record to VALIDATED component release'),
  ('platform.components.publish',   'PLATFORM',     'Publish a SIGNED component release independently of signing authority'),
  ('platform.components.revoke',    'PLATFORM',     'Emergency revocation of component releases'),
  ('platform.components.retire',    'PLATFORM',     'Retire DEPRECATED releases when eligibility verifier clears'),
  ('platform.trust_anchors.manage', 'PLATFORM',     'Register, deprecate, and revoke public signing trust anchors')
on conflict (permission_key) do update
set description = excluded.description
where identity.permission_catalog.scope = excluded.scope;

-- Guard against scope mismatch on any existing row
do $$
declare
  v_bad integer;
begin
  select count(*) into v_bad
  from identity.permission_catalog
  where (
    permission_key in (
      'developer.components.resolve','developer.components.manage',
      'developer.components.validate','developer.components.deprecate',
      'developer.employees.read','developer.employees.manage',
      'developer.employees.verify','developer.employees.issue'
    ) and scope <> 'ORGANIZATION'
  ) or (
    permission_key in (
      'platform.components.resolve','platform.components.sign',
      'platform.components.publish','platform.components.revoke',
      'platform.components.retire','platform.trust_anchors.manage'
    ) and scope <> 'PLATFORM'
  );
  if v_bad <> 0 then
    raise exception 'F1_PERMISSION_CATALOG_SCOPE_MISMATCH';
  end if;
end
$$;

-- ── 2. Backfill existing FREELANCER & DEVELOPER_COMPANY organizations ────────
with org_role_matrix(role_key, permission_key) as (
  values
    -- FREELANCER_OWNER: full ORGANIZATION lifecycle for own org only (zero PLATFORM authority)
    ('FREELANCER_OWNER', 'developer.components.resolve'),
    ('FREELANCER_OWNER', 'developer.components.manage'),
    ('FREELANCER_OWNER', 'developer.components.validate'),
    ('FREELANCER_OWNER', 'developer.components.deprecate'),
    ('FREELANCER_OWNER', 'developer.employees.read'),
    ('FREELANCER_OWNER', 'developer.employees.manage'),
    ('FREELANCER_OWNER', 'developer.employees.verify'),
    ('FREELANCER_OWNER', 'developer.employees.issue'),

    -- DEVELOPER_OWNER: full ORGANIZATION lifecycle for own org only (zero PLATFORM authority)
    ('DEVELOPER_OWNER', 'developer.components.resolve'),
    ('DEVELOPER_OWNER', 'developer.components.manage'),
    ('DEVELOPER_OWNER', 'developer.components.validate'),
    ('DEVELOPER_OWNER', 'developer.components.deprecate'),
    ('DEVELOPER_OWNER', 'developer.employees.read'),
    ('DEVELOPER_OWNER', 'developer.employees.manage'),
    ('DEVELOPER_OWNER', 'developer.employees.verify'),
    ('DEVELOPER_OWNER', 'developer.employees.issue'),

    -- DEVELOPER_ADMIN: administers & verifies, CANNOT issue employee packages
    ('DEVELOPER_ADMIN', 'developer.components.resolve'),
    ('DEVELOPER_ADMIN', 'developer.components.manage'),
    ('DEVELOPER_ADMIN', 'developer.components.validate'),
    ('DEVELOPER_ADMIN', 'developer.components.deprecate'),
    ('DEVELOPER_ADMIN', 'developer.employees.read'),
    ('DEVELOPER_ADMIN', 'developer.employees.manage'),
    ('DEVELOPER_ADMIN', 'developer.employees.verify'),

    -- DEVELOPER_ENGINEER: builds/validates drafts; CANNOT deprecate, verify, or issue
    ('DEVELOPER_ENGINEER', 'developer.components.resolve'),
    ('DEVELOPER_ENGINEER', 'developer.components.manage'),
    ('DEVELOPER_ENGINEER', 'developer.components.validate'),
    ('DEVELOPER_ENGINEER', 'developer.employees.read'),
    ('DEVELOPER_ENGINEER', 'developer.employees.manage'),

    -- DEVELOPER_PUBLISHER: verifies & issues packages; CANNOT mutate drafts or components
    ('DEVELOPER_PUBLISHER', 'developer.components.resolve'),
    ('DEVELOPER_PUBLISHER', 'developer.employees.read'),
    ('DEVELOPER_PUBLISHER', 'developer.employees.verify'),
    ('DEVELOPER_PUBLISHER', 'developer.employees.issue'),

    -- DEVELOPER_AUDITOR: strictly read-only
    ('DEVELOPER_AUDITOR', 'developer.components.resolve'),
    ('DEVELOPER_AUDITOR', 'developer.employees.read')
)
insert into identity.role_permissions (organization_id, role_id, permission_id, permission_scope)
select o.id, r.id, pc.id, 'ORGANIZATION'
from identity.organizations o
join identity.organization_roles r
  on r.organization_id = o.id
join org_role_matrix m
  on m.role_key = r.role_key
join identity.permission_catalog pc
  on pc.permission_key = m.permission_key
 and pc.scope = 'ORGANIZATION'
where o.organization_type in ('FREELANCER', 'DEVELOPER_COMPANY')
on conflict (role_id, permission_id) do nothing;

-- ── 3. Platform role grants (strict separation: sign != publish; zero ORG grants) ──
with platform_role_matrix(role_key, permission_key) as (
  values
    ('PLATFORM_OWNER',            'platform.components.resolve'),
    ('PLATFORM_OWNER',            'platform.components.publish'),
    ('PLATFORM_OWNER',            'platform.components.revoke'),
    ('PLATFORM_OWNER',            'platform.components.retire'),
    ('PLATFORM_OWNER',            'platform.trust_anchors.manage'),

    ('PLATFORM_ADMIN',            'platform.components.resolve'),
    ('PLATFORM_ADMIN',            'platform.components.publish'),

    ('PLATFORM_SECURITY_ADMIN',   'platform.components.resolve'),
    ('PLATFORM_SECURITY_ADMIN',   'platform.components.sign'),
    ('PLATFORM_SECURITY_ADMIN',   'platform.components.revoke'),
    ('PLATFORM_SECURITY_ADMIN',   'platform.trust_anchors.manage'),

    ('PLATFORM_AUDITOR',          'platform.components.resolve'),
    ('PLATFORM_SUPPORT_READONLY', 'platform.components.resolve')
)
insert into identity.platform_role_permissions (role_id, permission_id, permission_scope)
select pr.id, pc.id, 'PLATFORM'
from platform_role_matrix m
join identity.platform_roles pr on pr.role_key = m.role_key
join identity.permission_catalog pc
  on pc.permission_key = m.permission_key
 and pc.scope = 'PLATFORM'
on conflict (role_id, permission_id) do nothing;

-- ── 4. Update internal.create_developer_organization for new organizations ──
create or replace function internal.create_developer_organization(
  p_name text,
  p_organization_type text,
  p_initial_owner_user_id uuid,
  p_slug_base text,
  p_idempotency_key text,
  p_request_hash text,
  p_correlation_id text,
  p_slug_mode text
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
  v_owner_has_verified_auth boolean;
  v_has_permission boolean;
  v_prior_hash text;
  v_prior_payload jsonb;
  v_slug_base text;
  v_slug_prefix text;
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

  if p_slug_mode is null or p_slug_mode not in ('EXPLICIT', 'AUTO') then
    raise exception 'INVALID_ORGANIZATION_SLUG_MODE' using errcode = '22023';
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

  v_slug_base := lower(nullif(btrim(p_slug_base), ''));
  if p_slug_mode = 'EXPLICIT' then
    if v_slug_base is null
       or length(v_slug_base) < 2
       or length(v_slug_base) > 48
       or v_slug_base !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
      raise exception 'INVALID_ORGANIZATION_SLUG' using errcode = '22023';
    end if;
  else
    if v_slug_base is not null and (
      length(v_slug_base) < 2
      or length(v_slug_base) > 48
      or v_slug_base !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    ) then
      raise exception 'INVALID_ORGANIZATION_SLUG' using errcode = '22023';
    end if;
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

  select u.status
    into v_owner_status
  from identity.users u
  where u.id = p_initial_owner_user_id;

  if v_owner_status is distinct from 'ACTIVE' then
    raise exception 'ACTIVE_INITIAL_OWNER_REQUIRED' using errcode = '22023';
  end if;

  select exists (
    select 1
    from identity.auth_identities ai
    where ai.user_id = p_initial_owner_user_id
      and ai.auth_user_id is not null
      and ai.email_verified = true
  ) into v_owner_has_verified_auth;

  if not v_owner_has_verified_auth then
    raise exception 'INITIAL_OWNER_AUTH_IDENTITY_REQUIRED' using errcode = '22023';
  end if;

  if p_slug_mode = 'EXPLICIT' then
    insert into identity.organizations (
      slug, name, organization_type, status, created_by
    ) values (
      v_slug_base, btrim(p_name), p_organization_type, 'ACTIVE', v_actor_user_id
    )
    on conflict (slug) do nothing
    returning id, slug into v_org_id, v_org_slug;

    if v_org_id is null then
      raise exception 'ORGANIZATION_SLUG_CONFLICT' using errcode = '23505';
    end if;
  else
    if v_slug_base is null then
      for v_attempt in 1..12 loop
        v_candidate_slug := 'org-' ||
          substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);

        insert into identity.organizations (
          slug, name, organization_type, status, created_by
        ) values (
          v_candidate_slug, btrim(p_name), p_organization_type, 'ACTIVE', v_actor_user_id
        )
        on conflict (slug) do nothing
        returning id, slug into v_org_id, v_org_slug;

        exit when v_org_id is not null;
      end loop;
    else
      v_slug_prefix := coalesce(
        nullif(rtrim(left(v_slug_base, 37), '-'), ''),
        'org'
      );

      for v_attempt in 1..12 loop
        if v_attempt = 1 then
          v_candidate_slug := v_slug_base;
        else
          v_candidate_slug := v_slug_prefix || '-' ||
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
    end if;

    if v_org_id is null then
      raise exception 'ORGANIZATION_SLUG_ALLOCATION_FAILED' using errcode = '23505';
    end if;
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
      (v_org_id, 'DEVELOPER_ADMIN', 'Developer Administrator', 'Organization administration and package verification without issuance', true),
      (v_org_id, 'DEVELOPER_ENGINEER', 'Developer Engineer', 'Component and employee draft authoring without verify/issue authority', true),
      (v_org_id, 'DEVELOPER_PUBLISHER', 'Developer Publisher', 'Employee package verification and issuance without draft mutation', true),
      (v_org_id, 'DEVELOPER_AUDITOR', 'Developer Auditor', 'Read-only component resolution and employee package evidence access', true);
  end if;

  -- Seed B1 + P3-2 + P5 least-privilege ORGANIZATION permissions atomically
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
          (v_role.role_key in ('FREELANCER_OWNER', 'DEVELOPER_OWNER')
            and pc.permission_key in (
              'developer.organization.manage', 'developer.members.manage',
              'developer.artifacts.read', 'developer.releases.read',
              'developer.components.resolve', 'developer.components.manage',
              'developer.components.validate', 'developer.components.deprecate',
              'developer.employees.read', 'developer.employees.manage',
              'developer.employees.verify', 'developer.employees.issue'
            ))
          or (v_role.role_key = 'DEVELOPER_ADMIN'
            and pc.permission_key in (
              'developer.organization.manage', 'developer.members.manage',
              'developer.artifacts.read', 'developer.releases.read',
              'developer.components.resolve', 'developer.components.manage',
              'developer.components.validate', 'developer.components.deprecate',
              'developer.employees.read', 'developer.employees.manage',
              'developer.employees.verify'
            ))
          or (v_role.role_key = 'DEVELOPER_ENGINEER'
            and pc.permission_key in (
              'developer.artifacts.read',
              'developer.components.resolve', 'developer.components.manage',
              'developer.components.validate',
              'developer.employees.read', 'developer.employees.manage'
            ))
          or (v_role.role_key = 'DEVELOPER_PUBLISHER'
            and pc.permission_key in (
              'developer.artifacts.read', 'developer.releases.read',
              'developer.components.resolve',
              'developer.employees.read', 'developer.employees.verify',
              'developer.employees.issue'
            ))
          or (v_role.role_key = 'DEVELOPER_AUDITOR'
            and pc.permission_key in (
              'developer.artifacts.read', 'developer.releases.read',
              'developer.components.resolve',
              'developer.employees.read'
            ))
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
      'slugMode', p_slug_mode,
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
  text, text, uuid, text, text, text, text, text
) owner to postgres;

revoke all on function internal.create_developer_organization(
  text, text, uuid, text, text, text, text, text
) from public, anon, authenticated, service_role;

grant execute on function internal.create_developer_organization(
  text, text, uuid, text, text, text, text, text
) to zoon_org_writer;

-- ── 5. Trusted organization-scoped principal resolver (read-only) ────────────
-- Resolves the verified caller's active membership and ONLY ORGANIZATION-scoped
-- permissions for the requested organization. Platform roles grant ZERO implicit
-- developer-organization membership or permissions.
create or replace function internal.resolve_developer_org_principal(
  p_organization_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, identity, internal, auth
as $$
declare
  v_actor_id uuid;
  v_membership_id uuid;
  v_role_keys jsonb;
  v_permissions jsonb;
begin
  v_actor_id := internal.resolve_component_actor_user_id();

  if p_organization_id is null then
    return jsonb_build_object(
      'authorized', false,
      'userId', v_actor_id,
      'reason', 'ORGANIZATION_ID_REQUIRED'
    );
  end if;

  select om.id into v_membership_id
  from identity.organization_memberships om
  join identity.organizations o on o.id = om.organization_id
  where om.user_id = v_actor_id
    and om.organization_id = p_organization_id
    and om.status = 'ACTIVE'
    and om.ended_at is null
    and o.status = 'ACTIVE'
  limit 1;

  if v_membership_id is null then
    return jsonb_build_object(
      'authorized', false,
      'userId', v_actor_id,
      'reason', 'ORGANIZATION_MEMBERSHIP_REQUIRED'
    );
  end if;

  select coalesce(jsonb_agg(distinct r.role_key order by r.role_key), '[]'::jsonb)
    into v_role_keys
  from identity.membership_role_assignments mra
  join identity.organization_roles r
    on r.id = mra.role_id
   and r.organization_id = mra.organization_id
  where mra.membership_id = v_membership_id
    and mra.organization_id = p_organization_id
    and mra.revoked_at is null;

  select coalesce(jsonb_agg(distinct pc.permission_key order by pc.permission_key), '[]'::jsonb)
    into v_permissions
  from identity.membership_role_assignments mra
  join identity.role_permissions rp
    on rp.role_id = mra.role_id
   and rp.organization_id = mra.organization_id
  join identity.permission_catalog pc
    on pc.id = rp.permission_id
   and pc.scope = rp.permission_scope
  where mra.membership_id = v_membership_id
    and mra.organization_id = p_organization_id
    and mra.revoked_at is null
    and pc.scope = 'ORGANIZATION';

  return jsonb_build_object(
    'authorized', true,
    'userId', v_actor_id,
    'organizationId', p_organization_id,
    'membershipId', v_membership_id,
    'roleKeys', v_role_keys,
    'permissions', v_permissions
  );
end;
$$;

alter function internal.resolve_developer_org_principal(uuid) owner to postgres;
revoke all on function internal.resolve_developer_org_principal(uuid) from public, anon, authenticated, service_role;
grant execute on function internal.resolve_developer_org_principal(uuid) to zoon_employee_reader;

commit;
