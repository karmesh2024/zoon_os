-- ZOON B1: corrective contract hardening for atomic developer organization creation.
-- Source migration only. It is NOT applied to the remote Supabase project by this commit.
-- Preserves migration 007 history and replaces the 7-argument function signature with
-- the explicit-vs-auto slug and verified-auth-link owner-eligibility contract.

begin;

revoke all on function internal.create_developer_organization(
  text, text, uuid, text, text, text, text
) from public, anon, authenticated, service_role, zoon_org_writer;

drop function if exists internal.create_developer_organization(
  text, text, uuid, text, text, text, text
);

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

comment on function internal.create_developer_organization(
  text, text, uuid, text, text, text, text, text
) is
  'Atomic B1 organization creation (hardened). Requires verified Auth subject, active PLATFORM_OWNER/PLATFORM_ADMIN permission, active verified-auth initial owner, and explicit-vs-auto slug contract.';

commit;
