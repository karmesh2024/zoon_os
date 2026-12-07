-- ZOON 001: Identity and Organization Foundation
-- Internal schemas are intentionally not exposed to the Supabase Data API.
create schema if not exists identity;
create schema if not exists platform;
create schema if not exists developer;
create schema if not exists connect;
create schema if not exists customer;
create schema if not exists chat;
create schema if not exists execution;
create schema if not exists memory;
create schema if not exists governance;
create schema if not exists billing;
create schema if not exists internal;

revoke all on schema identity, platform, developer, connect, customer, chat,
  execution, memory, governance, billing, internal from public, anon, authenticated;
grant usage on schema identity, platform, developer, connect, customer, chat,
  execution, memory, governance, billing, internal to service_role;

alter default privileges for role postgres in schema identity
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema identity
  grant all on tables to service_role;
alter default privileges for role postgres in schema identity
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema identity
  grant all on sequences to service_role;

create table identity.users (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE','SUSPENDED','DEACTIVATED','PENDING_DELETION')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table identity.user_profiles (
  user_id uuid primary key references identity.users(id) on delete cascade,
  display_name text,
  avatar_storage_path text,
  locale text,
  time_zone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table identity.auth_identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references identity.users(id) on delete cascade,
  provider text not null,
  issuer text not null,
  provider_subject text not null,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  provider_email text,
  email_verified boolean not null default false,
  created_at timestamptz not null default now(),
  last_authenticated_at timestamptz,
  constraint uq_auth_identity_subject unique (issuer, provider_subject),
  constraint uq_auth_identity_user_provider unique (user_id, provider, issuer)
);

create table identity.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  organization_type text not null
    check (organization_type in ('FREELANCER','DEVELOPER_COMPANY','CUSTOMER','PLATFORM')),
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE','SUSPENDED','CLOSED')),
  created_by uuid references identity.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table identity.organization_ownerships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references identity.organizations(id) on delete restrict,
  user_id uuid not null references identity.users(id) on delete restrict,
  is_primary boolean not null default false,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  constraint ck_ownership_dates check (ended_at is null or ended_at >= started_at)
);
create unique index uq_active_primary_owner
  on identity.organization_ownerships (organization_id)
  where is_primary = true and ended_at is null;
create index ix_organization_ownerships_user
  on identity.organization_ownerships (user_id, organization_id)
  where ended_at is null;

create table identity.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references identity.organizations(id) on delete restrict,
  user_id uuid not null references identity.users(id) on delete restrict,
  status text not null default 'ACTIVE'
    check (status in ('INVITED','ACTIVE','SUSPENDED','LEFT','REVOKED')),
  joined_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  constraint uq_membership_id_org unique (id, organization_id),
  constraint ck_membership_dates check (ended_at is null or joined_at is null or ended_at >= joined_at)
);
create unique index uq_current_org_membership
  on identity.organization_memberships (organization_id, user_id)
  where status in ('INVITED','ACTIVE','SUSPENDED') and ended_at is null;
create index ix_org_memberships_user
  on identity.organization_memberships (user_id, organization_id, status);

create table identity.organization_roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references identity.organizations(id) on delete restrict,
  role_key text not null,
  name text not null,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  constraint uq_org_role_key unique (organization_id, role_key),
  constraint uq_org_role_id_org unique (id, organization_id)
);

create table identity.permission_catalog (
  id uuid primary key default gen_random_uuid(),
  permission_key text not null unique,
  scope text not null
    check (scope in ('PLATFORM','ORGANIZATION','PROJECT','TENANT')),
  description text,
  created_at timestamptz not null default now(),
  constraint uq_permission_id_scope unique (id, scope)
);

create table identity.role_permissions (
  organization_id uuid not null,
  role_id uuid not null,
  permission_id uuid not null,
  permission_scope text not null,
  created_at timestamptz not null default now(),
  primary key (role_id, permission_id),
  constraint fk_role_permissions_role
    foreign key (role_id, organization_id)
    references identity.organization_roles(id, organization_id) on delete cascade,
  constraint fk_role_permissions_permission
    foreign key (permission_id, permission_scope)
    references identity.permission_catalog(id, scope) on delete restrict
);

