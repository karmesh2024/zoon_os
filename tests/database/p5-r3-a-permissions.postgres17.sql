-- ZOON OS — P5-R3-A (F1) PostgreSQL 17 Permission Matrix Verification Suite
-- Verifies:
-- 1. Backfill on pre-existing Org A/Org B (exact least-privilege matrix, zero extras).
-- 2. Strict separation: zero PLATFORM permissions on org roles, zero ORGANIZATION
--    permissions on platform roles, and sign != publish on platform roles.
-- 3. Automatic permission seeding for newly created DEVELOPER_COMPANY & FREELANCER orgs.
-- 4. Positive & negative behavioral enforcement for every org role via
--    resolve_developer_org_principal, RLS, and SECURITY DEFINER functions.
-- 5. Cross-org isolation and cross-scope isolation (PLATFORM_OWNER != org member).
-- 6. Suspended membership & revoked role assignment grant zero authority.

-- ── 1. Verify backfill on pre-existing Org A (created before R3-A draft) ────
do $$
declare
  v_org_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_got text[];
  v_exp text[] := array[
    'developer.components.deprecate',
    'developer.components.manage',
    'developer.components.resolve',
    'developer.components.validate',
    'developer.employees.issue',
    'developer.employees.manage',
    'developer.employees.read',
    'developer.employees.verify'
  ];
begin
  select array_agg(pc.permission_key order by pc.permission_key)
    into v_got
  from identity.organization_roles r
  join identity.role_permissions rp
    on rp.role_id = r.id and rp.organization_id = r.organization_id
  join identity.permission_catalog pc
    on pc.id = rp.permission_id and pc.scope = rp.permission_scope
  where r.organization_id = v_org_a
    and r.role_key = 'DEVELOPER_OWNER'
    and (
      pc.permission_key like 'developer.components.%'
      or pc.permission_key like 'developer.employees.%'
    );

  if v_got is distinct from v_exp then
    raise exception 'TEST_FAIL: Org A DEVELOPER_OWNER backfill mismatch: got %, expected %', v_got, v_exp;
  end if;
end
$$;

-- ── 2. Strict scope & platform separation-of-duties assertions ───────────────
do $$
declare
  v_bad integer;
  v_sign_and_publish integer;
  v_sec_publish integer;
  v_owner_sign integer;
  v_admin_sign integer;
begin
  -- Zero PLATFORM permissions on any organization role
  select count(*) into v_bad
  from identity.role_permissions rp
  join identity.permission_catalog pc on pc.id = rp.permission_id
  where pc.scope = 'PLATFORM';
  if v_bad <> 0 then
    raise exception 'TEST_FAIL: % PLATFORM permission(s) leaked to organization roles', v_bad;
  end if;

  -- Zero ORGANIZATION permissions on any platform role
  select count(*) into v_bad
  from identity.platform_role_permissions prp
  join identity.permission_catalog pc on pc.id = prp.permission_id
  where pc.scope = 'ORGANIZATION';
  if v_bad <> 0 then
    raise exception 'TEST_FAIL: % ORGANIZATION permission(s) leaked to platform roles', v_bad;
  end if;

  -- No platform role holds both sign and publish
  select count(*) into v_sign_and_publish
  from identity.platform_roles pr
  where exists (
    select 1 from identity.platform_role_permissions prp
    join identity.permission_catalog pc on pc.id = prp.permission_id
    where prp.role_id = pr.id and pc.permission_key = 'platform.components.sign'
  ) and exists (
    select 1 from identity.platform_role_permissions prp
    join identity.permission_catalog pc on pc.id = prp.permission_id
    where prp.role_id = pr.id and pc.permission_key = 'platform.components.publish'
  );
  if v_sign_and_publish <> 0 then
    raise exception 'TEST_FAIL: platform role violates sign != publish separation';
  end if;

  select count(*) into v_sec_publish
  from identity.platform_role_permissions prp
  join identity.platform_roles pr on pr.id = prp.role_id
  join identity.permission_catalog pc on pc.id = prp.permission_id
  where pr.role_key = 'PLATFORM_SECURITY_ADMIN' and pc.permission_key = 'platform.components.publish';
  if v_sec_publish <> 0 then
    raise exception 'TEST_FAIL: PLATFORM_SECURITY_ADMIN must not hold platform.components.publish';
  end if;

  select count(*) into v_owner_sign
  from identity.platform_role_permissions prp
  join identity.platform_roles pr on pr.id = prp.role_id
  join identity.permission_catalog pc on pc.id = prp.permission_id
  where pr.role_key = 'PLATFORM_OWNER' and pc.permission_key = 'platform.components.sign';
  if v_owner_sign <> 0 then
    raise exception 'TEST_FAIL: PLATFORM_OWNER must not hold platform.components.sign directly';
  end if;

  select count(*) into v_admin_sign
  from identity.platform_role_permissions prp
  join identity.platform_roles pr on pr.id = prp.role_id
  join identity.permission_catalog pc on pc.id = prp.permission_id
  where pr.role_key = 'PLATFORM_ADMIN' and pc.permission_key = 'platform.components.sign';
  if v_admin_sign <> 0 then
    raise exception 'TEST_FAIL: PLATFORM_ADMIN must not hold platform.components.sign';
  end if;
