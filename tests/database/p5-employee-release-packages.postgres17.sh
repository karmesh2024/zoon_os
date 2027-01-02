#!/usr/bin/env bash
set -euo pipefail
: "${ZOON_TEST_DATABASE_URL:?ZOON_TEST_DATABASE_URL is required}"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
psql_cmd=(psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1)

"${psql_cmd[@]}" --command "
  drop schema if exists identity cascade;
  drop schema if exists governance cascade;
  drop schema if exists internal cascade;
  drop schema if exists platform cascade;
  drop schema if exists developer cascade;
  drop schema if exists connect cascade;
  drop schema if exists customer cascade;
  drop schema if exists chat cascade;
  drop schema if exists execution cascade;
  drop schema if exists memory cascade;
  drop schema if exists billing cascade;
  drop schema if exists auth cascade;
"

"${psql_cmd[@]}" --command "
  do \$\$ begin
    if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
    if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
  end \$\$;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable
    as \$\$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
"

for migration in \
  "20261207103648_001_identity_organization_foundation.sql" \
  "20261207103659_002_internal_schema_default_privileges.sql" \
  "20261207104019_003_platform_authority_and_secure_invitations.sql" \
  "20261207104047_004_seed_platform_roles_and_permissions.sql" \
  "20261207104458_005_first_platform_owner_bootstrap.sql" \
  "20261207142700_006_identity_runtime_reader_role.sql" \
  "20261208105924_remove_temporary_identity_reader_membership.sql" \
  "20261211180000_007_b1_atomic_organization_creation.sql" \
  "20261211210000_008_b1_platform_user_directory_reader.sql" \
  "20261213203000_009_b1_organization_creation_contract_hardening.sql" \
  "20261227101240_010_b1_owner_graph_trigger_security_definer.sql"; do
  "${psql_cmd[@]}" --file "$repo_root/supabase/migrations/$migration"
done

"${psql_cmd[@]}" --file "$repo_root/docs/sql-drafts/p3_2_component_registry.draft.sql"
"${psql_cmd[@]}" --file "$repo_root/docs/sql-drafts/p5_employee_release_packages.draft.sql"
"${psql_cmd[@]}" --file "$repo_root/tests/database/p5-employee-release-packages.postgres17.sql"

# R1: True two-session concurrent race test (PATCH/update vs verify on stale revision 1)
race_pkg_id="$("${psql_cmd[@]}" --quiet --tuples-only --no-align --command "
  begin;
  set local role zoon_employee_writer;
  select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select (internal.create_employee_release_draft(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.race', '1.0.0', null, null,
    'org-a-pub', 'Org A Publisher', 'Race Employee', 'Race Tester',
    'Validates atomic draft_revision guard against concurrent verify/update race.',
    'Race test scope',
    '[{\"slotKey\":\"primary-tool\",\"roleInEmployee\":\"Lookup\",\"componentRef\":{\"organizationId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa\",\"componentType\":\"Tool\",\"componentKey\":\"zoon.tools.lookup\",\"version\":\"1.0.0\",\"digest\":\"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\"}}]'::jsonb,
    '{\"minRegistryPayloadFormat\":\"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2\",\"requiredExecutionModes\":[\"SANDBOX\"],\"requiredCapabilities\":[\"tool.read\"]}'::jsonb,
    '92000000-0000-4000-8000-000000000101', '2027-01-02T01:10:00Z',
    'emp-race-draft-1', repeat('a', 64), 'corr-race-1'
  ))->>'packageId';
  commit;
" | tail -n 1 | tr -d '[:space:]')"

if [[ -z "$race_pkg_id" ]]; then
  echo "R1 race test failed to create draft package"
  exit 1
fi

tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

# Session A: updates the draft (rev 1 -> 2), holds the row lock briefly, then commits
psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  set local role zoon_employee_writer;
  select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select internal.update_employee_release_draft(
    '${race_pkg_id}'::uuid, 'Race Employee Modified', 'Race Tester',
    'Modified concurrently while verify was in flight with stale revision 1.',
    'Race test scope',
    '[{\"slotKey\":\"primary-tool\",\"roleInEmployee\":\"Lookup\",\"componentRef\":{\"organizationId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa\",\"componentType\":\"Tool\",\"componentKey\":\"zoon.tools.lookup\",\"version\":\"1.0.0\",\"digest\":\"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\"}}]'::jsonb,
    '{\"minRegistryPayloadFormat\":\"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2\",\"requiredExecutionModes\":[\"SANDBOX\"],\"requiredCapabilities\":[\"tool.read\"]}'::jsonb,
    'emp-race-upd-1', repeat('b', 64), 'corr-race-upd-1'
  );
  select pg_sleep(1.5);
  commit;
