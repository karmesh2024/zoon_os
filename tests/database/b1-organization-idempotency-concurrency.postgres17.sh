#!/usr/bin/env bash
set -euo pipefail

: "\${ZOON_TEST_DATABASE_URL:?ZOON_TEST_DATABASE_URL is required}"

auth_subject="10000000-0000-4000-8000-000000000001"
owner_auth="10000000-0000-4000-8000-000000000002"
key="key-concurrent-same-0000001"
hash="eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"

run_create() {
  psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --quiet --tuples-only --no-align \
    --set ON_ERROR_STOP=1 \
    --command "begin;
      select set_config('request.jwt.claim.sub','\${auth_subject}',true);
      select identity.test_create_organization(
        '\${owner_auth}','FREELANCER','Concurrent Organization','concurrent',
        '\${key}','\${hash}'
      );
      commit;"
}

tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

run_create > "$tmpdir/first.out" &
first_pid=$!
run_create > "$tmpdir/second.out" &
second_pid=$!

wait "$first_pid"
wait "$second_pid"

first_id="$(tail -n 1 "$tmpdir/first.out" | tr -d '[:space:]')"
second_id="$(tail -n 1 "$tmpdir/second.out" | tr -d '[:space:]')"

if [[ -z "$first_id" || "$first_id" != "$second_id" ]]; then
  echo "Concurrent idempotent requests did not return the same organization ID."
  cat "$tmpdir/first.out" "$tmpdir/second.out"
  exit 1
fi

count="$(psql "$ZOON_TEST_DATABASE_URL" --no-psqlrc --quiet --tuples-only --no-align \
  --set ON_ERROR_STOP=1 \
  --command "select count(*) from identity.organizations where slug='concurrent-'||left(md5('\${key}'),8);")"
if [[ "$count" != "1" ]]; then
  echo "Expected exactly one organization for the concurrent idempotency key; got $count."
  exit 1
fi

echo "B1 concurrent idempotency test: PASS ($first_id)"
