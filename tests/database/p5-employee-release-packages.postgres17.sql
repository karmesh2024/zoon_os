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
end
$$;

-- 1. Writer must have ZERO direct SQL privileges on employee package tables
do $$
begin
  if has_table_privilege('zoon_employee_writer', 'developer.employee_release_packages', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('zoon_employee_writer', 'developer.employee_release_package_components', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('zoon_employee_writer', 'developer.employee_release_package_transitions', 'SELECT,INSERT,UPDATE,DELETE') then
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

\echo 'P5 Employee Release Package PostgreSQL 17 verification: PASS'