" > "$tmpdir/session_a.out" 2>&1 &
pid_a=$!

sleep 0.4

# Session B: attempts verify with stale expected_draft_revision=1 while Session A holds lock
set +e
psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  set local role zoon_employee_writer;
  select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select internal.verify_employee_release_package(
    '${race_pkg_id}'::uuid,
    1,
    '{\"payloadFormat\":\"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1\"}',
    repeat('c', 64),
    repeat('d', 64),
    '{\"format\":\"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1\",\"overallStatus\":\"VERIFIED\",\"bindingResults\":[]}'::jsonb,
    '[{\"slotKey\":\"primary-tool\",\"roleInEmployee\":\"Lookup\",\"isTransitive\":false,\"organizationId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa\",\"componentType\":\"Tool\",\"componentKey\":\"zoon.tools.lookup\",\"version\":\"1.0.0\",\"digest\":\"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\"}]'::jsonb,
    '92000000-0000-4000-8000-000000000102', '2027-01-02T01:11:00Z',
    'emp-race-ver-1', repeat('c', 64), 'corr-race-ver-1'
  );
  commit;
" > "$tmpdir/session_b.out" 2>&1
rc_b=$?
set -e

wait "$pid_a"

if [[ "$rc_b" -eq 0 ]] || ! grep -q "DRAFT_REVISION_CONFLICT" "$tmpdir/session_b.out"; then
  echo "R1 concurrent race test FAILED: stale verify was not rejected with DRAFT_REVISION_CONFLICT"
  cat "$tmpdir/session_b.out"
  exit 1
fi

# Confirm row remained DRAFT at revision 2 with zero Split-Brain state
race_state="$("${psql_cmd[@]}" --quiet --tuples-only --no-align --command "
  select lifecycle_state || ':' || draft_revision::text || ':' || coalesce(package_digest, 'NULL')
  from developer.employee_release_packages
  where id = '${race_pkg_id}'::uuid;
" | tail -n 1 | tr -d '[:space:]')"

if [[ "$race_state" != "DRAFT:2:NULL" ]]; then
  echo "R1 concurrent race test FAILED: unexpected post-race state '$race_state' (expected DRAFT:2:NULL)"
  exit 1
fi

# R1 Direction 2: Reverse concurrent race test (verify commits first, update waits & fails)
race_pkg_2_id="$("${psql_cmd[@]}" --quiet --tuples-only --no-align --command "
  begin;
  set local role zoon_employee_writer;
  select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select (internal.create_employee_release_draft(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.race.reverse', '1.0.0', null, null,
    'org-a-pub', 'Org A Publisher', 'Reverse Race Original', 'Race Tester',
    'Validates that update waits for verify and fails once package is VERIFIED.',
    'Reverse race test scope',
    '[{\"slotKey\":\"primary-tool\",\"roleInEmployee\":\"Lookup\",\"componentRef\":{\"organizationId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa\",\"componentType\":\"Tool\",\"componentKey\":\"zoon.tools.lookup\",\"version\":\"1.0.0\",\"digest\":\"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\"}}]'::jsonb,
    '{\"minRegistryPayloadFormat\":\"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2\",\"requiredExecutionModes\":[\"SANDBOX\"],\"requiredCapabilities\":[\"tool.read\"]}'::jsonb,
    '92000000-0000-4000-8000-000000000201', '2027-01-02T01:20:00Z',
    'emp-rev-race-draft-1', repeat('1', 64), 'corr-rev-race-1'
  ))->>'packageId';
  commit;
" | tail -n 1 | tr -d '[:space:]')"

if [[ -z "$race_pkg_2_id" ]]; then
  echo "R1 reverse race test failed to create draft package"
  exit 1
fi

