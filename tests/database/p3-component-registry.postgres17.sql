-- ZOON Component Registry v1.2 — P3-2 PostgreSQL 17 Verification Suite
-- Disposable database ONLY. Tests real roles, RLS, triggers, transactions,
-- atomicity, immutability, multi-signature rotation, and spoofing rejection.

-- 1. Seed two isolated organizations, verified users, roles, and platform operator
do $$
declare
  v_org_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_org_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_dev_a_auth uuid := '11111111-1111-4111-8111-111111111111';
  v_dev_a_user uuid := '11111111-1111-4111-8111-111111111112';
  v_dev_b_auth uuid := '22222222-2222-4222-8222-222222222221';
  v_dev_b_user uuid := '22222222-2222-4222-8222-222222222222';
  v_plat_auth  uuid := '33333333-3333-4333-8333-333333333331';
  v_plat_user  uuid := '33333333-3333-4333-8333-333333333332';
  v_role_a uuid;
  v_role_b uuid;
  v_owner_role_a uuid;
  v_owner_role_b uuid;
  v_mem_a uuid;
  v_mem_b uuid;
  v_plat_role_id uuid;
begin
  insert into auth.users(id, email, email_confirmed_at) values
    (v_dev_a_auth, 'deva@example.test', now()),
    (v_dev_b_auth, 'devb@example.test', now()),
    (v_plat_auth,  'plat@example.test', now());

  insert into identity.users(id, status) values
    (v_dev_a_user, 'ACTIVE'),
    (v_dev_b_user, 'ACTIVE'),
    (v_plat_user,  'ACTIVE');

  insert into identity.auth_identities(user_id, provider, issuer, provider_subject, auth_user_id, provider_email, email_verified) values
    (v_dev_a_user, 'supabase', 'test', v_dev_a_auth::text, v_dev_a_auth, 'deva@example.test', true),
    (v_dev_b_user, 'supabase', 'test', v_dev_b_auth::text, v_dev_b_auth, 'devb@example.test', true),
    (v_plat_user,  'supabase', 'test', v_plat_auth::text,  v_plat_auth,  'plat@example.test', true);

  insert into identity.organizations(id, slug, name, organization_type, status) values
    (v_org_a, 'org-a-test', 'Org A', 'DEVELOPER_COMPANY', 'ACTIVE'),
    (v_org_b, 'org-b-test', 'Org B', 'DEVELOPER_COMPANY', 'ACTIVE');

  insert into identity.organization_memberships(organization_id, user_id, status, joined_at)
    values (v_org_a, v_dev_a_user, 'ACTIVE', now()) returning id into v_mem_a;
  insert into identity.organization_memberships(organization_id, user_id, status, joined_at)
    values (v_org_b, v_dev_b_user, 'ACTIVE', now()) returning id into v_mem_b;

  -- Satisfy Migration 007/010 owner-graph invariant: exactly one active primary owner per DEVELOPER_COMPANY
  insert into identity.organization_ownerships(organization_id, user_id, is_primary, started_at, ended_at) values
    (v_org_a, v_dev_a_user, true, now(), null),
    (v_org_b, v_dev_b_user, true, now(), null);

  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_a, 'DEVELOPER_OWNER', 'Developer Owner', true) returning id into v_owner_role_a;
  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_b, 'DEVELOPER_OWNER', 'Developer Owner', true) returning id into v_owner_role_b;

  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_a, 'DEV_MANAGER', 'Dev Manager', true) returning id into v_role_a;
  insert into identity.organization_roles(organization_id, role_key, name, is_system)
    values (v_org_b, 'DEV_MANAGER', 'Dev Manager', true) returning id into v_role_b;

  insert into identity.role_permissions(organization_id, role_id, permission_id, permission_scope)
  select v_org_a, v_role_a, id, 'ORGANIZATION'
  from identity.permission_catalog
  where permission_key in ('developer.components.manage','developer.components.validate','developer.components.deprecate','developer.components.resolve');

  insert into identity.role_permissions(organization_id, role_id, permission_id, permission_scope)
  select v_org_b, v_role_b, id, 'ORGANIZATION'
  from identity.permission_catalog
  where permission_key in ('developer.components.manage','developer.components.validate','developer.components.deprecate','developer.components.resolve');

  insert into identity.membership_role_assignments(membership_id, organization_id, role_id) values
    (v_mem_a, v_org_a, v_owner_role_a),
    (v_mem_b, v_org_b, v_owner_role_b),
    (v_mem_a, v_org_a, v_role_a),
    (v_mem_b, v_org_b, v_role_b);

  -- Create separate platform signer+publisher+trust-anchor-admin role assignment for platform user
  select id into v_plat_role_id from identity.platform_roles where role_key = 'PLATFORM_SECURITY_ADMIN';
  insert into identity.platform_role_permissions(role_id, permission_id, permission_scope)
  select v_plat_role_id, id, 'PLATFORM'
  from identity.permission_catalog
  where permission_key in ('platform.components.sign','platform.components.publish','platform.components.revoke','platform.components.retire','platform.components.resolve','platform.trust_anchors.manage')
  on conflict do nothing;

  insert into identity.platform_role_assignments(user_id, role_id)
  values (v_plat_user, v_plat_role_id);
