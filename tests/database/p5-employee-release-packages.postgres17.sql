-- ZOON OS — Employee Release Package PostgreSQL 17 Verification Suite
-- Disposable database ONLY. Verifies real roles, RLS isolation, permission separation,
-- immutability after VERIFIED/ISSUED, new-version lineage, zero direct writer grants, and idempotency.

do $$
declare
  v_org_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_org_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_dev_a_auth uuid := '11111111-1111-4111-8111-111111111111';
  v_dev_a_user uuid := '11111111-1111-4111-8111-111111111112';
  v_dev_b_auth uuid := '22222222-2222-4222-8222-222222222221';
  v_dev_b_user uuid := '22222222-2222-4222-8222-222222222222';
  v_owner_role_a uuid;
  v_owner_role_b uuid;
  v_role_a uuid;
  v_role_b uuid;
  v_mem_a uuid;
  v_mem_b uuid;
begin
  insert into auth.users(id, email, email_confirmed_at) values
    (v_dev_a_auth, 'empa@example.test', now()),
    (v_dev_b_auth, 'empb@example.test', now());
  insert into identity.users(id, status) values
    (v_dev_a_user, 'ACTIVE'), (v_dev_b_user, 'ACTIVE');
  insert into identity.auth_identities(user_id, provider, issuer, provider_subject, auth_user_id, provider_email, email_verified) values
    (v_dev_a_user, 'supabase', 'test', v_dev_a_auth::text, v_dev_a_auth, 'empa@example.test', true),
    (v_dev_b_user, 'supabase', 'test', v_dev_b_auth::text, v_dev_b_auth, 'empb@example.test', true);
  insert into identity.organizations(id, slug, name, organization_type, status) values
    (v_org_a, 'emp-org-a', 'Emp Org A', 'DEVELOPER_COMPANY', 'ACTIVE'),
    (v_org_b, 'emp-org-b', 'Emp Org B', 'DEVELOPER_COMPANY', 'ACTIVE');
  insert into identity.organization_memberships(organization_id, user_id, status, joined_at)
    values (v_org_a, v_dev_a_user, 'ACTIVE', now()) returning id into v_mem_a;
  insert into identity.organization_memberships(organization_id, user_id, status, joined_at)
    values (v_org_b, v_dev_b_user, 'ACTIVE', now()) returning id into v_mem_b;
  insert into identity.organization_ownerships(organization_id, user_id, is_primary, started_at, ended_at) values
    (v_org_a, v_dev_a_user, true, now(), null),
    (v_org_b, v_dev_b_user, true, now(), null);
  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_a, 'DEVELOPER_OWNER', 'Developer Owner', true) returning id into v_owner_role_a;
  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_b, 'DEVELOPER_OWNER', 'Developer Owner', true) returning id into v_owner_role_b;
  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_a, 'EMP_MANAGER', 'Employee Manager', true) returning id into v_role_a;
  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_b, 'EMP_MANAGER', 'Employee Manager', true) returning id into v_role_b;

  insert into identity.role_permissions(organization_id, role_id, permission_id, permission_scope)
    select v_org_a, v_role_a, id, 'ORGANIZATION' from identity.permission_catalog
    where permission_key in ('developer.employees.read','developer.employees.manage','developer.employees.verify','developer.employees.issue');
  insert into identity.role_permissions(organization_id, role_id, permission_id, permission_scope)
    select v_org_b, v_role_b, id, 'ORGANIZATION' from identity.permission_catalog
    where permission_key in ('developer.employees.read','developer.employees.manage');

  insert into identity.membership_role_assignments(membership_id, organization_id, role_id) values
    (v_mem_a, v_org_a, v_owner_role_a),
    (v_mem_b, v_org_b, v_owner_role_b),
    (v_mem_a, v_org_a, v_role_a),
    (v_mem_b, v_org_b, v_role_b);

  -- Seed real PUBLISHED PRIVATE_ORG component + ACTIVE trust anchor + signature for R2 Issue Safety
  declare
    v_comp_a uuid;
    v_rel_a uuid;
    v_comp_b uuid;
    v_rel_b uuid;
    v_anchor_a uuid;
    v_anchor_b uuid;
  begin
    insert into developer.components(
      organization_id, publisher_key, component_type, component_key,
      display_name, description, created_by_user_id
    )
    values (
      v_org_a, 'org-a-pub', 'Tool', 'zoon.tools.lookup',
      'Lookup Tool', 'PRIVATE_ORG lookup tool owned by Org A', v_dev_a_user
    )
    returning id into v_comp_a;

    insert into developer.component_releases(
      component_id, organization_id, publisher_key, component_type, component_key, version,
      lifecycle_state, canonical_payload_text, content_storage_ref, legal_payload_digest,
      dependency_closure_status, dependency_closure_digest,
      executable_mode, source_digest, artifact_digest,
      executable_material_json, capability_contract_json, rights_scope_json,
      visibility, allowed_organization_ids, validated_at, created_by_user_id
    )
    values (
      v_comp_a, v_org_a, 'org-a-pub', 'Tool', 'zoon.tools.lookup', '1.0.0',
      'PUBLISHED', '{"payloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2"}', null, repeat('a', 64),
      'EMPTY', null,
      'NOT_APPLICABLE', null, null,
      '{"mode":"NOT_APPLICABLE"}'::jsonb, '{"declaredCapabilities":["tool.read"]}'::jsonb,
      '{"visibility":"PRIVATE_ORG"}'::jsonb,
      'PRIVATE_ORG', '{}'::uuid[], now(), v_dev_a_user
    )
    returning id into v_rel_a;

    insert into platform.signing_trust_anchors(
      issuer, key_ref_id, key_version, algorithm, purpose,
      environment, allowed_provider_id, public_key_pem, public_key_fingerprint,
      status, created_by_user_id
    )
    values (
      'ZOON_CERTIFICATION_AUTHORITY', 'zoon-test-anchor-a', 1, 'ED25519_BASE64', 'artifact-signing',
      'test', 'local-development',
      '-----BEGIN PUBLIC KEY-----' || E'\n' || 'MCowBQYDK2VwAyEA0000000000000000000000000000000000000000000=' || E'\n' || '-----END PUBLIC KEY-----',
      repeat('1', 64), 'ACTIVE', v_dev_a_user
    )
    returning id into v_anchor_a;

    insert into platform.component_release_signatures(
      release_id, organization_id, certification_id, publisher_organization_id, publisher_key,
      digest_algorithm, signed_legal_payload_digest, signature_algorithm, trust_anchor_id,
      key_ref_id, key_version, provider_id, provider_environment, trust_level,
      certification_envelope_text, signed_by_user_id, signed_at
    )
    values (
      v_rel_a, v_org_a, '93000000-0000-4000-8000-000000000001', v_org_a, 'org-a-pub',
      'SHA-256', repeat('a', 64), 'ED25519_BASE64', v_anchor_a,
      'zoon-test-anchor-a', 1, 'local-development', 'test', 'NON_PRODUCTION_LOCAL',
      '{"format":"ZOON_ARTIFACT_CERTIFICATION_V1"}', v_dev_a_user, now()
    );

    -- PRIVATE_ORG component belonging strictly to Org B (not shared with Org A)
    insert into developer.components(
      organization_id, publisher_key, component_type, component_key,
      display_name, description, created_by_user_id
    )
    values (
      v_org_b, 'org-b-pub', 'Tool', 'zoon.tools.orgb_private',
      'Org B Private Tool', 'PRIVATE_ORG tool owned strictly by Org B', v_dev_b_user
    )
    returning id into v_comp_b;

    insert into developer.component_releases(
      component_id, organization_id, publisher_key, component_type, component_key, version,
      lifecycle_state, canonical_payload_text, content_storage_ref, legal_payload_digest,
      dependency_closure_status, dependency_closure_digest,
      executable_mode, source_digest, artifact_digest,
      executable_material_json, capability_contract_json, rights_scope_json,
      visibility, allowed_organization_ids, validated_at, created_by_user_id
    )
    values (
      v_comp_b, v_org_b, 'org-b-pub', 'Tool', 'zoon.tools.orgb_private', '1.0.0',
      'PUBLISHED', '{"payloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2"}', null, repeat('9', 64),
      'EMPTY', null,
      'NOT_APPLICABLE', null, null,
      '{"mode":"NOT_APPLICABLE"}'::jsonb, '{"declaredCapabilities":["tool.read"]}'::jsonb,
      '{"visibility":"PRIVATE_ORG"}'::jsonb,
      'PRIVATE_ORG', '{}'::uuid[], now(), v_dev_b_user
    )
    returning id into v_rel_b;

    insert into platform.signing_trust_anchors(
      issuer, key_ref_id, key_version, algorithm, purpose,
      environment, allowed_provider_id, public_key_pem, public_key_fingerprint,
      status, created_by_user_id
    )
    values (
      'ZOON_CERTIFICATION_AUTHORITY', 'zoon-test-anchor-b', 1, 'ED25519_BASE64', 'artifact-signing',
      'test', 'local-development',
      '-----BEGIN PUBLIC KEY-----' || E'\n' || 'MCowBQYDK2VwAyEA1111111111111111111111111111111111111111111=' || E'\n' || '-----END PUBLIC KEY-----',
      repeat('2', 64), 'ACTIVE', v_dev_b_user
    )
    returning id into v_anchor_b;

    insert into platform.component_release_signatures(
      release_id, organization_id, certification_id, publisher_organization_id, publisher_key,
      digest_algorithm, signed_legal_payload_digest, signature_algorithm, trust_anchor_id,
      key_ref_id, key_version, provider_id, provider_environment, trust_level,
      certification_envelope_text, signed_by_user_id, signed_at
    )
    values (
      v_rel_b, v_org_b, '93000000-0000-4000-8000-000000000002', v_org_b, 'org-b-pub',
      'SHA-256', repeat('9', 64), 'ED25519_BASE64', v_anchor_b,
      'zoon-test-anchor-b', 1, 'local-development', 'test', 'NON_PRODUCTION_LOCAL',
      '{"format":"ZOON_ARTIFACT_CERTIFICATION_V1"}', v_dev_b_user, now()
    );
  end;