# Session A: verifies the draft (rev 1 -> VERIFIED), holds row lock briefly, then commits
psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  set local role zoon_employee_writer;
  select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select internal.verify_employee_release_package(
    '${race_pkg_2_id}'::uuid,
    1,
    '{\"payloadFormat\":\"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1\"}',
    repeat('e', 64),
    repeat('f', 64),
    '{\"format\":\"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1\",\"overallStatus\":\"VERIFIED\",\"bindingResults\":[]}'::jsonb,
    '[{\"slotKey\":\"primary-tool\",\"roleInEmployee\":\"Lookup\",\"isTransitive\":false,\"organizationId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa\",\"componentType\":\"Tool\",\"componentKey\":\"zoon.tools.lookup\",\"version\":\"1.0.0\",\"digest\":\"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\"}]'::jsonb,
    '92000000-0000-4000-8000-000000000202', '2027-01-02T01:21:00Z',
    'emp-rev-race-ver-1', repeat('2', 64), 'corr-rev-race-ver-1'
  );
  select pg_sleep(1.5);
  commit;
" > "$tmpdir/rev_session_a.out" 2>&1 &
rev_pid_a=$!

sleep 0.4

# Session B: attempts draft update while Session A holds lock during verify
set +e
psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  set local role zoon_employee_writer;
  select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select internal.update_employee_release_draft(
    '${race_pkg_2_id}'::uuid, 'Reverse Race Tampered', 'Tampered Role',
    'Must be rejected because verify acquired the lock and sealed the draft first.',
    'Tampered scope',
    '[{\"slotKey\":\"tampered-tool\",\"roleInEmployee\":\"Tamper\",\"componentRef\":{\"organizationId\":\"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa\",\"componentType\":\"Tool\",\"componentKey\":\"zoon.tools.tampered\",\"version\":\"9.9.9\",\"digest\":\"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\"}}]'::jsonb,
    '{\"minRegistryPayloadFormat\":\"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2\",\"requiredExecutionModes\":[\"PRODUCTION\"],\"requiredCapabilities\":[]}'::jsonb,
    'emp-rev-race-upd-1', repeat('3', 64), 'corr-rev-race-upd-1'
  );
  commit;
" > "$tmpdir/rev_session_b.out" 2>&1
rev_rc_b=$?
set -e

wait "$rev_pid_a"

if [[ "$rev_rc_b" -eq 0 ]] || ! grep -q "EMPLOYEE_PACKAGE_IMMUTABLE_POST_VERIFICATION" "$tmpdir/rev_session_b.out"; then
  echo "R1 reverse concurrent race test FAILED: post-verify update was not rejected with EMPLOYEE_PACKAGE_IMMUTABLE_POST_VERIFICATION"
  cat "$tmpdir/rev_session_b.out"
  exit 1
fi

# Confirm row remained VERIFIED at revision 1 with zero field/component mutation
rev_race_state="$("${psql_cmd[@]}" --quiet --tuples-only --no-align --command "
  select lifecycle_state
         || '|' || draft_revision::text
         || '|' || employee_display_name
         || '|' || operating_scope
         || '|' || package_digest
         || '|' || (component_bindings_json->0->>'slotKey')
  from developer.employee_release_packages
  where id = '${race_pkg_2_id}'::uuid;
" | tail -n 1)"

expected_rev_state="VERIFIED|1|Reverse Race Original|Reverse race test scope|$(printf 'e%.0s' {1..64})|primary-tool"
if [[ "$rev_race_state" != "$expected_rev_state" ]]; then
  echo "R1 reverse concurrent race test FAILED: unexpected post-race state '$rev_race_state' (expected '$expected_rev_state')"
  exit 1
fi

echo "P5 Employee Release Package PostgreSQL 17 draft verification + bidirectional R1 race tests: PASS"

# R2 Concurrent Race Test A: component REVOKED acquires FOR UPDATE first, issue waits on FOR SHARE & fails
r2_comp_pkg_id="$("${psql_cmd[@]}" --quiet --tuples-only --no-align <<'SQL' | tail -n 1 | tr -d '[:space:]'
begin;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select (internal.create_employee_release_draft(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.r2.race.comp', '1.0.0', null, null,
  'org-a-pub', 'Org A Publisher', 'R2 Component Race', 'Tester',
  'Validates FOR SHARE blocks issue until concurrent component revoke commits.',
  'R2 race scope',
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}]'::jsonb,
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
  '95000000-0000-4000-8000-000000000001', '2027-01-02T03:00:00Z',
  'emp-r2-race-c-d', repeat('1', 64), 'corr-r2-race-c-d'
))->>'packageId' as pid \gset
select internal.verify_employee_release_package(
  :'pid'::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64), repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","isTransitive":false,"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.lookup","version":"1.0.0","digest":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}]'::jsonb,
  '95000000-0000-4000-8000-000000000002', '2027-01-02T03:01:00Z',
  'emp-r2-race-c-v', repeat('2', 64), 'corr-r2-race-c-v'
);
select :'pid';
commit;
SQL
)"