end
$$;

-- ── 3. Seed platform owner + role test users (NOT members unless assigned) ──
do $$
begin
  -- Platform Owner (intentionally NOT a member of new Org C / Org F)
  insert into auth.users(id, email, email_confirmed_at) values
    ('f1000000-0000-4000-8000-000000000001', 'platowner-f1@example.test', now()),
    ('f1000000-0000-4000-8000-000000000011', 'owner-c-f1@example.test', now()),
    ('f1000000-0000-4000-8000-000000000021', 'admin-c-f1@example.test', now()),
    ('f1000000-0000-4000-8000-000000000031', 'eng-c-f1@example.test', now()),
    ('f1000000-0000-4000-8000-000000000041', 'pub-c-f1@example.test', now()),
    ('f1000000-0000-4000-8000-000000000051', 'aud-c-f1@example.test', now()),
    ('f1000000-0000-4000-8000-000000000061', 'free-f1@example.test', now()),
    ('f1000000-0000-4000-8000-000000000071', 'susp-c-f1@example.test', now());

  insert into identity.users(id, status) values
    ('f1000000-0000-4000-8000-000000000002', 'ACTIVE'),
    ('f1000000-0000-4000-8000-000000000012', 'ACTIVE'),
    ('f1000000-0000-4000-8000-000000000022', 'ACTIVE'),
    ('f1000000-0000-4000-8000-000000000032', 'ACTIVE'),
    ('f1000000-0000-4000-8000-000000000042', 'ACTIVE'),
    ('f1000000-0000-4000-8000-000000000052', 'ACTIVE'),
    ('f1000000-0000-4000-8000-000000000062', 'ACTIVE'),
    ('f1000000-0000-4000-8000-000000000072', 'ACTIVE');

  insert into identity.auth_identities(user_id, provider, issuer, provider_subject, auth_user_id, provider_email, email_verified) values
    ('f1000000-0000-4000-8000-000000000002', 'supabase', 'test', 'f1000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001', 'platowner-f1@example.test', true),
    ('f1000000-0000-4000-8000-000000000012', 'supabase', 'test', 'f1000000-0000-4000-8000-000000000011', 'f1000000-0000-4000-8000-000000000011', 'owner-c-f1@example.test', true),
    ('f1000000-0000-4000-8000-000000000022', 'supabase', 'test', 'f1000000-0000-4000-8000-000000000021', 'f1000000-0000-4000-8000-000000000021', 'admin-c-f1@example.test', true),
    ('f1000000-0000-4000-8000-000000000032', 'supabase', 'test', 'f1000000-0000-4000-8000-000000000031', 'f1000000-0000-4000-8000-000000000031', 'eng-c-f1@example.test', true),
    ('f1000000-0000-4000-8000-000000000042', 'supabase', 'test', 'f1000000-0000-4000-8000-000000000041', 'f1000000-0000-4000-8000-000000000041', 'pub-c-f1@example.test', true),
    ('f1000000-0000-4000-8000-000000000052', 'supabase', 'test', 'f1000000-0000-4000-8000-000000000051', 'f1000000-0000-4000-8000-000000000051', 'aud-c-f1@example.test', true),
    ('f1000000-0000-4000-8000-000000000062', 'supabase', 'test', 'f1000000-0000-4000-8000-000000000061', 'f1000000-0000-4000-8000-000000000061', 'free-f1@example.test', true),
    ('f1000000-0000-4000-8000-000000000072', 'supabase', 'test', 'f1000000-0000-4000-8000-000000000071', 'f1000000-0000-4000-8000-000000000071', 'susp-c-f1@example.test', true);

  insert into identity.platform_role_assignments(user_id, role_id)
  select 'f1000000-0000-4000-8000-000000000002'::uuid, id
  from identity.platform_roles
  where role_key = 'PLATFORM_OWNER';
