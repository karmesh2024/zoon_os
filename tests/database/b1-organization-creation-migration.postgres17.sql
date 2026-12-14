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


-- The application writer role can execute only the hardened 8-argument function, not write tables directly.
do $b1$
declare v_signature text := 'internal.create_developer_organization(text,text,uuid,text,text,text,text,text)';
begin
 if to_regprocedure('internal.create_developer_organization(text,text,uuid,text,text,text,text)') is not null then
  raise exception 'LEGACY_7_ARG_SIGNATURE_STILL_PRESENT';
 end if;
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

-- Additional owner-eligibility fixtures (inserted after directory-reader count checks).
insert into auth.users(id, email, email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000006','unverified-owner@zoon.test',null),
 ('10000000-0000-4000-8000-000000000007','suspended-owner@zoon.test',now());

insert into identity.users(id,status) values
 ('00000000-0000-4000-8000-000000000004','ACTIVE'),
 ('00000000-0000-4000-8000-000000000005','ACTIVE'),
 ('00000000-0000-4000-8000-000000000006','ACTIVE'),
 ('00000000-0000-4000-8000-000000000007','SUSPENDED');

insert into identity.auth_identities(
 user_id,provider,issuer,provider_subject,auth_user_id,provider_email,email_verified
) values
 ('00000000-0000-4000-8000-000000000005','supabase','https://zoon.test/auth/v1',
  'null-auth-link',null,'null-link@zoon.test',true),
 ('00000000-0000-4000-8000-000000000006','supabase','https://zoon.test/auth/v1',
  '10000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000006','unverified-owner@zoon.test',false),
 ('00000000-0000-4000-8000-000000000007','supabase','https://zoon.test/auth/v1',
  '10000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000007','suspended-owner@zoon.test',true);

-- Negative caller-authority enforcement under the actual zoon_org_writer role.
begin;
set local role zoon_org_writer;
do $$
begin
 begin
  perform set_config('request.jwt.claim.sub','',true);
  perform internal.create_developer_organization(
   'No Subject Test','FREELANCER','00000000-0000-4000-8000-000000000002',
   'no-subject','migration-neg-key-000001',repeat('a',64),'neg-no-subject','AUTO'
  );
  raise exception 'NULL_AUTH_UID_WAS_ACCEPTED';
 exception when others then
  if sqlerrm <> 'VERIFIED_AUTH_SUBJECT_REQUIRED' then raise; end if;
 end;

 begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
  perform internal.create_developer_organization(
   'Auditor Denied Test','FREELANCER','00000000-0000-4000-8000-000000000002',
   'auditor-denied','migration-neg-key-000002',repeat('a',64),'neg-auditor','AUTO'
  );
  raise exception 'PLATFORM_AUDITOR_WAS_ACCEPTED';
 exception when others then
  if sqlerrm <> 'PLATFORM_ORGANIZATION_MANAGEMENT_REQUIRED' then raise; end if;
 end;

 begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
  perform internal.create_developer_organization(
   'Regular User Denied Test','FREELANCER','00000000-0000-4000-8000-000000000002',
   'regular-denied','migration-neg-key-000003',repeat('a',64),'neg-regular','AUTO'
  );
  raise exception 'REGULAR_USER_WAS_ACCEPTED';
 exception when others then
  if sqlerrm <> 'PLATFORM_ORGANIZATION_MANAGEMENT_REQUIRED' then raise; end if;
 end;
end $$;
rollback;

-- Initial-owner eligibility enforcement under zoon_org_writer.
begin;
set local role zoon_org_writer;
do $$
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

 begin
  perform internal.create_developer_organization(
   'No Auth Row Owner','FREELANCER','00000000-0000-4000-8000-000000000004',
   'no-auth-row','migration-owner-key-0001',repeat('a',64),'neg-owner-no-auth','AUTO'
  );
  raise exception 'ACTIVE_OWNER_WITHOUT_AUTH_ROW_ACCEPTED';
 exception when others then
  if sqlerrm <> 'INITIAL_OWNER_AUTH_IDENTITY_REQUIRED' then raise; end if;
 end;

 begin
  perform internal.create_developer_organization(
   'Null Auth Link Owner','FREELANCER','00000000-0000-4000-8000-000000000005',
   'null-auth-link','migration-owner-key-0002',repeat('a',64),'neg-owner-null-auth','AUTO'
  );
  raise exception 'ACTIVE_OWNER_WITH_NULL_AUTH_ID_ACCEPTED';
 exception when others then
  if sqlerrm <> 'INITIAL_OWNER_AUTH_IDENTITY_REQUIRED' then raise; end if;
 end;

 begin
  perform internal.create_developer_organization(
   'Unverified Email Owner','FREELANCER','00000000-0000-4000-8000-000000000006',
   'unverified-owner','migration-owner-key-0003',repeat('a',64),'neg-owner-unverified','AUTO'
  );
  raise exception 'ACTIVE_OWNER_WITH_UNVERIFIED_EMAIL_ACCEPTED';
 exception when others then
  if sqlerrm <> 'INITIAL_OWNER_AUTH_IDENTITY_REQUIRED' then raise; end if;
 end;

 begin
  perform internal.create_developer_organization(
   'Suspended Owner','FREELANCER','00000000-0000-4000-8000-000000000007',
   'suspended-owner','migration-owner-key-0004',repeat('a',64),'neg-owner-suspended','AUTO'
  );
  raise exception 'SUSPENDED_OWNER_ACCEPTED';
 exception when others then
  if sqlerrm <> 'ACTIVE_INITIAL_OWNER_REQUIRED' then raise; end if;
 end;
end $$;
rollback;

-- B1 must not block future CUSTOMER/PLATFORM organization lifecycles.
do $b1$
begin
 insert into identity.organizations(slug,name,organization_type,status)
 values('future-customer-test','Future Customer Test','CUSTOMER','ACTIVE');
end $b1$;

-- Real freelancer organization creation through the migration's SECURITY DEFINER function as zoon_org_writer.
begin;
set local role zoon_org_writer;
do $$
declare v_result jsonb;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 v_result := internal.create_developer_organization(
  'Freelancer Test','FREELANCER','00000000-0000-4000-8000-000000000002',
  'freelancer-test','migration-test-key-000001',
  repeat('a',64),'migration-test-freelancer','EXPLICIT'
 );
 if v_result->>'organizationType' <> 'FREELANCER'
    or v_result->>'slug' <> 'freelancer-test' then
  raise exception 'FREELANCER_RESULT_MISMATCH';
 end if;
end $$;
commit;

-- Real developer company creation and exact role/permission matrix as zoon_org_writer.
begin;
set local role zoon_org_writer;
do $$
declare v_result jsonb; v_org uuid;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 v_result := internal.create_developer_organization(
  'Developer Company Test','DEVELOPER_COMPANY','00000000-0000-4000-8000-000000000002',
  'developer-company-test','migration-test-key-000002',
  repeat('b',64),'migration-test-company','AUTO'
 );
 v_org := (v_result->>'organizationId')::uuid;
 perform set_config('zoon.test_dev_org_id', v_org::text, true);
end $$;
reset role;
do $$
declare v_org uuid := current_setting('zoon.test_dev_org_id')::uuid;
begin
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
commit;

-- Explicit slug collision must fail with ORGANIZATION_SLUG_CONFLICT and never mutate the explicit slug.
begin;
set local role zoon_org_writer;
do $$
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 begin
  perform internal.create_developer_organization(
   'Freelancer Duplicate Slug','FREELANCER','00000000-0000-4000-8000-000000000002',
   'freelancer-test','migration-test-explicit-collision',
   repeat('d',64),'migration-test-explicit-collision','EXPLICIT'
  );
  raise exception 'EXPLICIT_SLUG_COLLISION_WAS_ACCEPTED';
 exception when others then
  if sqlerrm <> 'ORGANIZATION_SLUG_CONFLICT' then raise; end if;
 end;
end $$;
reset role;
do $$
begin
 if (select count(*) from identity.organizations where slug = 'freelancer-test') <> 1 then
  raise exception 'EXPLICIT_SLUG_COUNT_CHANGED';
 end if;
 if exists (select 1 from identity.organizations where slug like 'freelancer-test-%') then
  raise exception 'EXPLICIT_SLUG_WAS_MUTATED';
 end if;
end $$;
rollback;

-- Pure Arabic AUTO organization name generates org-<hex>, never 'organization', and replays identically.
begin;
set local role zoon_org_writer;
do $$
declare v_first jsonb; v_replay jsonb; v_slug text;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 v_first := internal.create_developer_organization(
  'مؤسسة النور للتقنية','DEVELOPER_COMPANY','00000000-0000-4000-8000-000000000002',
  null,'migration-arabic-key-0001',
  repeat('e',64),'migration-arabic-create','AUTO'
 );
 v_slug := v_first->>'slug';
 if v_slug is null or v_slug = 'organization' or v_slug !~ '^org-[a-f0-9]{10}$' then
  raise exception 'ARABIC_AUTO_SLUG_FORMAT_INVALID: %', coalesce(v_slug, '<null>');
 end if;

 v_replay := internal.create_developer_organization(
  'مؤسسة النور للتقنية','DEVELOPER_COMPANY','00000000-0000-4000-8000-000000000002',
  null,'migration-arabic-key-0001',
  repeat('e',64),'migration-arabic-replay','AUTO'
 );
 if v_replay <> v_first then
  raise exception 'ARABIC_AUTO_IDEMPOTENCY_REPLAY_MISMATCH';
 end if;
 perform set_config('zoon.test_arabic_org_id', (v_first->>'organizationId'), true);
end $$;
reset role;
do $$
declare v_org uuid := current_setting('zoon.test_arabic_org_id')::uuid;
begin
 if (select count(*) from identity.organizations where id = v_org) <> 1 then
  raise exception 'ARABIC_AUTO_DUPLICATE_CREATED';
 end if;
end $$;
commit;

-- Same actor/key/hash returns the exact original result, without creating another organization.
begin;
set local role zoon_org_writer;
do $$
declare v_first jsonb; v_replay jsonb;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 v_first := internal.create_developer_organization(
  'Freelancer Test','FREELANCER','00000000-0000-4000-8000-000000000002',
  'freelancer-test','migration-test-key-000001',
  repeat('a',64),'migration-test-replay','EXPLICIT'
 );
 v_replay := internal.create_developer_organization(
  'Freelancer Test','FREELANCER','00000000-0000-4000-8000-000000000002',
  'freelancer-test','migration-test-key-000001',
  repeat('a',64),'migration-test-replay','EXPLICIT'
 );
 if v_first <> v_replay then raise exception 'IDEMPOTENCY_REPLAY_MISMATCH'; end if;
 begin
  perform internal.create_developer_organization(
   'Different Name','FREELANCER','00000000-0000-4000-8000-000000000002',
   'different-name','migration-test-key-000001',
   repeat('c',64),'migration-test-conflict','AUTO'
  );
  raise exception 'IDEMPOTENCY_CONFLICT_WAS_ACCEPTED';
 exception when others then
  if sqlerrm <> 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST' then raise; end if;
 end;
end $$;
commit;

-- Idempotency replay must return the original committed result even if the initial
-- owner later loses Auth eligibility or becomes SUSPENDED, while a new key fails.
begin;
insert into auth.users(id, email, email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000008','idemp-owner-change@zoon.test',now());

insert into identity.users(id,status) values
 ('00000000-0000-4000-8000-000000000008','ACTIVE');

insert into identity.auth_identities(
 user_id,provider,issuer,provider_subject,auth_user_id,provider_email,email_verified
) values
 ('00000000-0000-4000-8000-000000000008','supabase','https://zoon.test/auth/v1',
  '10000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000008',
  'idemp-owner-change@zoon.test',true);

set local role zoon_org_writer;
do $$
declare v_first jsonb;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 v_first := internal.create_developer_organization(
  'Owner Change Replay Org','DEVELOPER_COMPANY','00000000-0000-4000-8000-000000000008',
  'owner-change-replay','migration-owner-change-key-01',
  repeat('a',64),'migration-owner-change-create','EXPLICIT'
 );
 perform set_config('zoon.test_owner_change_first', v_first::text, true);
end $$;

reset role;
update identity.auth_identities
   set auth_user_id = null,
       email_verified = false
 where user_id = '00000000-0000-4000-8000-000000000008';

set local role zoon_org_writer;
do $$
declare
 v_first jsonb := current_setting('zoon.test_owner_change_first')::jsonb;
 v_replay jsonb;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

 v_replay := internal.create_developer_organization(
  'Owner Change Replay Org','DEVELOPER_COMPANY','00000000-0000-4000-8000-000000000008',
  'owner-change-replay','migration-owner-change-key-01',
  repeat('a',64),'migration-owner-change-replay','EXPLICIT'
 );
 if v_replay <> v_first
    or v_replay->>'organizationId' <> v_first->>'organizationId'
    or v_replay->>'slug' <> 'owner-change-replay' then
  raise exception 'IDEMPOTENCY_REPLAY_AFTER_OWNER_CHANGE_MISMATCH';
 end if;

 begin
  perform internal.create_developer_organization(
   'Owner Change New Key Org','DEVELOPER_COMPANY','00000000-0000-4000-8000-000000000008',
   'owner-change-new-key','migration-owner-change-key-02',
   repeat('b',64),'migration-owner-change-new-key','EXPLICIT'
  );
  raise exception 'NEW_REQUEST_WITH_INELIGIBLE_OWNER_WAS_ACCEPTED';
 exception when others then
  if sqlerrm <> 'INITIAL_OWNER_AUTH_IDENTITY_REQUIRED' then raise; end if;
 end;
end $$;

reset role;
update identity.users
   set status = 'SUSPENDED'
 where id = '00000000-0000-4000-8000-000000000008';

set local role zoon_org_writer;
do $$
declare
 v_first jsonb := current_setting('zoon.test_owner_change_first')::jsonb;
 v_replay jsonb;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);

 v_replay := internal.create_developer_organization(
  'Owner Change Replay Org','DEVELOPER_COMPANY','00000000-0000-4000-8000-000000000008',
  'owner-change-replay','migration-owner-change-key-01',
  repeat('a',64),'migration-owner-change-replay-suspended','EXPLICIT'
 );
 if v_replay <> v_first then
  raise exception 'IDEMPOTENCY_REPLAY_AFTER_OWNER_SUSPENSION_MISMATCH';
 end if;

 begin
  perform internal.create_developer_organization(
   'Owner Suspended New Key Org','DEVELOPER_COMPANY','00000000-0000-4000-8000-000000000008',
   'owner-suspended-new-key','migration-owner-change-key-03',
   repeat('c',64),'migration-owner-suspended-new-key','EXPLICIT'
  );
  raise exception 'NEW_REQUEST_WITH_SUSPENDED_OWNER_WAS_ACCEPTED';
 exception when others then
  if sqlerrm <> 'ACTIVE_INITIAL_OWNER_REQUIRED' then raise; end if;
 end;
end $$;

reset role;
do $$
declare v_org uuid := (current_setting('zoon.test_owner_change_first')::jsonb->>'organizationId')::uuid;
begin
 if (select count(*) from identity.organizations where slug = 'owner-change-replay') <> 1 then
  raise exception 'IDEMPOTENCY_REPLAY_CREATED_DUPLICATE_ORG';
 end if;
 if (select count(*) from governance.audit_events where organization_id = v_org) <> 1 then
  raise exception 'IDEMPOTENCY_REPLAY_CREATED_DUPLICATE_AUDIT_EVENT';
 end if;
 if (
  select count(*)
  from internal.idempotency_receipts
  where actor_user_id = '00000000-0000-4000-8000-000000000001'::uuid
    and operation_key = 'organization.create'
    and idempotency_key = 'migration-owner-change-key-01'
    and organization_id = v_org
 ) <> 1 then
  raise exception 'IDEMPOTENCY_REPLAY_RECEIPT_COUNT_MISMATCH';
 end if;
end $$;
rollback;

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

begin;
set local role zoon_org_writer;
do $$
begin
 begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
  perform internal.create_developer_organization(
   'Audit Rollback Test','FREELANCER','00000000-0000-4000-8000-000000000002',
   'audit-rollback-test','migration-test-key-audit01',
   repeat('d',64),'migration-test-audit-failure','AUTO'
  );
  raise exception 'AUDIT_FAILURE_DID_NOT_ABORT_CREATION';
 exception when others then
  if sqlerrm <> 'INJECTED_AUDIT_FAILURE' then raise; end if;
 end;
end $$;
rollback;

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

-- Migration 010 contract: the deferred trigger runs with the trusted owner context,
-- while zoon_org_writer retains no direct identity-schema or trigger-function access.
do $b1$
declare
  v_function oid := to_regprocedure('identity.assert_organization_owner_graph()');
  v_is_definer boolean;
  v_owner name;
  v_config text[];
begin
  if v_function is null then
    raise exception 'B1_OWNER_GRAPH_TRIGGER_FUNCTION_MISSING';
  end if;

  select p.prosecdef, pg_get_userbyid(p.proowner), p.proconfig
    into v_is_definer, v_owner, v_config
  from pg_proc p
  where p.oid = v_function;

  if not v_is_definer or v_owner <> 'postgres'
     or not ('search_path=pg_catalog, identity' = any(coalesce(v_config, array[]::text[]))) then
    raise exception 'B1_OWNER_GRAPH_TRIGGER_SECURITY_CONTEXT_INVALID';
  end if;

  if exists (
    select 1
    from aclexplode(coalesce(
      (select p.proacl from pg_proc p where p.oid = v_function),
      acldefault('f', (select p.proowner from pg_proc p where p.oid = v_function))
    )) a
    where a.grantee = 0 and a.privilege_type = 'EXECUTE'
  ) then
    raise exception 'B1_OWNER_GRAPH_TRIGGER_PUBLIC_EXECUTE_GRANTED';
  end if;

  if has_function_privilege('anon', v_function, 'EXECUTE')
     or has_function_privilege('authenticated', v_function, 'EXECUTE')
     or has_function_privilege('service_role', v_function, 'EXECUTE')
     or has_function_privilege('zoon_org_writer', v_function, 'EXECUTE') then
    raise exception 'B1_OWNER_GRAPH_TRIGGER_EXECUTE_LEAK';
  end if;

  if not has_function_privilege('postgres', v_function, 'EXECUTE') then
    raise exception 'B1_OWNER_GRAPH_TRIGGER_OWNER_EXECUTE_MISSING';
  end if;

  if has_schema_privilege('zoon_org_writer', 'identity', 'USAGE')
     or has_schema_privilege('zoon_org_writer', 'identity', 'CREATE') then
    raise exception 'B1_WRITER_IDENTITY_SCHEMA_PRIVILEGE_EXPANDED';
  end if;
end
$b1$;

-- Keep a dedicated eligible initial owner for negative deferred-trigger tests.
insert into auth.users(id, email, email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000009','owner-graph-trigger@zoon.test',now());

insert into identity.users(id,status) values
 ('00000000-0000-4000-8000-000000000009','ACTIVE');

insert into identity.auth_identities(
 user_id,provider,issuer,provider_subject,auth_user_id,provider_email,email_verified
) values (
 '00000000-0000-4000-8000-000000000009','supabase','https://zoon.test/auth/v1',
 '10000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000009',
 'owner-graph-trigger@zoon.test',true
);

-- Test-only SECURITY DEFINER suppressors create precisely broken owner graphs.
-- They are scoped to one disposable fixture user and four exact organization names.
create or replace function identity.test_b1_suppress_owner_insert()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, identity
as $$
begin
  if new.user_id = '00000000-0000-4000-8000-000000000009'::uuid
     and exists (
       select 1 from identity.organizations o
       where o.id = new.organization_id
         and o.name in ('Broken Ownership Immediate Test', 'Broken Ownership Commit Test')
     ) then
    return null;
  end if;
  return new;
end;
$$;
alter function identity.test_b1_suppress_owner_insert() owner to postgres;
revoke all on function identity.test_b1_suppress_owner_insert()
  from public, anon, authenticated, service_role, zoon_org_writer;

create or replace function identity.test_b1_suppress_role_assignment_insert()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, identity
as $$
begin
  if exists (
    select 1
    from identity.organization_memberships m
    join identity.organizations o on o.id = m.organization_id
    where m.id = new.membership_id
      and m.user_id = '00000000-0000-4000-8000-000000000009'::uuid
      and o.name in ('Broken Role Assignment Immediate Test', 'Broken Role Assignment Commit Test')
  ) then
    return null;
  end if;
  return new;
end;
$$;
alter function identity.test_b1_suppress_role_assignment_insert() owner to postgres;
revoke all on function identity.test_b1_suppress_role_assignment_insert()
  from public, anon, authenticated, service_role, zoon_org_writer;

create trigger test_b1_suppress_owner_insert
before insert on identity.organization_ownerships
for each row execute function identity.test_b1_suppress_owner_insert();

create trigger test_b1_suppress_role_assignment_insert
before insert on identity.membership_role_assignments
for each row execute function identity.test_b1_suppress_role_assignment_insert();

-- Immediate constraint checks still reject both malformed owner graphs.
begin;
set local role zoon_org_writer;
do $$
begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
  begin
    perform internal.create_developer_organization(
      'Broken Ownership Immediate Test','FREELANCER',
      '00000000-0000-4000-8000-000000000009',
      'broken-owner-immediate','b1-owner-graph-immediate-key-01',
      repeat('a',64),'b1-owner-graph-immediate-owner','EXPLICIT'
    );
    set constraints all immediate;
    raise exception 'BROKEN_OWNER_GRAPH_WAS_ACCEPTED';
  exception when others then
    if sqlerrm <> 'ORGANIZATION_REQUIRES_EXACTLY_ONE_ACTIVE_PRIMARY_OWNER' then
      raise;
    end if;
  end;
end
$$;
rollback;

begin;
set local role zoon_org_writer;
do $$
begin
  perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
  begin
    perform internal.create_developer_organization(
      'Broken Role Assignment Immediate Test','FREELANCER',
      '00000000-0000-4000-8000-000000000009',
      'broken-role-immediate','b1-owner-graph-immediate-key-02',
      repeat('b',64),'b1-owner-graph-immediate-role','EXPLICIT'
    );
    set constraints all immediate;
    raise exception 'BROKEN_ROLE_GRAPH_WAS_ACCEPTED';
  exception when others then
    if sqlerrm <> 'ORGANIZATION_OWNER_MEMBERSHIP_ROLE_GRAPH_INVALID' then
      raise;
    end if;
  end;
end
$$;
rollback;

-- Snapshot all seven tables that must remain unchanged when a real COMMIT fails.
create temporary table b1_owner_graph_counts_before as
select
  (select count(*) from identity.organizations) as organizations,
  (select count(*) from identity.organization_ownerships) as ownerships,
  (select count(*) from identity.organization_memberships) as memberships,
  (select count(*) from identity.organization_roles) as roles,
  (select count(*) from identity.membership_role_assignments) as role_assignments,
  (select count(*) from internal.idempotency_receipts) as receipts,
  (select count(*) from governance.audit_events) as audit_events;

-- A real COMMIT under zoon_org_writer must fail when the primary owner row is absent.
begin;
set local role zoon_org_writer;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select internal.create_developer_organization(
  'Broken Ownership Commit Test','FREELANCER',
  '00000000-0000-4000-8000-000000000009',
  'broken-owner-commit','b1-owner-graph-commit-key-01',
  repeat('c',64),'b1-owner-graph-commit-owner','EXPLICIT'
);
\set ON_ERROR_STOP off
commit;
select
  set_config('zoon.commit_error', :'ERROR', false),
  set_config('zoon.commit_sqlstate', :'LAST_ERROR_SQLSTATE', false),
  set_config('zoon.commit_message', :'LAST_ERROR_MESSAGE', false);
\set ON_ERROR_STOP on

do $$
begin
  if current_setting('zoon.commit_error', true) is distinct from 'true'
     or current_setting('zoon.commit_sqlstate', true) is distinct from 'P0001'
     or current_setting('zoon.commit_message', true)
        is distinct from 'ORGANIZATION_REQUIRES_EXACTLY_ONE_ACTIVE_PRIMARY_OWNER' then
    raise exception 'B1_OWNER_GRAPH_COMMIT_FAILURE_NOT_CAPTURED';
  end if;
end
$$;

-- A real COMMIT under zoon_org_writer must fail when the owner's role assignment is absent.
begin;
set local role zoon_org_writer;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select internal.create_developer_organization(
  'Broken Role Assignment Commit Test','FREELANCER',
  '00000000-0000-4000-8000-000000000009',
  'broken-role-commit','b1-owner-graph-commit-key-02',
  repeat('d',64),'b1-owner-graph-commit-role','EXPLICIT'
);
\set ON_ERROR_STOP off
commit;
select
  set_config('zoon.commit_error', :'ERROR', false),
  set_config('zoon.commit_sqlstate', :'LAST_ERROR_SQLSTATE', false),
  set_config('zoon.commit_message', :'LAST_ERROR_MESSAGE', false);
\set ON_ERROR_STOP on

do $$
begin
  if current_setting('zoon.commit_error', true) is distinct from 'true'
     or current_setting('zoon.commit_sqlstate', true) is distinct from 'P0001'
     or current_setting('zoon.commit_message', true)
        is distinct from 'ORGANIZATION_OWNER_MEMBERSHIP_ROLE_GRAPH_INVALID' then
    raise exception 'B1_ROLE_GRAPH_COMMIT_FAILURE_NOT_CAPTURED';
  end if;
end
$$;

-- No organization, ownership, membership, role, assignment, receipt or audit row survived.
do $$
declare
  v_before record;
begin
  select * into v_before from b1_owner_graph_counts_before;
  if (select count(*) from identity.organizations) <> v_before.organizations
     or (select count(*) from identity.organization_ownerships) <> v_before.ownerships
     or (select count(*) from identity.organization_memberships) <> v_before.memberships
     or (select count(*) from identity.organization_roles) <> v_before.roles
     or (select count(*) from identity.membership_role_assignments) <> v_before.role_assignments
     or (select count(*) from internal.idempotency_receipts) <> v_before.receipts
     or (select count(*) from governance.audit_events) <> v_before.audit_events then
    raise exception 'B1_FAILED_COMMIT_LEFT_PARTIAL_DATABASE_ROWS';
  end if;

  if exists (
    select 1 from identity.organizations
    where name in (
      'Broken Ownership Commit Test',
      'Broken Role Assignment Commit Test'
    )
  ) then
    raise exception 'B1_FAILED_COMMIT_LEFT_TEST_ORGANIZATION';
  end if;
end
$$;

-- Remove all test-only objects and fixture identity. The five production constraints remain.
drop trigger test_b1_suppress_owner_insert on identity.organization_ownerships;
drop trigger test_b1_suppress_role_assignment_insert on identity.membership_role_assignments;
drop function identity.test_b1_suppress_owner_insert();
drop function identity.test_b1_suppress_role_assignment_insert();

delete from identity.users
where id = '00000000-0000-4000-8000-000000000009';
delete from auth.users
where id = '10000000-0000-4000-8000-000000000009';

do $b1$
begin
  if exists (
    select 1
    from pg_trigger t
    where not t.tgisinternal
      and t.tgname in ('test_b1_suppress_owner_insert','test_b1_suppress_role_assignment_insert')
  ) then
    raise exception 'B1_TEST_TRIGGER_CLEANUP_FAILED';
  end if;

  if (
    select count(*)
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_proc p on p.oid = t.tgfoid
    where n.nspname = 'identity'
      and p.proname = 'assert_organization_owner_graph'
      and not t.tgisinternal
      and t.tgenabled = 'O'
      and t.tgdeferrable
      and t.tginitdeferred
  ) <> 5 then
    raise exception 'B1_ORIGINAL_OWNER_GRAPH_TRIGGERS_NOT_INTACT';
  end if;
end
$b1$;

\echo 'B1 migration 010 SECURITY DEFINER owner-graph COMMIT tests: PASS'

\echo 'B1 actual migration PostgreSQL 17 test: PASS'