create table identity.membership_role_assignments (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null,
  organization_id uuid not null,
  role_id uuid not null,
  assigned_by uuid references identity.users(id) on delete set null,
  assigned_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint fk_membership_role_membership
    foreign key (membership_id, organization_id)
    references identity.organization_memberships(id, organization_id) on delete restrict,
  constraint fk_membership_role_role
    foreign key (role_id, organization_id)
    references identity.organization_roles(id, organization_id) on delete restrict
);
create unique index uq_active_membership_role
  on identity.membership_role_assignments (membership_id, role_id)
  where revoked_at is null;

create table identity.projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references identity.organizations(id) on delete restrict,
  slug text not null,
  name text not null,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE','SUSPENDED','ARCHIVED')),
  created_by uuid references identity.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_project_org_slug unique (organization_id, slug),
  constraint uq_project_id_org unique (id, organization_id)
);

create table identity.project_memberships (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  organization_id uuid not null,
  membership_id uuid not null,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE','SUSPENDED','REVOKED')),
  created_at timestamptz not null default now(),
  constraint fk_project_membership_project
    foreign key (project_id, organization_id)
    references identity.projects(id, organization_id) on delete restrict,
  constraint fk_project_membership_org_membership
    foreign key (membership_id, organization_id)
    references identity.organization_memberships(id, organization_id) on delete restrict,
  constraint uq_project_membership unique (project_id, membership_id)
);

create table identity.tenants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references identity.organizations(id) on delete restrict,
  slug text not null,
  name text not null,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE','SUSPENDED','ARCHIVED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_tenant_org_slug unique (organization_id, slug),
  constraint uq_tenant_id_org unique (id, organization_id)
);

create table identity.tenant_memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  organization_id uuid not null,
  membership_id uuid not null,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE','SUSPENDED','REVOKED')),
  created_at timestamptz not null default now(),
  constraint fk_tenant_membership_tenant
    foreign key (tenant_id, organization_id)
    references identity.tenants(id, organization_id) on delete restrict,
  constraint fk_tenant_membership_org_membership
    foreign key (membership_id, organization_id)
    references identity.organization_memberships(id, organization_id) on delete restrict,
  constraint uq_tenant_membership unique (tenant_id, membership_id)
);

create table identity.service_principals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references identity.organizations(id) on delete restrict,
  principal_key text not null unique,
  display_name text not null,
  principal_type text not null
    check (principal_type in ('WORKER','CONNECTOR','DESKTOP_DEVICE','INTERNAL_SERVICE','AGENT_WORKLOAD')),
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE','SUSPENDED','REVOKED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table identity.users enable row level security;
alter table identity.user_profiles enable row level security;
alter table identity.auth_identities enable row level security;
alter table identity.organizations enable row level security;
alter table identity.organization_ownerships enable row level security;
alter table identity.organization_memberships enable row level security;
alter table identity.organization_roles enable row level security;
alter table identity.permission_catalog enable row level security;
alter table identity.role_permissions enable row level security;
alter table identity.membership_role_assignments enable row level security;
alter table identity.projects enable row level security;
alter table identity.project_memberships enable row level security;
alter table identity.tenants enable row level security;
alter table identity.tenant_memberships enable row level security;
alter table identity.service_principals enable row level security;

revoke all on all tables in schema identity from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema identity to service_role;

comment on schema identity is 'ZOON canonical identity, organization, membership and authorization foundation. Internal; not exposed through Data API.';
comment on schema platform is 'ZOON platform assets, releases and licensing domain. Internal; not exposed through Data API.';
comment on schema developer is 'ZOON developer workspace and agent/workflow definitions. Internal; not exposed through Data API.';
comment on schema connect is 'ZOON connector definitions, installations, connections, credential references and grants. Internal; not exposed through Data API.';
comment on schema customer is 'ZOON customer tenants, business domains, departments and digital employee deployments. Internal; not exposed through Data API.';
comment on schema chat is 'ZOON conversational sessions and messages. Internal; not exposed through Data API.';
comment on schema execution is 'ZOON durable workflow, task, lease, attempt, evidence and outbox state. Internal; not exposed through Data API.';
comment on schema memory is 'ZOON governed memory and knowledge assets. Internal; not exposed through Data API.';
comment on schema governance is 'ZOON policies, approvals, authorization decisions and audit. Internal; not exposed through Data API.';
comment on schema billing is 'ZOON subscriptions, entitlements and usage accounting. Internal; not exposed through Data API.';
comment on schema internal is 'ZOON internal operational metadata. Not exposed through Data API.';