if [[ -z "$r2_comp_pkg_id" ]]; then
  echo "R2 component race test failed to create verified package"
  exit 1
fi

# Session A: revokes component release inside a transaction, holds FOR UPDATE lock, commits
psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  update developer.component_releases
  set lifecycle_state = 'REVOKED'
  where organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    and component_key = 'zoon.tools.lookup'
    and version = '1.0.0';
  select pg_sleep(1.5);
  commit;
" > "$tmpdir/r2_comp_a.out" 2>&1 &
r2_comp_pid_a=$!

sleep 0.4

# Session B: tries to issue while revoke holds lock; MUST wait on FOR SHARE then fail with COMPONENT_NOT_PUBLISHED
set +e
psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  set local role zoon_employee_writer;
  select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select internal.issue_employee_release_package(
    '${r2_comp_pkg_id}'::uuid,
    repeat('c', 64),
    '95000000-0000-4000-8000-000000000003', '2027-01-02T03:02:00Z',
    'Race issue during revoke', 'emp-r2-race-c-i', repeat('3', 64), 'corr-r2-race-c-i'
  );
  commit;
" > "$tmpdir/r2_comp_b.out" 2>&1
r2_comp_rc_b=$?
set -e

wait "$r2_comp_pid_a"

if [[ "$r2_comp_rc_b" -eq 0 ]] || ! grep -q "COMPONENT_NOT_PUBLISHED" "$tmpdir/r2_comp_b.out"; then
  echo "R2 component revoke vs issue race test FAILED"
  cat "$tmpdir/r2_comp_b.out"
  exit 1
fi

r2_comp_state="$("${psql_cmd[@]}" --quiet --tuples-only --no-align --command "
  select lifecycle_state from developer.employee_release_packages where id = '${r2_comp_pkg_id}'::uuid;
" | tail -n 1 | tr -d '[:space:]')"
if [[ "$r2_comp_state" != "VERIFIED" ]]; then
  echo "R2 component race test FAILED: package transitioned to '$r2_comp_state' instead of staying VERIFIED"
  exit 1
fi

# R2 Concurrent Race Test B: trust anchor REVOKED acquires FOR UPDATE first, issue waits on FOR SHARE & fails
r2_anc_pkg_id="$("${psql_cmd[@]}" --quiet --tuples-only --no-align <<'SQL' | tail -n 1 | tr -d '[:space:]'
begin;
insert into identity.role_permissions(organization_id, role_id, permission_id, permission_scope)
  select 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', r.id, pc.id, 'ORGANIZATION'
  from identity.organization_roles r, identity.permission_catalog pc
  where r.organization_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    and r.role_key = 'EMP_MANAGER'
    and pc.permission_key in ('developer.employees.verify', 'developer.employees.issue')
  on conflict do nothing;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222221', true);
select (internal.create_employee_release_draft(
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'zoon.employees.r2.race.anc', '1.0.0', null, null,
  'org-b-pub', 'Org B Publisher', 'R2 Anchor Race', 'Tester',
  'Validates FOR SHARE blocks issue until concurrent trust anchor revoke commits.',
  'R2 race scope',
  '[{"slotKey":"private-tool","roleInEmployee":"Private","componentRef":{"organizationId":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","componentType":"Tool","componentKey":"zoon.tools.orgb_private","version":"1.0.0","digest":"9999999999999999999999999999999999999999999999999999999999999999"}}]'::jsonb,
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
  '95000000-0000-4000-8000-000000000011', '2027-01-02T03:10:00Z',
  'emp-r2-race-a-d', repeat('1', 64), 'corr-r2-race-a-d'
))->>'packageId' as pid \gset
select internal.verify_employee_release_package(
  :'pid'::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64), repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  '[{"slotKey":"private-tool","roleInEmployee":"Private","isTransitive":false,"organizationId":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","componentType":"Tool","componentKey":"zoon.tools.orgb_private","version":"1.0.0","digest":"9999999999999999999999999999999999999999999999999999999999999999"}]'::jsonb,
  '95000000-0000-4000-8000-000000000012', '2027-01-02T03:11:00Z',
  'emp-r2-race-a-v', repeat('2', 64), 'corr-r2-race-a-v'
);
select :'pid';
commit;
SQL
)"

