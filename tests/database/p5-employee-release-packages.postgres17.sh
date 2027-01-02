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