end
$$;

-- 2. Register two trust anchors via zoon_trust_anchor_admin (key rotation test)
begin;
set local role zoon_trust_anchor_admin;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333331', true);
select internal.register_signing_trust_anchor(
  'zoon-key-1', 1, 'test', 'local-development',
  E'-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAtest1\n-----END PUBLIC KEY-----',
  repeat('1', 64)
) as anchor_1 \gset
select internal.register_signing_trust_anchor(
  'zoon-key-2', 2, 'test', 'local-development',
  E'-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAtest2\n-----END PUBLIC KEY-----',
  repeat('2', 64)
) as anchor_2 \gset
commit;
select set_config('test.anchor_1', :'anchor_1', false);
select set_config('test.anchor_2', :'anchor_2', false);

-- 3. Verify writer has ZERO direct SQL privileges on registry tables
do $$
begin
  if has_table_privilege('zoon_component_writer', 'developer.components', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('zoon_component_writer', 'developer.component_releases', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('zoon_component_writer', 'developer.component_release_transitions', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('zoon_component_writer', 'platform.component_release_signatures', 'SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('zoon_component_writer', 'platform.signing_trust_anchors', 'SELECT,INSERT,UPDATE,DELETE') then
    raise exception 'TEST_FAIL: writer role must have ZERO direct table privileges';
  end if;
end
$$;

-- 4. Reject actor spoofing / missing auth claim
begin;
set local role zoon_component_writer;
select set_config('request.jwt.claim.sub', '', true);
do $$
begin
  begin
    perform internal.create_component_release_draft(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'org-a-pub', 'Tool', 'zoon.tools.spoof', '1.0.0',
      'Spoof Test', 'Should fail', '{"k":"v"}', null, 'EMPTY', null,
      'NOT_APPLICABLE', null, null, '{}'::jsonb, '{}'::jsonb, '{"visibility":"PRIVATE_ORG"}'::jsonb,
      'PRIVATE_ORG', '{}'::uuid[], '90000000-0000-4000-8000-000000000001', '2026-12-31T10:00:00Z',
      'spoof-key-1', repeat('a', 64), 'corr-spoof'
    );
    raise exception 'TEST_FAIL: unauthenticated actor was allowed';
  exception when others then
    if sqlerrm not like '%COMPONENT_ACTOR_AUTH_REQUIRED%' then raise; end if;
  end;
end
$$;
rollback;

-- 5. Create draft as Org A developer + prove idempotency
begin;
set local role zoon_component_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select (internal.create_component_release_draft(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'org-a-pub', 'Tool', 'zoon.tools.alpha', '1.0.0',
  'Alpha Tool', 'Valid tool', '{"tool":"alpha"}', null, 'EMPTY', null,
  'NOT_APPLICABLE', null, null, '{"mode":"NOT_APPLICABLE"}'::jsonb, '{}'::jsonb,
  '{"visibility":"PRIVATE_ORG"}'::jsonb, 'PRIVATE_ORG', '{}'::uuid[],
  '90000000-0000-4000-8000-000000000010', '2026-12-31T10:00:00Z',
  'idem-draft-1', repeat('a', 64), 'corr-1'
))->>'releaseId' as release_a \gset
select set_config('test.release_a', :'release_a', false);

-- Same idempotency key + same hash returns identical releaseId
do $$
declare
  v_replay jsonb;
begin
  v_replay := internal.create_component_release_draft(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'org-a-pub', 'Tool', 'zoon.tools.alpha', '1.0.0',
    'Alpha Tool', 'Valid tool', '{"tool":"alpha"}', null, 'EMPTY', null,
    'NOT_APPLICABLE', null, null, '{"mode":"NOT_APPLICABLE"}'::jsonb, '{}'::jsonb,
    '{"visibility":"PRIVATE_ORG"}'::jsonb, 'PRIVATE_ORG', '{}'::uuid[],
    '90000000-0000-4000-8000-000000000010', '2026-12-31T10:00:00Z',
    'idem-draft-1', repeat('a', 64), 'corr-1'
  );
  if v_replay->>'releaseId' <> current_setting('test.release_a') then
    raise exception 'TEST_FAIL: idempotency replay mismatch';
  end if;
end
$$;
commit;

-- 6. Prove Org B cannot read Org A PRIVATE_ORG release (RLS isolation)
begin;
set local role zoon_component_reader;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222221', true);
do $$
declare
  v_cnt int;
begin
  select count(*) into v_cnt from developer.component_releases;
  if v_cnt <> 0 then
    raise exception 'TEST_FAIL: Org B saw % releases belonging to Org A', v_cnt;
  end if;
end
$$;
rollback;

-- 7. Prove DRAFT -> VALIDATED -> SIGNED (with anchor 1) -> second signature (key rotation anchor 2) -> PUBLISHED
--    and prove signing does NOT authorize publishing by Org A developer.
-- Reject illegal DRAFT -> PUBLISHED skip and non-monotonic timestamp
begin;
set local role zoon_component_writer;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333331', true);
do $$
begin
  begin
    perform internal.transition_component_release_state(
      current_setting('test.release_a')::uuid, 'PUBLISHED', null,
      '90000000-0000-4000-8000-000000000098', '2026-12-31T10:01:00Z',
      'Illegal skip from DRAFT', null, false, 'idem-skip-1', repeat('9', 64), 'corr-skip'
    );
    raise exception 'TEST_FAIL: DRAFT -> PUBLISHED skip succeeded';
  exception when others then
    if sqlerrm not like '%INVALID_STATE_TRANSITION%' then raise; end if;
  end;
end
$$;
rollback;

begin;
set local role zoon_component_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select internal.transition_component_release_state(
  :'release_a'::uuid, 'VALIDATED', repeat('c', 64),
  '90000000-0000-4000-8000-000000000011', '2026-12-31T10:01:00Z',
  'Schema validated', null, false, 'idem-val-1', repeat('b', 64), 'corr-2'
);
-- Org A cannot publish (separate platform.components.publish required)
do $$
begin
  begin
    perform internal.transition_component_release_state(
      current_setting('test.release_a')::uuid, 'PUBLISHED', null,
      '90000000-0000-4000-8000-000000000099', '2026-12-31T10:02:00Z',
      'Unauthorized publish', null, false, 'idem-pub-deny', repeat('f', 64), 'corr-deny'
    );
    raise exception 'TEST_FAIL: developer was allowed to publish';
  exception when others then
    if sqlerrm not like '%COMPONENT_AUTHORIZATION_DENIED%' then raise; end if;
  end;
end
$$;
commit;

-- Sign with anchor 1, rotate and add anchor 2 signature without losing anchor 1 signature, then publish
begin;
set local role zoon_component_writer;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333331', true);
select internal.sign_component_release(
  :'release_a'::uuid, '70000000-0000-4000-8000-000000000001', :'anchor_1'::uuid,
  repeat('c', 64), 'local-development', 'test', 'NON_PRODUCTION_LOCAL',
  '{"format":"ZOON_ARTIFACT_CERTIFICATION_V1","seq":1}', '2026-12-31T10:02:00Z',
  '90000000-0000-4000-8000-000000000012', 'idem-sign-1', repeat('c', 64), 'corr-sign-1'
);
select internal.sign_component_release(
  :'release_a'::uuid, '70000000-0000-4000-8000-000000000002', :'anchor_2'::uuid,
  repeat('c', 64), 'local-development', 'test', 'NON_PRODUCTION_LOCAL',
  '{"format":"ZOON_ARTIFACT_CERTIFICATION_V1","seq":2}', '2026-12-31T10:03:00Z',
  '90000000-0000-4000-8000-000000000013', 'idem-sign-2', repeat('d', 64), 'corr-sign-2'
);
select internal.transition_component_release_state(
  :'release_a'::uuid, 'PUBLISHED', null,
  '90000000-0000-4000-8000-000000000014', '2026-12-31T10:04:00Z',
  'Approved for release', null, false, 'idem-pub-1', repeat('e', 64), 'corr-pub-1'
);
commit;

-- 8. Verify both historical signatures retained, post-VALIDATED mutation blocked, DELETE blocked, DEPRECATED->RETIRED fails closed
do $$
declare
  v_sig_count int;
  v_release_id uuid := current_setting('test.release_a')::uuid;
begin
  select count(*) into v_sig_count from platform.component_release_signatures where release_id = v_release_id;
  if v_sig_count <> 2 then
    raise exception 'TEST_FAIL: expected 2 historical signatures after key rotation, got %', v_sig_count;
  end if;

  begin
    update developer.component_releases set canonical_payload_text = '{"tampered":true}' where id = v_release_id;
    raise exception 'TEST_FAIL: post-VALIDATED payload mutation succeeded';
  exception when others then
    if sqlerrm not like '%IMMUTABLE_POST_VALIDATION_MUTATION%' then raise; end if;
  end;

  begin
    delete from developer.component_release_transitions where release_id = v_release_id;
    raise exception 'TEST_FAIL: transition history DELETE succeeded';
  exception when others then
    if sqlerrm not like '%COMPONENT_REGISTRY_LEDGER_IS_APPEND_ONLY%' then raise; end if;
  end;

  begin
    delete from platform.component_release_signatures where release_id = v_release_id;
    raise exception 'TEST_FAIL: historical signature DELETE succeeded';
  exception when others then
    if sqlerrm not like '%COMPONENT_REGISTRY_LEDGER_IS_APPEND_ONLY%' then raise; end if;
  end;

  begin
    delete from developer.component_releases where id = v_release_id;
    raise exception 'TEST_FAIL: release DELETE succeeded';
  exception when others then
    if sqlerrm not like '%COMPONENT_REGISTRY_RECORDS_ARE_NON_DELETABLE%' then raise; end if;
  end;
end
$$;

-- Reject non-monotonic timestamp
begin;
set local role zoon_component_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$
begin
  begin
    perform internal.transition_component_release_state(
      current_setting('test.release_a')::uuid, 'DEPRECATED', null,
      '90000000-0000-4000-8000-000000000097', '2026-12-31T09:59:00Z',
      'Backdated deprecation', null, false, 'idem-backdate-1', repeat('8', 64), 'corr-backdate'
    );
    raise exception 'TEST_FAIL: non-monotonic timestamp succeeded';
  exception when others then
    if sqlerrm not like '%NON_MONOTONIC_TIMESTAMP%' then raise; end if;
  end;
end
$$;
rollback;

-- DEPRECATED then attempt RETIRED -> must fail closed
begin;
set local role zoon_component_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select internal.transition_component_release_state(
  :'release_a'::uuid, 'DEPRECATED', null,
  '90000000-0000-4000-8000-000000000015', '2026-12-31T10:05:00Z',
  'Superseded by 1.1.0', null, false, 'idem-dep-1', repeat('1', 64), 'corr-dep-1'
);
commit;

begin;
set local role zoon_component_writer;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333331', true);
do $$
begin
  begin
    perform internal.transition_component_release_state(
      current_setting('test.release_a')::uuid, 'RETIRED', null,
      '90000000-0000-4000-8000-000000000016', '2026-12-31T10:06:00Z',
      'Attempt retire without verifier', null, false, 'idem-ret-1', repeat('2', 64), 'corr-ret-1'
    );
    raise exception 'TEST_FAIL: DEPRECATED -> RETIRED bypassed fail-closed guard';
  exception when others then
    if sqlerrm not like '%RETIREMENT_ELIGIBILITY_VERIFICATION_UNAVAILABLE%' then raise; end if;
  end;
end
$$;
rollback;

\echo 'P3-2 PostgreSQL 17 Component Registry verification: PASS'