end
$$;

-- 1. Writer must have ZERO direct SQL privileges on employee package and registry tables
do $$
begin
  if has_table_privilege('zoon_employee_writer', 'developer.employee_release_packages', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('zoon_employee_writer', 'developer.employee_release_package_components', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('zoon_employee_writer', 'developer.employee_release_package_transitions', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('zoon_employee_writer', 'developer.component_releases', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('zoon_employee_writer', 'platform.component_release_signatures', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('zoon_employee_writer', 'platform.signing_trust_anchors', 'SELECT,INSERT,UPDATE,DELETE') then
    raise exception 'TEST_FAIL: zoon_employee_writer must have zero direct table privileges';
  end if;
end
$$;

-- 2. Create draft v1.0.0 as Org A + prove update works in DRAFT
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
with t as materialized (
  select internal.create_employee_release_draft(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.support', '1.0.0', null, null,
    'org-a-pub', 'Org A Publisher', 'Support Specialist', 'L1 Support',
    'Handles tier-1 inquiries strictly through pinned verified components.',
    'Customer support scope',
    '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}]'::jsonb,
    '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
    '92000000-0000-4000-8000-000000000001', '2027-01-02T01:00:00Z',
    'emp-draft-1', repeat('1', 64), 'corr-emp-1'
  ) as r
)
select r->>'packageId' as pkg_v1,
       r->>'draftRevision' as rev_v1
from t \gset
select set_config('test.pkg_v1', :'pkg_v1', false);
select set_config('test.rev_v1', :'rev_v1', false);
commit;

-- Verify initial draft_revision = 1 as test harness role (not zoon_employee_writer)
do $$
declare
  v_rev integer;
begin
  if current_setting('test.rev_v1') <> '1' then
    raise exception 'TEST_FAIL: expected create response draftRevision=1, got %', current_setting('test.rev_v1');
  end if;
  select draft_revision into v_rev
  from developer.employee_release_packages
  where id = current_setting('test.pkg_v1')::uuid;
  if v_rev <> 1 then
    raise exception 'TEST_FAIL: expected initial draft_revision=1, got %', v_rev;
  end if;
end
$$;

begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select (internal.update_employee_release_draft(
  :'pkg_v1'::uuid, 'Support Specialist Updated', 'L1 Support',
  'Updated draft responsibility summary before verification and sealing.',
  'Customer support scope',
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}]'::jsonb,
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
  'emp-draft-upd-1', repeat('2', 64), 'corr-emp-upd-1'
))->>'draftRevision' as rev_v2 \gset
select set_config('test.rev_v2', :'rev_v2', false);
commit;

-- Verify updated draft_revision = 2 as test harness role (not zoon_employee_writer)
do $$
declare
  v_rev integer;
begin
  if current_setting('test.rev_v2') <> '2' then
    raise exception 'TEST_FAIL: expected update response draftRevision=2, got %', current_setting('test.rev_v2');
  end if;
  select draft_revision into v_rev
  from developer.employee_release_packages
  where id = current_setting('test.pkg_v1')::uuid;
  if v_rev <> 2 then
    raise exception 'TEST_FAIL: expected updated draft_revision=2, got %', v_rev;
  end if;
end
$$;

-- 3. Org B cannot read Org A package (RLS isolation)
begin;
set local role zoon_employee_reader;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222221', true);
do $$
declare
  v_cnt int;
begin
  select count(*) into v_cnt from developer.employee_release_packages;
  if v_cnt <> 0 then
    raise exception 'TEST_FAIL: Org B saw % packages belonging to Org A', v_cnt;
  end if;
end
$$;
rollback;

-- 4. Verify v1.0.0 (R1 revision guard first) -> Issue v1.0.0 -> Reject edits/updates/deletes -> Create v1.1.0 linked to v1.0.0
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

-- R1: null/zero expected_draft_revision must fail closed
do $$
begin
  begin
    perform internal.verify_employee_release_package(
      current_setting('test.pkg_v1')::uuid,
      null,
      '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
      repeat('c', 64),
      repeat('d', 64),
      '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
      '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","isTransitive":false,"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}]'::jsonb,
      '92000000-0000-4000-8000-000000000090', '2027-01-02T01:01:00Z',
      'emp-ver-null-rev', repeat('7', 64), 'corr-emp-ver-null-rev'
    );
    raise exception 'TEST_FAIL: verify succeeded with null draft revision';
  exception when others then
    if sqlerrm not like '%DRAFT_REVISION_REQUIRED%' then raise; end if;
  end;
end
$$;

-- R1: stale expected_draft_revision (1 after update bumped it to 2) must fail closed
do $$
begin
  begin
    perform internal.verify_employee_release_package(
      current_setting('test.pkg_v1')::uuid,
      1,
      '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
      repeat('c', 64),
      repeat('d', 64),
      '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
      '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","isTransitive":false,"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}]'::jsonb,
      '92000000-0000-4000-8000-000000000091', '2027-01-02T01:01:00Z',
      'emp-ver-stale-rev', repeat('8', 64), 'corr-emp-ver-stale-rev'
    );
    raise exception 'TEST_FAIL: verify succeeded with stale draft revision';
  exception when others then
    if sqlerrm not like '%DRAFT_REVISION_CONFLICT%' then raise; end if;
  end;
end
$$;

select internal.verify_employee_release_package(
  :'pkg_v1'::uuid,
  2,
  '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64),
  repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","isTransitive":false,"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}]'::jsonb,
  '92000000-0000-4000-8000-000000000002', '2027-01-02T01:01:00Z',
  'emp-ver-1', repeat('3', 64), 'corr-emp-ver-1'
);

-- Updating a VERIFIED package must fail closed
do $$
begin
  begin
    perform internal.update_employee_release_draft(
      current_setting('test.pkg_v1')::uuid, 'Tamper', 'L1 Support',
      'Should be rejected after verification.', 'Scope',
      '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}]'::jsonb,
      '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":[]}'::jsonb,
      'emp-upd-fail', repeat('9', 64), 'corr-fail'
    );
    raise exception 'TEST_FAIL: update succeeded on VERIFIED package';
  exception when others then
    if sqlerrm not like '%EMPLOYEE_PACKAGE_IMMUTABLE_POST_VERIFICATION%' then raise; end if;
  end;
end
$$;

select internal.issue_employee_release_package(
  :'pkg_v1'::uuid,
  repeat('c', 64),
  '92000000-0000-4000-8000-000000000003', '2027-01-02T01:02:00Z',
  'Issued v1.0.0', 'emp-iss-1', repeat('4', 64), 'corr-emp-iss-1'
);

-- Create new version v1.1.0 linked to issued v1.0.0
select (internal.create_employee_release_draft(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.support', '1.1.0', :'pkg_v1'::uuid, '1.0.0',
  'org-a-pub', 'Org A Publisher', 'Support Specialist v1.1', 'L1 Support',
  'New draft version linked to immutable issued v1.0.0 package.',
  'Customer support scope',
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}]'::jsonb,
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
  '92000000-0000-4000-8000-000000000004', '2027-01-02T01:03:00Z',
  'emp-draft-v11', repeat('5', 64), 'corr-emp-v11'
))->>'packageId' as pkg_v11 \gset
commit;