if [[ -z "$r2_anc_pkg_id" ]]; then
  echo "R2 anchor race test failed to create verified package"
  exit 1
fi

psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  update platform.signing_trust_anchors
  set status = 'REVOKED', revoked_at = now()
  where key_ref_id = 'zoon-test-anchor-b' and key_version = 1;
  select pg_sleep(1.5);
  commit;
" > "$tmpdir/r2_anc_a.out" 2>&1 &
r2_anc_pid_a=$!

sleep 0.4

set +e
psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  set local role zoon_employee_writer;
  select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222221', true);
  select internal.issue_employee_release_package(
    '${r2_anc_pkg_id}'::uuid,
    repeat('c', 64),
    '95000000-0000-4000-8000-000000000013', '2027-01-02T03:12:00Z',
    'Race issue during anchor revoke', 'emp-r2-race-a-i', repeat('3', 64), 'corr-r2-race-a-i'
  );
  commit;
" > "$tmpdir/r2_anc_b.out" 2>&1
r2_anc_rc_b=$?
set -e

wait "$r2_anc_pid_a"

if [[ "$r2_anc_rc_b" -eq 0 ]] || ! grep -q "COMPONENT_SIGNATURE_OR_ANCHOR_INVALID" "$tmpdir/r2_anc_b.out"; then
  echo "R2 trust anchor revoke vs issue race test FAILED"
  cat "$tmpdir/r2_anc_b.out"
  exit 1
fi

r2_anc_state="$("${psql_cmd[@]}" --quiet --tuples-only --no-align --command "
  select lifecycle_state from developer.employee_release_packages where id = '${r2_anc_pkg_id}'::uuid;
" | tail -n 1 | tr -d '[:space:]')"
if [[ "$r2_anc_state" != "VERIFIED" ]]; then
  echo "R2 anchor race test FAILED: package transitioned to '$r2_anc_state' instead of staying VERIFIED"
  exit 1
fi

echo "P5 Employee Release Package PostgreSQL 17 R1 + R2 revoke-first race tests: PASS"

# R2 Reverse Concurrent Race Test 2A: issue acquires FOR SHARE first & commits ISSUED;
# concurrent component REVOKED MUST wait until issue commits, then commit cleanly.
r2_rev_comp_pkg_id="$("${psql_cmd[@]}" --quiet --tuples-only --no-align <<'SQL' | tail -n 1 | tr -d '[:space:]'
begin;
do $$
declare
  v_org_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_dev_a_user uuid := '11111111-1111-4111-8111-111111111112';
  v_comp_id uuid;
  v_rel_id uuid;
  v_anc_id uuid;
begin
  insert into developer.components(
    organization_id, publisher_key, component_type, component_key,
    display_name, description, created_by_user_id
  )
  values (
    v_org_a, 'org-a-pub', 'Tool', 'zoon.tools.r2rev_comp',
    'R2 Reverse Comp Tool', 'Isolated tool for issue-first vs component-revoke test', v_dev_a_user
  )
  returning id into v_comp_id;

  insert into developer.component_releases(
    component_id, organization_id, publisher_key, component_type, component_key, version,
    lifecycle_state, canonical_payload_text, content_storage_ref, legal_payload_digest,
    dependency_closure_status, dependency_closure_digest,
    executable_mode, source_digest, artifact_digest,
    executable_material_json, capability_contract_json, rights_scope_json,
    visibility, allowed_organization_ids, validated_at, created_by_user_id
  )
  values (
    v_comp_id, v_org_a, 'org-a-pub', 'Tool', 'zoon.tools.r2rev_comp', '1.0.0',
    'PUBLISHED', '{"payloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2"}', null, repeat('4', 64),
    'EMPTY', null, 'NOT_APPLICABLE', null, null,
    '{"mode":"NOT_APPLICABLE"}'::jsonb, '{"declaredCapabilities":["tool.read"]}'::jsonb,
    '{"visibility":"PRIVATE_ORG"}'::jsonb,
    'PRIVATE_ORG', '{}'::uuid[], now(), v_dev_a_user
  )
  returning id into v_rel_id;

  insert into platform.signing_trust_anchors(
    issuer, key_ref_id, key_version, algorithm, purpose,
    environment, allowed_provider_id, public_key_pem, public_key_fingerprint,
    status, created_by_user_id
  )
  values (
    'ZOON_CERTIFICATION_AUTHORITY', 'zoon-test-anchor-r2rev-c', 1, 'ED25519_BASE64', 'artifact-signing',
    'test', 'local-development',
    '-----BEGIN PUBLIC KEY-----' || E'\n' || 'MCowBQYDK2VwAyEA2222222222222222222222222222222222222222222=' || E'\n' || '-----END PUBLIC KEY-----',
    repeat('4', 64), 'ACTIVE', v_dev_a_user
  )
  returning id into v_anc_id;

  insert into platform.component_release_signatures(
    release_id, organization_id, certification_id, publisher_organization_id, publisher_key,
    digest_algorithm, signed_legal_payload_digest, signature_algorithm, trust_anchor_id,
    key_ref_id, key_version, provider_id, provider_environment, trust_level,
    certification_envelope_text, signed_by_user_id, signed_at
  )
  values (
    v_rel_id, v_org_a, '96000000-0000-4000-8000-000000000001', v_org_a, 'org-a-pub',
    'SHA-256', repeat('4', 64), 'ED25519_BASE64', v_anc_id,
    'zoon-test-anchor-r2rev-c', 1, 'local-development', 'test', 'NON_PRODUCTION_LOCAL',
    '{"format":"ZOON_ARTIFACT_CERTIFICATION_V1"}', v_dev_a_user, now()
  );
