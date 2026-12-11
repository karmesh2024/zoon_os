-- Real migration test: the production migration files are applied by the companion shell script.
\set ON_ERROR_STOP on

insert into auth.users(id, email, email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000001','platform-owner@zoon.test',now()),
 ('10000000-0000-4000-8000-000000000002','organization-owner@zoon.test',now()),
 ('10000000-0000-4000-8000-000000000003','platform-auditor@zoon.test',now());

insert into identity.users(id,status) values
 ('00000000-0000-4000-8000-000000000001','ACTIVE'),
 ('00000000-0000-4000-8000-000000000002','ACTIVE'),
 ('00000000-0000-4000-8000-000000000003','ACTIVE');

insert into identity.auth_identities(
 user_id,provider,issuer,provider_subject,auth_user_id,provider_email,email_verified
) values
 ('00000000-0000-4000-8000-000000000001','supabase','https://zoon.test/auth/v1',
  '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','platform-owner@zoon.test',true),
 ('00000000-0000-4000-8000-000000000002','supabase','https://zoon.test/auth/v1',
  '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','organization-owner@zoon.test',true),
 ('00000000-0000-4000-8000-000000000003','supabase','https://zoon.test/auth/v1',
  '10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003','platform-auditor@zoon.test',true);

insert into identity.platform_role_assignments(user_id,role_id,reason)
select '00000000-0000-4000-8000-000000000001', id, 'Disposable PostgreSQL 17 migration test'
from identity.platform_roles where role_key='PLATFORM_OWNER';

insert into identity.platform_role_assignments(user_id,role_id,reason)
select '00000000-0000-4000-8000-000000000003', id, 'Auditor must not read full user directory'
from identity.platform_roles where role_key='PLATFORM_AUDITOR';

insert into identity.user_profiles(user_id,display_name) values
 ('00000000-0000-4000-8000-000000000001','Platform Owner'),
 ('00000000-0000-4000-8000-000000000002','Organization Owner'),
 ('00000000-0000-4000-8000-000000000003','Platform Auditor');

-- The directory principal is a separate read-only capability with two-permission RLS.
do $b1$
begin
 if not has_column_privilege('zoon_org_directory_reader','identity.users','id','SELECT')
    or not has_column_privilege('zoon_org_directory_reader','identity.users','status','SELECT')
    or not has_column_privilege('zoon_org_directory_reader','identity.user_profiles','display_name','SELECT')
    or has_table_privilege('zoon_org_directory_reader','identity.users','INSERT')
    or has_column_privilege('zoon_org_directory_reader','identity.auth_identities','provider_email','SELECT') then
  raise exception 'DIRECTORY_READER_GRANTS_INVALID';
 end if;
end $b1$;

begin;
set local role zoon_org_directory_reader;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $b1$
begin
 if (select count(*) from identity.users) <> 3 then
  raise exception 'AUTHORIZED_DIRECTORY_DID_NOT_READ_ACTIVE_USERS';
 end if;
 if (select count(*) from identity.user_profiles) <> 3 then
  raise exception 'AUTHORIZED_DIRECTORY_DID_NOT_READ_ACTIVE_PROFILES';
 end if;
end $b1$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $b1$
begin
 if (select count(*) from identity.users) <> 0 then
  raise exception 'UNAUTHORIZED_DIRECTORY_READ_USERS';
 end if;
 if (select count(*) from identity.user_profiles) <> 0 then
  raise exception 'UNAUTHORIZED_DIRECTORY_READ_PROFILES';
 end if;
end $b1$;
begin;
set local role zoon_org_directory_reader;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $b1$
begin
 if (select count(*) from identity.users) <> 0 then
  raise exception 'AUDITOR_WITHOUT_ORGANIZATION_MANAGE_READ_DIRECTORY';
 end if;
 if (select count(*) from identity.user_profiles) <> 0 then
  raise exception 'AUDITOR_WITHOUT_ORGANIZATION_MANAGE_READ_PROFILES';
 end if;
end $b1$;
rollback;


-- The application writer role can execute only the narrow function, not write tables directly.
do $b1$
declare v_signature text := 'internal.create_developer_organization(text,text,uuid,text,text,text,text)';
begin
 if not has_function_privilege('zoon_org_writer',v_signature,'EXECUTE') then
  raise exception 'WRITER_FUNCTION_EXECUTE_MISSING';
 end if;
 if has_function_privilege('anon',v_signature,'EXECUTE')
    or has_function_privilege('authenticated',v_signature,'EXECUTE')
    or has_function_privilege('service_role',v_signature,'EXECUTE') then
  raise exception 'UNEXPECTED_FUNCTION_EXECUTE_GRANT';
 end if;
 if has_table_privilege('zoon_org_writer','identity.organizations','INSERT')
    or has_table_privilege('zoon_org_writer','identity.organization_roles','INSERT')
    or has_table_privilege('zoon_org_writer','governance.audit_events','INSERT') then
  raise exception 'WRITER_HAS_DIRECT_TABLE_INSERT';
 end if;
end $b1$;

-- B1 must not block future CUSTOMER/PLATFORM organization lifecycles.
do $b1$
begin
 insert into identity.organizations(slug,name,organization_type,status)
 values('future-customer-test','Future Customer Test','CUSTOMER','ACTIVE');
end $b1$;

-- Real freelancer organization creation through the migration's SECURITY DEFINER function.
do $$
declare v_result jsonb;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 v_result := internal.create_developer_organization(
  'Freelancer Test','FREELANCER','00000000-0000-4000-8000-000000000002',
  'freelancer-test','migration-test-key-000001',
  repeat('a',64),'migration-test-freelancer'
 );
 if v_result->>'organizationType' <> 'FREELANCER' then
  raise exception 'FREELANCER_RESULT_MISMATCH';
 end if;
end $$;

-- Real developer company creation and exact role/permission matrix.
do $$
declare v_result jsonb; v_org uuid;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 v_result := internal.create_developer_organization(
  'Developer Company Test','DEVELOPER_COMPANY','00000000-0000-4000-8000-000000000002',
  'developer-company-test','migration-test-key-000002',
  repeat('b',64),'migration-test-company'
 );
 v_org := (v_result->>'organizationId')::uuid;
 if (select count(*) from identity.organization_roles where organization_id=v_org) <> 5 then
  raise exception 'DEVELOPER_ROLE_TEMPLATE_COUNT_MISMATCH';
 end if;
 if (select count(*) from identity.role_permissions rp join identity.organization_roles r
     on r.id=rp.role_id and r.organization_id=rp.organization_id
     where r.organization_id=v_org and r.role_key in ('DEVELOPER_OWNER','DEVELOPER_ADMIN')) <> 8 then
  raise exception 'DEVELOPER_OWNER_ADMIN_PERMISSION_MATRIX_MISMATCH';
 end if;
 if (select count(*) from identity.role_permissions rp join identity.organization_roles r
     on r.id=rp.role_id and r.organization_id=rp.organization_id
     where r.organization_id=v_org and r.role_key='DEVELOPER_ENGINEER') <> 1 then
  raise exception 'DEVELOPER_ENGINEER_PERMISSION_MATRIX_MISMATCH';
 end if;
 if (select count(*) from identity.role_permissions rp join identity.organization_roles r
     on r.id=rp.role_id and r.organization_id=rp.organization_id
     where r.organization_id=v_org and r.role_key in ('DEVELOPER_PUBLISHER','DEVELOPER_AUDITOR')) <> 4 then
  raise exception 'DEVELOPER_PUBLISHER_AUDITOR_PERMISSION_MATRIX_MISMATCH';
 end if;
 if not exists (
  select 1 from identity.organization_ownerships ow
  join identity.organization_memberships m
    on m.organization_id=ow.organization_id and m.user_id=ow.user_id
  join identity.membership_role_assignments mra
    on mra.organization_id=m.organization_id and mra.membership_id=m.id
  join identity.organization_roles r
    on r.organization_id=mra.organization_id and r.id=mra.role_id
  where ow.organization_id=v_org and ow.is_primary and ow.ended_at is null
    and m.status='ACTIVE' and m.ended_at is null
    and mra.revoked_at is null and r.role_key='DEVELOPER_OWNER'
 ) then raise exception 'DEVELOPER_OWNER_GRAPH_MISMATCH'; end if;
end $$;

-- Same actor/key/hash returns the exact original result, without creating another organization.
do $$
declare v_first jsonb; v_replay jsonb;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 v_first := internal.create_developer_organization(
  'Freelancer Test','FREELANCER','00000000-0000-4000-8000-000000000002',
  'freelancer-test','migration-test-key-000001',
  repeat('a',64),'migration-test-replay'
 );
 v_replay := internal.create_developer_organization(
  'Freelancer Test','FREELANCER','00000000-0000-4000-8000-000000000002',
  'freelancer-test','migration-test-key-000001',
  repeat('a',64),'migration-test-replay'
 );
 if v_first <> v_replay then raise exception 'IDEMPOTENCY_REPLAY_MISMATCH'; end if;
 begin
  perform internal.create_developer_organization(
   'Different Name','FREELANCER','00000000-0000-4000-8000-000000000002',
   'different-name','migration-test-key-000001',
   repeat('c',64),'migration-test-conflict'
  );
  raise exception 'IDEMPOTENCY_CONFLICT_WAS_ACCEPTED';
 exception when others then
  if sqlerrm <> 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' then raise; end if;
 end;
end $$;

-- The deferred owner graph rejects any organization committed without its owner graph.
do $$
begin
 begin
  insert into identity.organizations(slug,name,organization_type,status)
  values('invalid-owner-graph','Invalid','FREELANCER','ACTIVE');
  set constraints all immediate;
  raise exception 'OWNER_GRAPH_INVARIANT_WAS_NOT_ENFORCED';
 exception when others then
  if sqlerrm <> 'ORGANIZATION_REQUIRES_EXACTLY_ONE_ACTIVE_PRIMARY_OWNER' then raise; end if;
 end;
end $$;

-- An audit failure aborts the whole organization transaction, including receipt and owner graph.
create or replace function governance.test_reject_selected_audit_event()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.correlation_id='migration-test-audit-failure' then
  raise exception 'INJECTED_AUDIT_FAILURE';
 end if;
 return new;
end $$;
create trigger test_reject_selected_audit_event
before insert on governance.audit_events
for each row execute function governance.test_reject_selected_audit_event();

do $$
begin
 begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
  perform internal.create_developer_organization(
   'Audit Rollback Test','FREELANCER','00000000-0000-4000-8000-000000000002',
   'audit-rollback-test','migration-test-key-audit01',
   repeat('d',64),'migration-test-audit-failure'
  );
  raise exception 'AUDIT_FAILURE_DID_NOT_ABORT_CREATION';
 exception when others then
  if sqlerrm <> 'INJECTED_AUDIT_FAILURE' then raise; end if;
 end;
end $$;

do $$
begin
 if exists(select 1 from identity.organizations where slug='audit-rollback-test') then
  raise exception 'AUDIT_FAILURE_LEFT_ORGANIZATION';
 end if;
 if exists(select 1 from internal.idempotency_receipts where idempotency_key='migration-test-key-audit01') then
  raise exception 'AUDIT_FAILURE_LEFT_IDEMPOTENCY_RECEIPT';
 end if;
end $$;

-- Audit log cannot be updated or deleted.
do $$
begin
 begin
  update governance.audit_events set event_key='tampered'
   where event_key='platform.organization.created';
  raise exception 'AUDIT_MUTATION_WAS_ACCEPTED';
 exception when others then
  if sqlerrm <> 'AUDIT_EVENTS_ARE_APPEND_ONLY' then raise; end if;
 end;
end $$;

\echo 'B1 actual migration PostgreSQL 17 test: PASS'