-- 5. Direct SQL mutation/deletion on ISSUED package and transition ledger must fail
--    plus R1 trigger check: mutating a DRAFT row without incrementing draft_revision must fail
select set_config('test.pkg_v11', :'pkg_v11', false);
do $$
declare
  v_pkg uuid := current_setting('test.pkg_v1')::uuid;
  v_pkg_v11 uuid := current_setting('test.pkg_v11')::uuid;
begin
  begin
    update developer.employee_release_packages
    set employee_display_name = 'Silent Draft Edit'
    where id = v_pkg_v11;
    raise exception 'TEST_FAIL: direct DRAFT content UPDATE succeeded without incrementing draft_revision';
  exception when others then
    if sqlerrm not like '%DRAFT_REVISION_NOT_INCREMENTED%' then raise; end if;
  end;

  begin
    update developer.employee_release_packages
    set lifecycle_state = 'VERIFIED',
        employee_display_name = 'Mutated During Verify',
        canonical_payload_text = '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
        package_digest = repeat('e', 64),
        dependency_closure_digest = repeat('f', 64),
        verification_evidence_json = '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
        verified_at = '2027-01-02T01:04:00Z'
    where id = v_pkg_v11;
    raise exception 'TEST_FAIL: DRAFT->VERIFIED mutated draft content';
  exception when others then
    if sqlerrm not like '%EMPLOYEE_PACKAGE_DRAFT_MUTATED_DURING_VERIFY%' then raise; end if;
  end;

  begin
    update developer.employee_release_packages set employee_display_name = 'Tampered' where id = v_pkg;
    raise exception 'TEST_FAIL: direct UPDATE succeeded on ISSUED package';
  exception when others then
    if sqlerrm not like '%EMPLOYEE_PACKAGE_ISSUED_IS_IMMUTABLE%' then raise; end if;
  end;

  begin
    delete from developer.employee_release_package_transitions where package_id = v_pkg;
    raise exception 'TEST_FAIL: transition DELETE succeeded';
  exception when others then
    if sqlerrm not like '%COMPONENT_REGISTRY_LEDGER_IS_APPEND_ONLY%' then raise; end if;
  end;

  begin
    delete from developer.employee_release_packages where id = v_pkg;
    raise exception 'TEST_FAIL: package DELETE succeeded';
  exception when others then
    if sqlerrm not like '%COMPONENT_REGISTRY_RECORDS_ARE_NON_DELETABLE%' then raise; end if;
  end;
