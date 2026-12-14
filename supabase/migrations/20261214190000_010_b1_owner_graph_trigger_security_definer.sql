-- ZOON B1: execute the deferred owner-graph invariant with the trusted owner context.
-- The writer capability remains unable to read identity tables directly.
-- Source migration only; applying it to remote Supabase requires separate approval.

begin;

alter function identity.assert_organization_owner_graph()
  owner to postgres;

alter function identity.assert_organization_owner_graph()
  security definer
  set search_path = pg_catalog, identity;

revoke all on function identity.assert_organization_owner_graph()
  from public, anon, authenticated, service_role, zoon_org_writer;

comment on function identity.assert_organization_owner_graph() is
  'Deferred owner-graph invariant trigger function. Runs SECURITY DEFINER as postgres with pinned search_path so zoon_org_writer commits without schema identity privileges.';

commit;