end
$$;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select (internal.create_employee_release_draft(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.r2.rev.comp', '1.0.0', null, null,
  'org-a-pub', 'Org A Publisher', 'R2 Issue First Comp', 'Tester',
  'Validates issue acquires FOR SHARE first and completes before component revoke.',
  'R2 reverse race scope',
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.r2rev_comp","version":"1.0.0","digest":"4444444444444444444444444444444444444444444444444444444444444444"}}]'::jsonb,
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
  '96000000-0000-4000-8000-000000000011', '2027-01-02T04:00:00Z',
  'emp-r2-rev-c-d', repeat('1', 64), 'corr-r2-rev-c-d'
))->>'packageId' as pid \gset
select internal.verify_employee_release_package(
  :'pid'::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64), repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","isTransitive":false,"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.r2rev_comp","version":"1.0.0","digest":"4444444444444444444444444444444444444444444444444444444444444444"}]'::jsonb,
  '96000000-0000-4000-8000-000000000012', '2027-01-02T04:01:00Z',
  'emp-r2-rev-c-v', repeat('2', 64), 'corr-r2-rev-c-v'
);
select :'pid';
commit;
SQL
)"

if [[ -z "$r2_rev_comp_pkg_id" ]]; then
  echo "R2 reverse component race test failed to create verified package"
  exit 1
fi

# Session A: executes issue (acquires FOR SHARE), holds transaction open, commits
psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  set local role zoon_employee_writer;
  select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select internal.issue_employee_release_package(
    '${r2_rev_comp_pkg_id}'::uuid,
    repeat('c', 64),
    '96000000-0000-4000-8000-000000000013', '2027-01-02T04:02:00Z',
    'Issue holds FOR SHARE before revoke', 'emp-r2-rev-c-i', repeat('3', 64), 'corr-r2-rev-c-i'
  );
  select pg_sleep(1.5);
  commit;
" > "$tmpdir/r2_rev_comp_a.out" 2>&1 &
r2_rev_comp_pid_a=$!

sleep 0.4

# Session B: attempts component revoke while issue holds FOR SHARE; MUST wait until commit
r2_rev_comp_start_ms="$(date +%s%3N)"
psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  update developer.component_releases
  set lifecycle_state = 'REVOKED'
  where organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    and component_key = 'zoon.tools.r2rev_comp'
    and version = '1.0.0';
  commit;
" > "$tmpdir/r2_rev_comp_b.out" 2>&1
r2_rev_comp_end_ms="$(date +%s%3N)"
r2_rev_comp_wait_ms=$(( r2_rev_comp_end_ms - r2_rev_comp_start_ms ))

wait "$r2_rev_comp_pid_a"

if (( r2_rev_comp_wait_ms < 700 )); then
  echo "R2 reverse component race test FAILED: revoke did not wait for FOR SHARE (elapsed=${r2_rev_comp_wait_ms}ms)"
  exit 1
fi

r2_rev_comp_result="$("${psql_cmd[@]}" --quiet --tuples-only --no-align --command "
  select (select lifecycle_state from developer.employee_release_packages where id = '${r2_rev_comp_pkg_id}'::uuid)
         || '|' ||
         (select lifecycle_state from developer.component_releases where organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and component_key = 'zoon.tools.r2rev_comp' and version = '1.0.0');