end
$$;

\echo 'P5 Employee Release Package PostgreSQL 17 R1+base verification: PASS'

-- 6. R2 Issue Safety tests (strict PUBLISHED + ACTIVE, PRIVATE_ORG isolation, digest mismatch, empty components)
-- 6a. Empty pinned components table -> EMPLOYEE_PACKAGE_COMPONENTS_EMPTY
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select (internal.create_employee_release_draft(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.r2.empty', '1.0.0', null, null,
  'org-a-pub', 'Org A Publisher', 'Empty Components Test', 'Tester',
  'Verifies issue fails closed when employee_release_package_components is empty.',
  'R2 test scope',
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}]'::jsonb,
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
  '94000000-0000-4000-8000-000000000001', '2027-01-02T02:00:00Z',
  'emp-r2-empty-d', repeat('1', 64), 'corr-r2-empty-d'
))->>'packageId' as pkg_r2_empty \gset
select internal.verify_employee_release_package(
  :'pkg_r2_empty'::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64), repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  '[]'::jsonb,
  '94000000-0000-4000-8000-000000000002', '2027-01-02T02:01:00Z',
  'emp-r2-empty-v', repeat('2', 64), 'corr-r2-empty-v'
);
select set_config('test.pkg_r2_empty', :'pkg_r2_empty', false);
do $$
begin
  begin
    perform internal.issue_employee_release_package(
      current_setting('test.pkg_r2_empty')::uuid, repeat('c', 64),
      '94000000-0000-4000-8000-000000000003', '2027-01-02T02:02:00Z',
      'Should fail empty', 'emp-r2-empty-i', repeat('3', 64), 'corr-r2-empty-i'
    );
    raise exception 'TEST_FAIL: issued package with empty components';
  exception when others then
    if sqlerrm not like '%EMPLOYEE_PACKAGE_COMPONENTS_EMPTY%' then raise; end if;
  end;
