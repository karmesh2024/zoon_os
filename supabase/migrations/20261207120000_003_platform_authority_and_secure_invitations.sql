-- ZOON 003: Platform authority and secure organization invitations.
-- Platform authority is deliberately separate from organization-scoped roles.

create table identity.platform_roles (
  id uuid primary key default gen_random_uuid(),
  role_key text not null unique,
  name text not null,
  description text,
  is_system boolean not null default true,
  created_at timestamptz not null default now(),
  constraint uq_platform_role_id unique (id)
);

create table identity.platform_role_permissions (
  role_id uuid not null references identity.platform_roles(id) on delete cascade,
  permission_id uuid not null,
  permission_scope text not null default 'PLATFORM'
    check (permission_scope = 'PLATFORM'),
  created_at timestamptz not null default now(),
  primary key (role_id, permission_id),
  constraint fk_platform_role_permission
    foreign key (permission_id, permission_scope)
    references identity.permission_catalog(id, scope) on delete restrict
);

create table identity.platform_role_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references identity.users(id) on delete restrict,
  role_id uuid not null references identity.platform_roles(id) on delete restrict,
  assigned_by uuid references identity.users(id) on delete set null,
  assigned_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  reason text,
  constraint ck_platform_role_assignment_expiry
    check (expires_at is null or expires_at > assigned_at)
);
create unique index uq_active_platform_role_assignment
  on identity.platform_role_assignments(user_id, role_id)
  where revoked_at is null;
create index ix_platform_role_assignments_user
  on identity.platform_role_assignments(user_id, role_id)
  where revoked_at is null;

create table identity.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references identity.organizations(id) on delete restrict,
  invited_email text not null,
  invited_email_normalized text not null,
  token_hmac bytea not null unique,
  hmac_key_version smallint not null,
  role_id uuid,
  invited_by uuid not null references identity.users(id) on delete restrict,
  status text not null default 'PENDING'
    check (status in ('PENDING','ACCEPTED','EXPIRED','REVOKED')),
  expires_at timestamptz not null,
  accepted_by uuid references identity.users(id) on delete restrict,
  accepted_at timestamptz,
  revoked_by uuid references identity.users(id) on delete restrict,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint ck_invitation_hmac_length check (octet_length(token_hmac) = 32),
  constraint ck_invitation_key_version check (hmac_key_version > 0),
  constraint ck_invitation_email_normalized check (
    invited_email_normalized = lower(btrim(invited_email_normalized))
    and length(invited_email_normalized) > 3
  ),
  constraint ck_invitation_expiry check (expires_at > created_at),
  constraint ck_invitation_acceptance check (
    (status = 'ACCEPTED' and accepted_by is not null and accepted_at is not null)
    or (status <> 'ACCEPTED' and accepted_by is null and accepted_at is null)
  ),
  constraint ck_invitation_revocation check (
    (status = 'REVOKED' and revoked_by is not null and revoked_at is not null)
    or (status <> 'REVOKED' and revoked_by is null and revoked_at is null)
  ),
  constraint fk_invitation_role_same_org
    foreign key (role_id, organization_id)
    references identity.organization_roles(id, organization_id) on delete restrict
);
create unique index uq_pending_invitation_org_email
  on identity.organization_invitations(organization_id, invited_email_normalized)
  where status = 'PENDING';
create index ix_org_invitations_expiry
  on identity.organization_invitations(organization_id, expires_at)
  where status = 'PENDING';

alter table identity.platform_roles enable row level security;
alter table identity.platform_role_permissions enable row level security;
alter table identity.platform_role_assignments enable row level security;
alter table identity.organization_invitations enable row level security;

revoke all on identity.platform_roles,
  identity.platform_role_permissions,
  identity.platform_role_assignments,
  identity.organization_invitations
  from public, anon, authenticated;
grant select, insert, update, delete on identity.platform_roles,
  identity.platform_role_permissions,
  identity.platform_role_assignments,
  identity.organization_invitations
  to service_role;

comment on table identity.platform_role_assignments is
  'Platform-level authority assignments. Never infer platform authority from organization membership.';
comment on table identity.organization_invitations is
  'Organization invitations store only an HMAC token digest; raw invitation tokens are returned once and never persisted.';
