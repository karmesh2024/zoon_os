-- ZOON 002: Default privileges for internal domain schemas.
-- These schemas remain non-exposed. Only the trusted server service_role receives
-- object privileges by default; every new table must still explicitly enable RLS.
alter default privileges for role postgres in schema platform
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema platform
  grant all on tables to service_role;
alter default privileges for role postgres in schema platform
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema platform
  grant all on sequences to service_role;

alter default privileges for role postgres in schema developer
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema developer
  grant all on tables to service_role;
alter default privileges for role postgres in schema developer
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema developer
  grant all on sequences to service_role;

alter default privileges for role postgres in schema connect
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema connect
  grant all on tables to service_role;
alter default privileges for role postgres in schema connect
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema connect
  grant all on sequences to service_role;

alter default privileges for role postgres in schema customer
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema customer
  grant all on tables to service_role;
alter default privileges for role postgres in schema customer
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema customer
  grant all on sequences to service_role;

alter default privileges for role postgres in schema chat
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema chat
  grant all on tables to service_role;
alter default privileges for role postgres in schema chat
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema chat
  grant all on sequences to service_role;

alter default privileges for role postgres in schema execution
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema execution
  grant all on tables to service_role;
alter default privileges for role postgres in schema execution
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema execution
  grant all on sequences to service_role;

alter default privileges for role postgres in schema memory
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema memory
  grant all on tables to service_role;
alter default privileges for role postgres in schema memory
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema memory
  grant all on sequences to service_role;

alter default privileges for role postgres in schema governance
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema governance
  grant all on tables to service_role;
alter default privileges for role postgres in schema governance
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema governance
  grant all on sequences to service_role;

alter default privileges for role postgres in schema billing
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema billing
  grant all on tables to service_role;
alter default privileges for role postgres in schema billing
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema billing
  grant all on sequences to service_role;

alter default privileges for role postgres in schema internal
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema internal
  grant all on tables to service_role;
alter default privileges for role postgres in schema internal
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema internal
  grant all on sequences to service_role;