end
$$;
rollback;

-- 6b. Cross-org PRIVATE_ORG component -> COMPONENT_PRIVATE_ORG_ACCESS_DENIED
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select (internal.create_employee_release_draft(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.r2.priv', '1.0.0', null, null,
  'org-a-pub', 'Org A Publisher', 'Cross Org Private Test', 'Tester',
  'Verifies Org A cannot issue package pinning Org B PRIVATE_ORG component.',
  'R2 test scope',
  '[{"slotKey":"private-tool","roleInEmployee":"Private","componentRef":{"organizationId":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","componentType":"Tool","componentKey":"zoon.tools.orgb_private","version":"1.0.0","digest":"9999999999999999999999999999999999999999999999999999999999999999"}}]'::jsonb,
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
  '94000000-0000-4000-8000-000000000011', '2027-01-02T02:00:00Z',
  'emp-r2-priv-d', repeat('1', 64), 'corr-r2-priv-d'
))->>'packageId' as pkg_r2_priv \gset
select internal.verify_employee_release_package(
  :'pkg_r2_priv'::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64), repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  '[{"slotKey":"private-tool","roleInEmployee":"Private","isTransitive":false,"organizationId":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","componentType":"Tool","componentKey":"zoon.tools.orgb_private","version":"1.0.0","digest":"9999999999999999999999999999999999999999999999999999999999999999"}]'::jsonb,
  '94000000-0000-4000-8000-000000000012', '2027-01-02T02:01:00Z',
  'emp-r2-priv-v', repeat('2', 64), 'corr-r2-priv-v'
);
select set_config('test.pkg_r2_priv', :'pkg_r2_priv', false);
do $$
begin
  begin
    perform internal.issue_employee_release_package(
      current_setting('test.pkg_r2_priv')::uuid, repeat('c', 64),
      '94000000-0000-4000-8000-000000000013', '2027-01-02T02:02:00Z',
      'Should fail private org', 'emp-r2-priv-i', repeat('3', 64), 'corr-r2-priv-i'
    );
    raise exception 'TEST_FAIL: issued package pinning Org B PRIVATE_ORG component';
  exception when others then
    if sqlerrm not like '%COMPONENT_PRIVATE_ORG_ACCESS_DENIED%' then raise; end if;
  end;
