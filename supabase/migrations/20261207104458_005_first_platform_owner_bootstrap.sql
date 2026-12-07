-- ZOON 005: one-time, out-of-band first platform owner bootstrap.
-- This function is intentionally unavailable to application roles. Run it once
-- from the trusted Supabase SQL Editor after the owner's Auth account is verified.

create table internal.platform_owner_bootstrap_events (
  singleton boolean primary key default true check (singleton = true),
  user_id uuid not null unique references identity.users(id) on delete restrict,
  auth_user_id uuid not null unique references auth.users(id) on delete restrict,
  bootstrapped_at timestamptz not null default now(),
  method text not null default 'SUPABASE_SQL_EDITOR'
    check (method = 'SUPABASE_SQL_EDITOR')
);

alter table internal.platform_owner_bootstrap_events enable row level security;
revoke all on internal.platform_owner_bootstrap_events
  from public, anon, authenticated, service_role;

comment on table internal.platform_owner_bootstrap_events is
  'One-time record preventing repeat first-owner bootstrap. Not readable or writable by application roles.';

create or replace function internal.bootstrap_first_platform_owner(
  p_auth_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, identity, internal, auth
as $$
declare
  v_email text;
  v_email_confirmed_at timestamptz;
  v_user_id uuid;
  v_role_id uuid;
begin
  if p_auth_user_id is null then
    raise exception 'AUTH_USER_ID_REQUIRED';
  end if;

  lock table internal.platform_owner_bootstrap_events in access exclusive mode;

  if exists (
    select 1
    from internal.platform_owner_bootstrap_events
    where singleton = true
  ) then
    raise exception 'PLATFORM_OWNER_BOOTSTRAP_ALREADY_COMPLETED';
  end if;

  select u.email, u.email_confirmed_at
    into v_email, v_email_confirmed_at
  from auth.users as u
  where u.id = p_auth_user_id
  for share;

  if not found or v_email is null or v_email_confirmed_at is null then
    raise exception 'VERIFIED_AUTH_USER_REQUIRED';
  end if;

  select ai.user_id
    into v_user_id
  from identity.auth_identities as ai
  join identity.users as iu on iu.id = ai.user_id
  where ai.auth_user_id = p_auth_user_id
    and iu.status = 'ACTIVE'
  for update of ai, iu;

  if v_user_id is null then
    insert into identity.users default values
      returning id into v_user_id;

    insert into identity.auth_identities (
      user_id,
      provider,
      issuer,
      provider_subject,
      auth_user_id,
      provider_email,
      email_verified,
      last_authenticated_at
    ) values (
      v_user_id,
      'supabase',
      'https://jhnubdncxzvgiuoteawd.supabase.co/auth/v1',
      p_auth_user_id::text,
      p_auth_user_id,
      v_email,
      true,
      now()
    );
  end if;

  select pr.id
    into v_role_id
  from identity.platform_roles as pr
  where pr.role_key = 'PLATFORM_OWNER'
  for share;

  if v_role_id is null then
    raise exception 'PLATFORM_OWNER_ROLE_NOT_SEEDED';
  end if;

  if exists (
    select 1
    from identity.platform_role_assignments as pra
    join identity.platform_roles as pr on pr.id = pra.role_id
    where pr.role_key = 'PLATFORM_OWNER'
  ) then
    raise exception 'PLATFORM_OWNER_ASSIGNMENT_ALREADY_EXISTS';
  end if;

  insert into identity.platform_role_assignments (
    user_id,
    role_id,
    assigned_by,
    reason
  ) values (
    v_user_id,
    v_role_id,
    null,
    'Initial platform owner bootstrap via trusted Supabase SQL Editor'
  );

  insert into internal.platform_owner_bootstrap_events (
    singleton,
    user_id,
    auth_user_id
  ) values (
    true,
    v_user_id,
    p_auth_user_id
  );

  return v_user_id;
end;
$$;

revoke all on function internal.bootstrap_first_platform_owner(uuid)
  from public, anon, authenticated, service_role;
grant execute on function internal.bootstrap_first_platform_owner(uuid)
  to postgres;

comment on function internal.bootstrap_first_platform_owner(uuid) is
  'One-time first-owner bootstrap. Execute only from the trusted Supabase SQL Editor as postgres after verifying the intended Auth user ID.';