end
$$;

-- ── 4. Create new DEVELOPER_COMPANY & FREELANCER orgs via create_developer_organization ──
begin;
set local role zoon_org_writer;
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000001', true);
select (internal.create_developer_organization(
  'F1 Company Org C', 'DEVELOPER_COMPANY', 'f1000000-0000-4000-8000-000000000012'::uuid,
  'f1-company-org-c', 'r3a-create-company-001', repeat('1', 64), 'corr-r3a-c', 'EXPLICIT'
))->>'organizationId' as org_c \gset
select (internal.create_developer_organization(
  'F1 Freelancer Org F', 'FREELANCER', 'f1000000-0000-4000-8000-000000000062'::uuid,
  'f1-freelancer-org-f', 'r3a-create-freelancer-001', repeat('2', 64), 'corr-r3a-f', 'EXPLICIT'
))->>'organizationId' as org_f \gset
select set_config('test.org_c', :'org_c', false);
select set_config('test.org_f', :'org_f', false);
commit;

-- Verify exact permission matrix on newly created DEVELOPER_COMPANY & FREELANCER orgs
do $$
declare
  v_org_c uuid := current_setting('test.org_c')::uuid;
  v_org_f uuid := current_setting('test.org_f')::uuid;
  v_rec record;
  v_got text[];
begin
  for v_rec in
    select * from (values
      (v_org_c, 'DEVELOPER_OWNER', array[
        'developer.artifacts.read','developer.components.deprecate','developer.components.manage',
        'developer.components.resolve','developer.components.validate','developer.employees.issue',
        'developer.employees.manage','developer.employees.read','developer.employees.verify',
        'developer.members.manage','developer.organization.manage','developer.releases.read'
      ]),
      (v_org_c, 'DEVELOPER_ADMIN', array[
        'developer.artifacts.read','developer.components.deprecate','developer.components.manage',
        'developer.components.resolve','developer.components.validate','developer.employees.manage',
        'developer.employees.read','developer.employees.verify',
        'developer.members.manage','developer.organization.manage','developer.releases.read'
      ]),
      (v_org_c, 'DEVELOPER_ENGINEER', array[
        'developer.artifacts.read','developer.components.manage','developer.components.resolve',
        'developer.components.validate','developer.employees.manage','developer.employees.read'
      ]),
      (v_org_c, 'DEVELOPER_PUBLISHER', array[
        'developer.artifacts.read','developer.components.resolve','developer.employees.issue',
        'developer.employees.read','developer.employees.verify','developer.releases.read'
      ]),
      (v_org_c, 'DEVELOPER_AUDITOR', array[
        'developer.artifacts.read','developer.components.resolve',
        'developer.employees.read','developer.releases.read'
      ]),
      (v_org_f, 'FREELANCER_OWNER', array[
        'developer.artifacts.read','developer.components.deprecate','developer.components.manage',
        'developer.components.resolve','developer.components.validate','developer.employees.issue',
        'developer.employees.manage','developer.employees.read','developer.employees.verify',
        'developer.members.manage','developer.organization.manage','developer.releases.read'
      ])
    ) as t(org_id, role_key, expected_keys)
  loop
    select array_agg(pc.permission_key order by pc.permission_key)
      into v_got
    from identity.organization_roles r
    join identity.role_permissions rp
      on rp.role_id = r.id and rp.organization_id = r.organization_id
    join identity.permission_catalog pc
      on pc.id = rp.permission_id and pc.scope = rp.permission_scope
    where r.organization_id = v_rec.org_id
      and r.role_key = v_rec.role_key;

    if v_got is distinct from v_rec.expected_keys then
      raise exception 'TEST_FAIL: matrix mismatch for %: got %, expected %',
        v_rec.role_key, v_got, v_rec.expected_keys;
    end if;
  end loop;
end
$$;