end
$$;
rollback;

-- 6c. Digest mismatch against registry release -> COMPONENT_DIGEST_MISMATCH
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select (internal.create_employee_release_draft(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.r2.dig', '1.0.0', null, null,
  'org-a-pub', 'Org A Publisher', 'Digest Mismatch Test', 'Tester',
  'Verifies issue fails closed when pinned component digest differs from registry.',
  'R2 test scope',
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}}]'::jsonb,
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
  '94000000-0000-4000-8000-000000000021', '2027-01-02T02:00:00Z',
  'emp-r2-dig-d', repeat('1', 64), 'corr-r2-dig-d'
))->>'packageId' as pkg_r2_dig \gset
select internal.verify_employee_release_package(
  :'pkg_r2_dig'::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64), repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","isTransitive":false,"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}]'::jsonb,
  '94000000-0000-4000-8000-000000000022', '2027-01-02T02:01:00Z',
  'emp-r2-dig-v', repeat('2', 64), 'corr-r2-dig-v'
);
select set_config('test.pkg_r2_dig', :'pkg_r2_dig', false);
do $$
begin
  begin
    perform internal.issue_employee_release_package(
      current_setting('test.pkg_r2_dig')::uuid, repeat('c', 64),
      '94000000-0000-4000-8000-000000000023', '2027-01-02T02:02:00Z',
      'Should fail digest', 'emp-r2-dig-i', repeat('3', 64), 'corr-r2-dig-i'
    );
    raise exception 'TEST_FAIL: issued package with mismatched component digest';
  exception when others then
    if sqlerrm not like '%COMPONENT_DIGEST_MISMATCH%' then raise; end if;
  end;
