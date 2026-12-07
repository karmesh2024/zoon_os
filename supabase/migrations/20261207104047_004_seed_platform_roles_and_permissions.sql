-- ZOON 004: Seed the initial platform role and permission catalog.
-- No user receives any platform role in this migration.

insert into identity.permission_catalog(permission_key, scope, description)
values
 ('platform.users.read','PLATFORM','Read platform identity records'),
 ('platform.users.manage','PLATFORM','Manage platform user lifecycle'),
 ('platform.organizations.read','PLATFORM','Read organization registry'),
 ('platform.organizations.manage','PLATFORM','Manage platform organization lifecycle'),
 ('platform.security.manage','PLATFORM','Manage platform security controls'),
 ('platform.audit.read','PLATFORM','Read platform audit records'),
 ('platform.settings.manage','PLATFORM','Manage platform-wide settings'),
 ('platform.billing.read','PLATFORM','Read platform billing and usage'),
 ('platform.billing.manage','PLATFORM','Manage platform billing configuration'),
 ('platform.support.read','PLATFORM','Read support case context without implicit customer impersonation'),
 ('platform.roles.manage','PLATFORM','Manage platform role catalog and assignments')
on conflict (permission_key) do update
set description = excluded.description
where identity.permission_catalog.scope = excluded.scope;

insert into identity.platform_roles(role_key, name, description, is_system)
values
 ('PLATFORM_OWNER','Platform Owner','Break-glass accountable platform owner; tightly controlled and audited',true),
 ('PLATFORM_ADMIN','Platform Administrator','Day-to-day platform administration excluding security ownership',true),
 ('PLATFORM_SECURITY_ADMIN','Platform Security Administrator','Security controls, role governance and audit oversight',true),
 ('PLATFORM_AUDITOR','Platform Auditor','Read-only platform audit and registry visibility',true),
 ('PLATFORM_SUPPORT_READONLY','Platform Support Read Only','Read-only support context; no implicit impersonation or data mutation',true)
on conflict (role_key) do update
set name = excluded.name, description = excluded.description;

with role_permission(role_key, permission_key) as (
 values
 ('PLATFORM_OWNER','platform.users.read'),
 ('PLATFORM_OWNER','platform.users.manage'),
 ('PLATFORM_OWNER','platform.organizations.read'),
 ('PLATFORM_OWNER','platform.organizations.manage'),
 ('PLATFORM_OWNER','platform.security.manage'),
 ('PLATFORM_OWNER','platform.audit.read'),
 ('PLATFORM_OWNER','platform.settings.manage'),
 ('PLATFORM_OWNER','platform.billing.read'),
 ('PLATFORM_OWNER','platform.billing.manage'),
 ('PLATFORM_OWNER','platform.support.read'),
 ('PLATFORM_OWNER','platform.roles.manage'),

 ('PLATFORM_ADMIN','platform.users.read'),
 ('PLATFORM_ADMIN','platform.users.manage'),
 ('PLATFORM_ADMIN','platform.organizations.read'),
 ('PLATFORM_ADMIN','platform.organizations.manage'),
 ('PLATFORM_ADMIN','platform.audit.read'),
 ('PLATFORM_ADMIN','platform.settings.manage'),
 ('PLATFORM_ADMIN','platform.billing.read'),
 ('PLATFORM_ADMIN','platform.support.read'),

 ('PLATFORM_SECURITY_ADMIN','platform.users.read'),
 ('PLATFORM_SECURITY_ADMIN','platform.organizations.read'),
 ('PLATFORM_SECURITY_ADMIN','platform.security.manage'),
 ('PLATFORM_SECURITY_ADMIN','platform.audit.read'),
 ('PLATFORM_SECURITY_ADMIN','platform.roles.manage'),

 ('PLATFORM_AUDITOR','platform.users.read'),
 ('PLATFORM_AUDITOR','platform.organizations.read'),
 ('PLATFORM_AUDITOR','platform.audit.read'),
 ('PLATFORM_AUDITOR','platform.billing.read'),

 ('PLATFORM_SUPPORT_READONLY','platform.users.read'),
 ('PLATFORM_SUPPORT_READONLY','platform.organizations.read'),
 ('PLATFORM_SUPPORT_READONLY','platform.support.read')
)
insert into identity.platform_role_permissions(role_id, permission_id, permission_scope)
select r.id, p.id, 'PLATFORM'
from role_permission rp
join identity.platform_roles r on r.role_key = rp.role_key
join identity.permission_catalog p on p.permission_key = rp.permission_key and p.scope = 'PLATFORM'
on conflict (role_id, permission_id) do nothing;