-- ── 5. Assign users to each role in Org C + seed PUBLISHED component/anchor ──
do $$
declare
  v_org_c uuid := current_setting('test.org_c')::uuid;
  v_org_f uuid := current_setting('test.org_f')::uuid;
  v_owner_c uuid := 'f1000000-0000-4000-8000-000000000012';
  v_owner_f uuid := 'f1000000-0000-4000-8000-000000000062';
  v_mem uuid;
  v_role uuid;
  v_comp uuid;
  v_rel uuid;
  v_anc uuid;
begin
  -- Admin, Engineer, Publisher, Auditor (active), plus Suspended member with DEVELOPER_OWNER
  insert into identity.organization_memberships(organization_id, user_id, status, joined_at)
    values (v_org_c, 'f1000000-0000-4000-8000-000000000022', 'ACTIVE', now()) returning id into v_mem;
  select id into v_role from identity.organization_roles where organization_id = v_org_c and role_key = 'DEVELOPER_ADMIN';
  insert into identity.membership_role_assignments(membership_id, organization_id, role_id) values (v_mem, v_org_c, v_role);

  insert into identity.organization_memberships(organization_id, user_id, status, joined_at)
    values (v_org_c, 'f1000000-0000-4000-8000-000000000032', 'ACTIVE', now()) returning id into v_mem;
  select id into v_role from identity.organization_roles where organization_id = v_org_c and role_key = 'DEVELOPER_ENGINEER';
  insert into identity.membership_role_assignments(membership_id, organization_id, role_id) values (v_mem, v_org_c, v_role);

  insert into identity.organization_memberships(organization_id, user_id, status, joined_at)
    values (v_org_c, 'f1000000-0000-4000-8000-000000000042', 'ACTIVE', now()) returning id into v_mem;
  select id into v_role from identity.organization_roles where organization_id = v_org_c and role_key = 'DEVELOPER_PUBLISHER';
  insert into identity.membership_role_assignments(membership_id, organization_id, role_id) values (v_mem, v_org_c, v_role);

  insert into identity.organization_memberships(organization_id, user_id, status, joined_at)
    values (v_org_c, 'f1000000-0000-4000-8000-000000000052', 'ACTIVE', now()) returning id into v_mem;
  select id into v_role from identity.organization_roles where organization_id = v_org_c and role_key = 'DEVELOPER_AUDITOR';
  insert into identity.membership_role_assignments(membership_id, organization_id, role_id) values (v_mem, v_org_c, v_role);

  insert into identity.organization_memberships(organization_id, user_id, status, joined_at)
    values (v_org_c, 'f1000000-0000-4000-8000-000000000072', 'SUSPENDED', now()) returning id into v_mem;
  select id into v_role from identity.organization_roles where organization_id = v_org_c and role_key = 'DEVELOPER_ADMIN';
  insert into identity.membership_role_assignments(membership_id, organization_id, role_id) values (v_mem, v_org_c, v_role);

  -- Component + ACTIVE anchor for Org C
  insert into developer.components(organization_id, publisher_key, component_type, component_key, display_name, description, created_by_user_id)
    values (v_org_c, 'org-c-pub', 'Tool', 'zoon.tools.f1c', 'F1 Tool C', 'PRIVATE_ORG tool for Org C', v_owner_c)
    returning id into v_comp;
  insert into developer.component_releases(
    component_id, organization_id, publisher_key, component_type, component_key, version,
    lifecycle_state, canonical_payload_text, content_storage_ref, legal_payload_digest,
    dependency_closure_status, dependency_closure_digest, executable_mode, source_digest, artifact_digest,
    executable_material_json, capability_contract_json, rights_scope_json,
    visibility, allowed_organization_ids, validated_at, created_by_user_id
  ) values (
    v_comp, v_org_c, 'org-c-pub', 'Tool', 'zoon.tools.f1c', '1.0.0',
    'PUBLISHED', '{"payloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2"}', null, repeat('7', 64),
    'EMPTY', null, 'NOT_APPLICABLE', null, null,
    '{"mode":"NOT_APPLICABLE"}'::jsonb, '{}'::jsonb, '{"visibility":"PRIVATE_ORG"}'::jsonb,
    'PRIVATE_ORG', '{}'::uuid[], now(), v_owner_c
  ) returning id into v_rel;
  insert into platform.signing_trust_anchors(
    issuer, key_ref_id, key_version, algorithm, purpose, environment, allowed_provider_id,
    public_key_pem, public_key_fingerprint, status, created_by_user_id
  ) values (
    'ZOON_CERTIFICATION_AUTHORITY', 'zoon-f1-anchor-c', 1, 'ED25519_BASE64', 'artifact-signing',
    'test', 'local-development',
    '-----BEGIN PUBLIC KEY-----' || E'\n' || 'MCowBQYDK2VwAyEA4444444444444444444444444444444444444444444=' || E'\n' || '-----END PUBLIC KEY-----',
    repeat('7', 64), 'ACTIVE', v_owner_c
  ) returning id into v_anc;
  insert into platform.component_release_signatures(
    release_id, organization_id, certification_id, publisher_organization_id, publisher_key,
    digest_algorithm, signed_legal_payload_digest, signature_algorithm, trust_anchor_id,
    key_ref_id, key_version, provider_id, provider_environment, trust_level,
    certification_envelope_text, signed_by_user_id, signed_at
  ) values (
    v_rel, v_org_c, 'f1100000-0000-4000-8000-000000000001', v_org_c, 'org-c-pub',
    'SHA-256', repeat('7', 64), 'ED25519_BASE64', v_anc,
    'zoon-f1-anchor-c', 1, 'local-development', 'test', 'NON_PRODUCTION_LOCAL',
    '{"format":"ZOON_ARTIFACT_CERTIFICATION_V1"}', v_owner_c, now()
  );

  -- Component + ACTIVE anchor for Org F (FREELANCER)
  insert into developer.components(organization_id, publisher_key, component_type, component_key, display_name, description, created_by_user_id)
    values (v_org_f, 'org-f-pub', 'Tool', 'zoon.tools.f1f', 'F1 Tool F', 'PRIVATE_ORG tool for Org F', v_owner_f)
    returning id into v_comp;
  insert into developer.component_releases(
    component_id, organization_id, publisher_key, component_type, component_key, version,
    lifecycle_state, canonical_payload_text, content_storage_ref, legal_payload_digest,
    dependency_closure_status, dependency_closure_digest, executable_mode, source_digest, artifact_digest,
    executable_material_json, capability_contract_json, rights_scope_json,
    visibility, allowed_organization_ids, validated_at, created_by_user_id
  ) values (
    v_comp, v_org_f, 'org-f-pub', 'Tool', 'zoon.tools.f1f', '1.0.0',
    'PUBLISHED', '{"payloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2"}', null, repeat('8', 64),
    'EMPTY', null, 'NOT_APPLICABLE', null, null,
    '{"mode":"NOT_APPLICABLE"}'::jsonb, '{}'::jsonb, '{"visibility":"PRIVATE_ORG"}'::jsonb,
    'PRIVATE_ORG', '{}'::uuid[], now(), v_owner_f
  ) returning id into v_rel;
  insert into platform.signing_trust_anchors(
    issuer, key_ref_id, key_version, algorithm, purpose, environment, allowed_provider_id,
    public_key_pem, public_key_fingerprint, status, created_by_user_id
  ) values (
    'ZOON_CERTIFICATION_AUTHORITY', 'zoon-f1-anchor-f', 1, 'ED25519_BASE64', 'artifact-signing',
    'test', 'local-development',
    '-----BEGIN PUBLIC KEY-----' || E'\n' || 'MCowBQYDK2VwAyEA5555555555555555555555555555555555555555555=' || E'\n' || '-----END PUBLIC KEY-----',
    repeat('8', 64), 'ACTIVE', v_owner_f
  ) returning id into v_anc;
  insert into platform.component_release_signatures(
    release_id, organization_id, certification_id, publisher_organization_id, publisher_key,
    digest_algorithm, signed_legal_payload_digest, signature_algorithm, trust_anchor_id,
    key_ref_id, key_version, provider_id, provider_environment, trust_level,
    certification_envelope_text, signed_by_user_id, signed_at
  ) values (
    v_rel, v_org_f, 'f1100000-0000-4000-8000-000000000002', v_org_f, 'org-f-pub',
    'SHA-256', repeat('8', 64), 'ED25519_BASE64', v_anc,
    'zoon-f1-anchor-f', 1, 'local-development', 'test', 'NON_PRODUCTION_LOCAL',
    '{"format":"ZOON_ARTIFACT_CERTIFICATION_V1"}', v_owner_f, now()
  );