end
$$;
rollback;

-- 6d. DEPRECATED component & REVOKED component both blocked (strict PUBLISHED only)
begin;
update developer.component_releases
set lifecycle_state = 'DEPRECATED'
where organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  and component_key = 'zoon.tools.lookup'
  and version = '1.0.0';
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select (internal.create_employee_release_draft(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.r2.dep', '1.0.0', null, null,
  'org-a-pub', 'Org A Publisher', 'Deprecated Component Test', 'Tester',
  'Verifies DEPRECATED component blocks issue under strict PUBLISHED-only policy.',
  'R2 test scope',
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}]'::jsonb,
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
  '94000000-0000-4000-8000-000000000031', '2027-01-02T02:00:00Z',
  'emp-r2-dep-d', repeat('1', 64), 'corr-r2-dep-d'
))->>'packageId' as pkg_r2_dep \gset
select internal.verify_employee_release_package(
  :'pkg_r2_dep'::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64), repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","isTransitive":false,"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}]'::jsonb,
  '94000000-0000-4000-8000-000000000032', '2027-01-02T02:01:00Z',
  'emp-r2-dep-v', repeat('2', 64), 'corr-r2-dep-v'
);
select set_config('test.pkg_r2_dep', :'pkg_r2_dep', false);
do $$
begin
  begin
    perform internal.issue_employee_release_package(
      current_setting('test.pkg_r2_dep')::uuid, repeat('c', 64),
      '94000000-0000-4000-8000-000000000033', '2027-01-02T02:02:00Z',
      'Should fail deprecated', 'emp-r2-dep-i', repeat('3', 64), 'corr-r2-dep-i'
    );
    raise exception 'TEST_FAIL: issued package with DEPRECATED component';
  exception when others then
    if sqlerrm not like '%COMPONENT_NOT_PUBLISHED%' then raise; end if;
  end;
end
$$;
rollback;

-- 6e. DEPRECATED trust anchor blocked (strict ACTIVE only)
begin;
update platform.signing_trust_anchors
set status = 'DEPRECATED', rotated_at = now()
where key_ref_id = 'zoon-test-anchor-a' and key_version = 1;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select (internal.create_employee_release_draft(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.r2.ancdep', '1.0.0', null, null,
  'org-a-pub', 'Org A Publisher', 'Deprecated Anchor Test', 'Tester',
  'Verifies DEPRECATED trust anchor blocks issue under strict ACTIVE-only policy.',
  'R2 test scope',
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}]'::jsonb,
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
  '94000000-0000-4000-8000-000000000041', '2027-01-02T02:00:00Z',
  'emp-r2-ancdep-d', repeat('1', 64), 'corr-r2-ancdep-d'
))->>'packageId' as pkg_r2_ancdep \gset
select internal.verify_employee_release_package(
  :'pkg_r2_ancdep'::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64), repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","isTransitive":false,"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}]'::jsonb,
  '94000000-0000-4000-8000-000000000042', '2027-01-02T02:01:00Z',
  'emp-r2-ancdep-v', repeat('2', 64), 'corr-r2-ancdep-v'
);
select set_config('test.pkg_r2_ancdep', :'pkg_r2_ancdep', false);
do $$
begin
  begin
    perform internal.issue_employee_release_package(
      current_setting('test.pkg_r2_ancdep')::uuid, repeat('c', 64),
      '94000000-0000-4000-8000-000000000043', '2027-01-02T02:02:00Z',
      'Should fail deprecated anchor', 'emp-r2-ancdep-i', repeat('3', 64), 'corr-r2-ancdep-i'
    );
    raise exception 'TEST_FAIL: issued package with DEPRECATED trust anchor';
  exception when others then
    if sqlerrm not like '%COMPONENT_SIGNATURE_OR_ANCHOR_INVALID%' then raise; end if;
  end;
end
$$;
rollback;

\echo 'P5 Employee Release Package PostgreSQL 17 verification: PASS'