" | tail -n 1 | tr -d '[:space:]')"

if [[ "$r2_rev_comp_result" != "ISSUED|REVOKED" ]]; then
  echo "R2 reverse component race test FAILED: unexpected state '$r2_rev_comp_result' (expected ISSUED|REVOKED)"
  exit 1
fi

# R2 Reverse Concurrent Race Test 2B: issue acquires FOR SHARE first & commits ISSUED;
# concurrent trust anchor REVOKED MUST wait until issue commits, then commit cleanly.
r2_rev_anc_pkg_id="$("${psql_cmd[@]}" --quiet --tuples-only --no-align <<'SQL' | tail -n 1 | tr -d '[:space:]'
begin;
do $$
declare
  v_org_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_dev_a_user uuid := '11111111-1111-4111-8111-111111111112';
  v_comp_id uuid;
  v_rel_id uuid;
  v_anc_id uuid;
begin
  insert into developer.components(
    organization_id, publisher_key, component_type, component_key,
    display_name, description, created_by_user_id
  )
  values (
    v_org_a, 'org-a-pub', 'Tool', 'zoon.tools.r2rev_anc',
    'R2 Reverse Anchor Tool', 'Isolated tool for issue-first vs anchor-revoke test', v_dev_a_user
  )
  returning id into v_comp_id;

  insert into developer.component_releases(
    component_id, organization_id, publisher_key, component_type, component_key, version,
    lifecycle_state, canonical_payload_text, content_storage_ref, legal_payload_digest,
    dependency_closure_status, dependency_closure_digest,
    executable_mode, source_digest, artifact_digest,
    executable_material_json, capability_contract_json, rights_scope_json,
    visibility, allowed_organization_ids, validated_at, created_by_user_id
  )
  values (
    v_comp_id, v_org_a, 'org-a-pub', 'Tool', 'zoon.tools.r2rev_anc', '1.0.0',
    'PUBLISHED', '{"payloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2"}', null, repeat('5', 64),
    'EMPTY', null, 'NOT_APPLICABLE', null, null,
    '{"mode":"NOT_APPLICABLE"}'::jsonb, '{"declaredCapabilities":["tool.read"]}'::jsonb,
    '{"visibility":"PRIVATE_ORG"}'::jsonb,
    'PRIVATE_ORG', '{}'::uuid[], now(), v_dev_a_user
  )
  returning id into v_rel_id;

  insert into platform.signing_trust_anchors(
    issuer, key_ref_id, key_version, algorithm, purpose,
    environment, allowed_provider_id, public_key_pem, public_key_fingerprint,
    status, created_by_user_id
  )
  values (
    'ZOON_CERTIFICATION_AUTHORITY', 'zoon-test-anchor-r2rev-a', 1, 'ED25519_BASE64', 'artifact-signing',
    'test', 'local-development',
    '-----BEGIN PUBLIC KEY-----' || E'\n' || 'MCowBQYDK2VwAyEA3333333333333333333333333333333333333333333=' || E'\n' || '-----END PUBLIC KEY-----',
    repeat('5', 64), 'ACTIVE', v_dev_a_user
  )
  returning id into v_anc_id;

  insert into platform.component_release_signatures(
    release_id, organization_id, certification_id, publisher_organization_id, publisher_key,
    digest_algorithm, signed_legal_payload_digest, signature_algorithm, trust_anchor_id,
    key_ref_id, key_version, provider_id, provider_environment, trust_level,
    certification_envelope_text, signed_by_user_id, signed_at
  )
  values (
    v_rel_id, v_org_a, '97000000-0000-4000-8000-000000000001', v_org_a, 'org-a-pub',
    'SHA-256', repeat('5', 64), 'ED25519_BASE64', v_anc_id,
    'zoon-test-anchor-r2rev-a', 1, 'local-development', 'test', 'NON_PRODUCTION_LOCAL',
    '{"format":"ZOON_ARTIFACT_CERTIFICATION_V1"}', v_dev_a_user, now()
  );