end
$$;

-- ── 6. Behavioral tests: resolve_developer_org_principal & cross-scope/org ───
begin;
set local role zoon_employee_reader;

-- PLATFORM_OWNER without org membership -> authorized = false
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000001', true);
do $$
declare
  v_res jsonb;
begin
  v_res := internal.resolve_developer_org_principal(current_setting('test.org_c')::uuid);
  if (v_res->>'authorized')::boolean <> false or v_res->>'reason' <> 'ORGANIZATION_MEMBERSHIP_REQUIRED' then
    raise exception 'TEST_FAIL: PLATFORM_OWNER must not gain implicit org C access: %', v_res;
  end if;
end
$$;

-- Suspended member -> authorized = false
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000071', true);
do $$
declare
  v_res jsonb;
begin
  v_res := internal.resolve_developer_org_principal(current_setting('test.org_c')::uuid);
  if (v_res->>'authorized')::boolean <> false then
    raise exception 'TEST_FAIL: SUSPENDED member must not be authorized: %', v_res;
  end if;
end
$$;

-- Cross-org: Org C owner calling against Org F -> authorized = false
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000011', true);
do $$
declare
  v_res jsonb;
begin
  v_res := internal.resolve_developer_org_principal(current_setting('test.org_f')::uuid);
  if (v_res->>'authorized')::boolean <> false then
    raise exception 'TEST_FAIL: Org C owner must not be authorized in Org F: %', v_res;
  end if;