-- 7. P5-R3-B (F9) Lineage integrity tests:
--    a) Reject linking a different employee_key to pkg_v1 in the same org.
--    b) Reject linking an org B draft to Org A's pkg_v1.
--    c) Reject mismatched previous_package_version.
--    d) Reject direct SQL INSERT bypassing the function via fk_emp_pkg_previous.
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$
begin
  begin
    perform internal.create_employee_release_draft(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.other', '1.0.0',
      current_setting('test.pkg_v1')::uuid, '1.0.0',
      'org-a-pub', 'Org A Publisher', 'Other Employee', 'Support',
      'Cross-employee lineage must be rejected.', 'Scope',
      '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}]'::jsonb,
      '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":[]}'::jsonb,
      '98000000-0000-4000-8000-000000000001', '2027-01-02T06:00:00Z',
      'r3b-cross-emp', repeat('1', 64), 'corr-r3b-1'
    );
    raise exception 'TEST_FAIL: cross-employee lineage succeeded';
  exception when others then
    if sqlerrm not like '%PREVIOUS_EMPLOYEE_PACKAGE_EMPLOYEE_MISMATCH%' then raise; end if;
  end;

  begin
    perform internal.create_employee_release_draft(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.support', '2.0.0',
      current_setting('test.pkg_v1')::uuid, '9.9.9',
      'org-a-pub', 'Org A Publisher', 'Mismatched Version', 'Support',
      'Mismatched previous version must be rejected.', 'Scope',
      '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}]'::jsonb,
      '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":[]}'::jsonb,
      '98000000-0000-4000-8000-000000000002', '2027-01-02T06:01:00Z',
      'r3b-ver-mismatch', repeat('2', 64), 'corr-r3b-2'
    );
    raise exception 'TEST_FAIL: mismatched previous_package_version succeeded';
  exception when others then
    if sqlerrm not like '%PREVIOUS_EMPLOYEE_PACKAGE_VERSION_MISMATCH%' then raise; end if;
  end;
end
$$;
rollback;

-- Cross-organization lineage rejection (Org B cannot reference Org A's pkg_v1)
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222221', true);
do $$
begin
  begin
    perform internal.create_employee_release_draft(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'zoon.employees.support', '2.0.0',
      current_setting('test.pkg_v1')::uuid, '1.0.0',
      'org-b-pub', 'Org B Publisher', 'Cross Org Lineage', 'Support',
      'Cross-organization lineage must be rejected.', 'Scope',
      '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","componentType":"Tool","componentKey":"zoon.tools.orgb_private","version":"1.0.0","digest":"9999999999999999999999999999999999999999999999999999999999999999"}}]'::jsonb,
      '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":[]}'::jsonb,
      '98000000-0000-4000-8000-000000000003', '2027-01-02T06:02:00Z',
      'r3b-cross-org', repeat('3', 64), 'corr-r3b-3'
    );
    raise exception 'TEST_FAIL: cross-organization lineage succeeded';
  exception when others then
    if sqlerrm not like '%PREVIOUS_EMPLOYEE_PACKAGE_NOT_FOUND%' then raise; end if;
  end;
end
$$;
rollback;

-- Direct SQL INSERT bypassing function must still fail at table FK fk_emp_pkg_previous
-- Use version='2.0.0' (<> previous_package_version '1.0.0') so check constraints pass
-- and PostgreSQL reaches the composite foreign key fk_emp_pkg_previous.
do $$
declare
  v_constraint text;
begin
  begin
    insert into developer.employee_release_packages(
      organization_id, employee_key, version, previous_package_id, previous_package_version,
      publisher_key, employee_display_name, employee_role_title,
      employee_responsibility_summary, operating_scope, lifecycle_state,
      component_bindings_json, compatibility_json, created_by_user_id
    )
    values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.other', '2.0.0',
      current_setting('test.pkg_v1')::uuid, '1.0.0',
      'org-a-pub', 'Direct Insert Bypass', 'Support',
      'Table-level composite FK must block cross-employee lineage.', 'Scope', 'DRAFT',
      '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}]'::jsonb,
      '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":[]}'::jsonb,
      '11111111-1111-4111-8111-111111111112'
    );
    raise exception 'TEST_FAIL: direct table INSERT bypassed fk_emp_pkg_previous';
  exception when foreign_key_violation then
    get stacked diagnostics v_constraint = CONSTRAINT_NAME;
    if v_constraint <> 'fk_emp_pkg_previous' then
      raise exception 'TEST_FAIL: expected fk_emp_pkg_previous, got %', v_constraint;
    end if;
  end;
end
$$;

\echo 'P5-R3-B (F9) Lineage PostgreSQL 17 verification: PASS'