end
$$;
set local role zoon_employee_writer;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select (internal.create_employee_release_draft(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'zoon.employees.r2.rev.anc', '1.0.0', null, null,
  'org-a-pub', 'Org A Publisher', 'R2 Issue First Anchor', 'Tester',
  'Validates issue acquires FOR SHARE first and completes before trust anchor revoke.',
  'R2 reverse race scope',
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","componentRef":{"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.r2rev_anc","version":"1.0.0","digest":"5555555555555555555555555555555555555555555555555555555555555555"}}]'::jsonb,
  '{"minRegistryPayloadFormat":"ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2","requiredExecutionModes":["SANDBOX"],"requiredCapabilities":["tool.read"]}'::jsonb,
  '97000000-0000-4000-8000-000000000011', '2027-01-02T04:10:00Z',
  'emp-r2-rev-a-d', repeat('1', 64), 'corr-r2-rev-a-d'
))->>'packageId' as pid \gset
select internal.verify_employee_release_package(
  :'pid'::uuid, 1, '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
  repeat('c', 64), repeat('d', 64),
  '{"format":"ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1","overallStatus":"VERIFIED","bindingResults":[]}'::jsonb,
  '[{"slotKey":"primary-tool","roleInEmployee":"Lookup","isTransitive":false,"organizationId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","componentType":"Tool","componentKey":"zoon.tools.r2rev_anc","version":"1.0.0","digest":"5555555555555555555555555555555555555555555555555555555555555555"}]'::jsonb,
  '97000000-0000-4000-8000-000000000012', '2027-01-02T04:11:00Z',
  'emp-r2-rev-a-v', repeat('2', 64), 'corr-r2-rev-a-v'
);
select :'pid';
commit;
SQL
)"

if [[ -z "$r2_rev_anc_pkg_id" ]]; then
  echo "R2 reverse anchor race test failed to create verified package"
  exit 1
fi

psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  set local role zoon_employee_writer;
  select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select internal.issue_employee_release_package(
    '${r2_rev_anc_pkg_id}'::uuid,
    repeat('c', 64),
    '97000000-0000-4000-8000-000000000013', '2027-01-02T04:12:00Z',
    'Issue holds FOR SHARE before anchor revoke', 'emp-r2-rev-a-i', repeat('3', 64), 'corr-r2-rev-a-i'
  );
  select pg_sleep(1.5);
  commit;
" > "$tmpdir/r2_rev_anc_a.out" 2>&1 &
r2_rev_anc_pid_a=$!

sleep 0.4

r2_rev_anc_start_ms="$(date +%s%3N)"
psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --set ON_ERROR_STOP=1 --command "
  begin;
  update platform.signing_trust_anchors
  set status = 'REVOKED', revoked_at = now()
  where key_ref_id = 'zoon-test-anchor-r2rev-a' and key_version = 1;
  commit;
" > "$tmpdir/r2_rev_anc_b.out" 2>&1
r2_rev_anc_end_ms="$(date +%s%3N)"
r2_rev_anc_wait_ms=$(( r2_rev_anc_end_ms - r2_rev_anc_start_ms ))

wait "$r2_rev_anc_pid_a"

if (( r2_rev_anc_wait_ms < 700 )); then
  echo "R2 reverse anchor race test FAILED: anchor revoke did not wait for FOR SHARE (elapsed=${r2_rev_anc_wait_ms}ms)"
  exit 1
fi

r2_rev_anc_result="$("${psql_cmd[@]}" --quiet --tuples-only --no-align --command "
  select (select lifecycle_state from developer.employee_release_packages where id = '${r2_rev_anc_pkg_id}'::uuid)
         || '|' ||
         (select status from platform.signing_trust_anchors where key_ref_id = 'zoon-test-anchor-r2rev-a' and key_version = 1);
" | tail -n 1 | tr -d '[:space:]')"

if [[ "$r2_rev_anc_result" != "ISSUED|REVOKED" ]]; then
  echo "R2 reverse anchor race test FAILED: unexpected state '$r2_rev_anc_result' (expected ISSUED|REVOKED)"
  exit 1
fi

echo "P5 Employee Release Package PostgreSQL 17 R1 + bidirectional R2 race tests: PASS"

# P5-R3-A (F1): Apply permissions backfill & new-org seeding draft TWICE to prove idempotency,
# then execute the full permission matrix verification suite.
"${psql_cmd[@]}" --file "$repo_root/docs/sql-drafts/p5_r3_a_developer_permissions_and_backfill.draft.sql"
"${psql_cmd[@]}" --file "$repo_root/docs/sql-drafts/p5_r3_a_developer_permissions_and_backfill.draft.sql"
"${psql_cmd[@]}" --file "$repo_root/tests/database/p5-r3-a-permissions.postgres17.sql"

echo "P5 Employee Release Package PostgreSQL 17 R1 + R2 + R3-A (F1): PASS"