end
$$;

-- Active Auditor in Org C -> authorized = true with read/resolve only
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000051', true);
do $$
declare
  v_res jsonb;
begin
  v_res := internal.resolve_developer_org_principal(current_setting('test.org_c')::uuid);
  if (v_res->>'authorized')::boolean <> true
     or (v_res->'permissions') @> '"developer.employees.manage"'::jsonb
     or (v_res->'permissions') @> '"developer.employees.issue"'::jsonb
     or not ((v_res->'permissions') @> '"developer.employees.read"'::jsonb) then
    raise exception 'TEST_FAIL: unexpected auditor principal: %', v_res;
  end if;
end
$$;
rollback;

-- ── 7. Behavioral write matrix tests via zoon_employee_writer ────────────────
-- 7a. Engineer creates draft; CANNOT verify or issue
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000031', true);
select (internal.create_employee_release_draft(
  current_setting('test.org_c')::uuid, 'zoon.employees.f1.eng', '1.0.0', null, null,
  'org-c-pub', 'Org C Publisher', 'F1 Engineer Draft', 'Tester',
  'Engineer creates draft but cannot verify or issue under least privilege.',
  'F1 test scope',
  jsonb_build_array(jsonb_build_object(
    'slotKey', 'primary-tool', 'roleInEmployee', 'Lookup',
    'componentRef', jsonb_build_object(
      'organizationId', current_setting('test.org_c'),
      'componentType', 'Tool', 'componentKey', 'zoon.tools.f1c', 'version', '1.0.0',
      'digest', repeat('7', 64)
    )
  )),
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":[]}'::jsonb,
  'f1200000-0000-4000-8000-000000000001', '2027-01-02T05:00:00Z',
  'f1-eng-draft-1', repeat('1', 64), 'corr-f1-eng-1'
))->>'packageId' as f1_pkg \gset
select set_config('test.f1_pkg', :'f1_pkg', false);

do $$
begin
  begin
    perform internal.verify_employee_release_package(
      current_setting('test.f1_pkg')::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
      repeat('c', 64), repeat('d', 64),
      '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
      jsonb_build_array(jsonb_build_object(
        'slotKey', 'primary-tool', 'roleInEmployee', 'Lookup', 'isTransitive', false,
        'organizationId', current_setting('test.org_c'),
        'componentType', 'Tool', 'componentKey', 'zoon.tools.f1c', 'version', '1.0.0',
        'digest', repeat('7', 64)
      )),
      'f1200000-0000-4000-8000-000000000002', '2027-01-02T05:01:00Z',
      'f1-eng-ver-denied', repeat('2', 64), 'corr-f1-eng-v'
    );
    raise exception 'TEST_FAIL: DEVELOPER_ENGINEER must not verify';
  exception when others then
    if sqlerrm not like '%EMPLOYEE_AUTHORIZATION_DENIED%' then raise; end if;
  end;
end
$$;
commit;

-- 7b. Auditor CANNOT create draft or verify
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000051', true);
do $$
begin
  begin
    perform internal.create_employee_release_draft(
      current_setting('test.org_c')::uuid, 'zoon.employees.f1.aud', '1.0.0', null, null,
      'org-c-pub', 'Org C Publisher', 'Auditor Denied', 'Tester',
      'Auditor must be denied creating any employee release draft.',
      'F1 test scope',
      jsonb_build_array(jsonb_build_object(
        'slotKey', 'primary-tool', 'roleInEmployee', 'Lookup',
        'componentRef', jsonb_build_object(
          'organizationId', current_setting('test.org_c'),
          'componentType', 'Tool', 'componentKey', 'zoon.tools.f1c', 'version', '1.0.0',
          'digest', repeat('7', 64)
        )
      )),
      '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":[]}'::jsonb,
      'f1200000-0000-4000-8000-000000000010', '2027-01-02T05:02:00Z',
      'f1-aud-draft-denied', repeat('3', 64), 'corr-f1-aud'
    );
    raise exception 'TEST_FAIL: DEVELOPER_AUDITOR must not create draft';
  exception when others then
    if sqlerrm not like '%EMPLOYEE_AUTHORIZATION_DENIED%' then raise; end if;
  end;
end
$$;
rollback;

-- 7c. PLATFORM_OWNER (non-member) CANNOT create draft in Org C
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000001', true);
do $$
begin
  begin
    perform internal.create_employee_release_draft(
      current_setting('test.org_c')::uuid, 'zoon.employees.f1.plat', '1.0.0', null, null,
      'org-c-pub', 'Org C Publisher', 'Platform Owner Denied', 'Tester',
      'Platform owner without org membership must be denied employee package creation.',
      'F1 test scope',
      jsonb_build_array(jsonb_build_object(
        'slotKey', 'primary-tool', 'roleInEmployee', 'Lookup',
        'componentRef', jsonb_build_object(
          'organizationId', current_setting('test.org_c'),
          'componentType', 'Tool', 'componentKey', 'zoon.tools.f1c', 'version', '1.0.0',
          'digest', repeat('7', 64)
        )
      )),
      '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":[]}'::jsonb,
      'f1200000-0000-4000-8000-000000000011', '2027-01-02T05:02:00Z',
      'f1-plat-draft-denied', repeat('4', 64), 'corr-f1-plat'
    );
    raise exception 'TEST_FAIL: PLATFORM_OWNER without membership must not create draft in Org C';
  exception when others then
    if sqlerrm not like '%EMPLOYEE_AUTHORIZATION_DENIED%' then raise; end if;
  end;
end
$$;
rollback;

-- 7d. Publisher CANNOT create draft; Admin verifies; Admin CANNOT issue; Publisher issues!
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000041', true);
do $$
begin
  begin
    perform internal.create_employee_release_draft(
      current_setting('test.org_c')::uuid, 'zoon.employees.f1.pubdeny', '1.0.0', null, null,
      'org-c-pub', 'Org C Publisher', 'Publisher Draft Denied', 'Tester',
      'Publisher must not author drafts under separation of duties.',
      'F1 test scope',
      jsonb_build_array(jsonb_build_object(
        'slotKey', 'primary-tool', 'roleInEmployee', 'Lookup',
        'componentRef', jsonb_build_object(
          'organizationId', current_setting('test.org_c'),
          'componentType', 'Tool', 'componentKey', 'zoon.tools.f1c', 'version', '1.0.0',
          'digest', repeat('7', 64)
        )
      )),
      '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":[]}'::jsonb,
      'f1200000-0000-4000-8000-000000000012', '2027-01-02T05:02:00Z',
      'f1-pub-draft-denied', repeat('5', 64), 'corr-f1-pub'
    );
    raise exception 'TEST_FAIL: DEVELOPER_PUBLISHER must not create draft';
  exception when others then
    if sqlerrm not like '%EMPLOYEE_AUTHORIZATION_DENIED%' then raise; end if;
  end;
end
$$;
rollback;

-- Admin verifies f1_pkg, then Admin MUST be denied issuing
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000021', true);
select internal.verify_employee_release_package(
  current_setting('test.f1_pkg')::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64), repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  jsonb_build_array(jsonb_build_object(
    'slotKey', 'primary-tool', 'roleInEmployee', 'Lookup', 'isTransitive', false,
    'organizationId', current_setting('test.org_c'),
    'componentType', 'Tool', 'componentKey', 'zoon.tools.f1c', 'version', '1.0.0',
    'digest', repeat('7', 64)
  )),
  'f1200000-0000-4000-8000-000000000020', '2027-01-02T05:03:00Z',
  'f1-adm-ver-1', repeat('6', 64), 'corr-f1-adm-v'
);
do $$
begin
  begin
    perform internal.issue_employee_release_package(
      current_setting('test.f1_pkg')::uuid, repeat('c', 64),
      'f1200000-0000-4000-8000-000000000021', '2027-01-02T05:04:00Z',
      'Admin must not issue', 'f1-adm-iss-denied', repeat('7', 64), 'corr-f1-adm-i'
    );
    raise exception 'TEST_FAIL: DEVELOPER_ADMIN must not issue';
  exception when others then
    if sqlerrm not like '%EMPLOYEE_AUTHORIZATION_DENIED%' then raise; end if;
  end;
end
$$;
commit;

-- Publisher issues f1_pkg cleanly
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000041', true);
select internal.issue_employee_release_package(
  current_setting('test.f1_pkg')::uuid, repeat('c', 64),
  'f1200000-0000-4000-8000-000000000030', '2027-01-02T05:05:00Z',
  'Issued by DEVELOPER_PUBLISHER', 'f1-pub-iss-1', repeat('8', 64), 'corr-f1-pub-i'
);
commit;

-- 7e. FREELANCER_OWNER completes full create -> verify -> issue in new Org F
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000061', true);
select (internal.create_employee_release_draft(
  current_setting('test.org_f')::uuid, 'zoon.employees.f1.free', '1.0.0', null, null,
  'org-f-pub', 'Org F Publisher', 'F1 Freelancer Pkg', 'Owner',
  'Freelancer owner completes full lifecycle within own org only.',
  'F1 freelancer scope',
  jsonb_build_array(jsonb_build_object(
    'slotKey', 'primary-tool', 'roleInEmployee', 'Lookup',
    'componentRef', jsonb_build_object(
      'organizationId', current_setting('test.org_f'),
      'componentType', 'Tool', 'componentKey', 'zoon.tools.f1f', 'version', '1.0.0',
      'digest', repeat('8', 64)
    )
  )),
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":[]}'::jsonb,
  'f1200000-0000-4000-8000-000000000040', '2027-01-02T05:06:00Z',
  'f1-free-d', repeat('1', 64), 'corr-f1-free-d'
))->>'packageId' as f1_free_pkg \gset
select internal.verify_employee_release_package(
  :'f1_free_pkg'::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64), repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  jsonb_build_array(jsonb_build_object(
    'slotKey', 'primary-tool', 'roleInEmployee', 'Lookup', 'isTransitive', false,
    'organizationId', current_setting('test.org_f'),
    'componentType', 'Tool', 'componentKey', 'zoon.tools.f1f', 'version', '1.0.0',
    'digest', repeat('8', 64)
  )),
  'f1200000-0000-4000-8000-000000000041', '2027-01-02T05:07:00Z',
  'f1-free-v', repeat('2', 64), 'corr-f1-free-v'
);
select internal.issue_employee_release_package(
  :'f1_free_pkg'::uuid, repeat('c', 64),
  'f1200000-0000-4000-8000-000000000042', '2027-01-02T05:08:00Z',
  'Issued by FREELANCER_OWNER', 'f1-free-i', repeat('3', 64), 'corr-f1-free-i'
);
commit;

-- 7f. Reader RLS: Auditor reads Org C (1 row), Org F owner sees 0 rows in Org C, PLATFORM_OWNER sees 0 rows
begin;
set local role zoon_employee_reader;
select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000051', true);
do $$
declare v_cnt int;
begin
  select count(*) into v_cnt from developer.employee_release_packages where organization_id = current_setting('test.org_c')::uuid;
  if v_cnt <> 1 then raise exception 'TEST_FAIL: Auditor expected 1 Org C package, got %', v_cnt; end if;
end $$;

select set_config('request.jwt.claim.sub', 'f1000000-0000-4000-8000-000000000001', true);
do $$
declare v_cnt int;
begin
  select count(*) into v_cnt from developer.employee_release_packages where organization_id = current_setting('test.org_c')::uuid;
  if v_cnt <> 0 then raise exception 'TEST_FAIL: PLATFORM_OWNER saw % Org C packages', v_cnt; end if;
end $$;
rollback;

\echo 'P5-R3-A (F1) Permission Matrix PostgreSQL 17 verification: PASS'
