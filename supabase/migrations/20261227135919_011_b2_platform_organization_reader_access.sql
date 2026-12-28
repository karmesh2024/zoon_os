
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zoon_org_reader') THEN
    CREATE ROLE zoon_org_reader
      NOLOGIN INHERIT
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zoon_org_reader_login') THEN
    CREATE ROLE zoon_org_reader_login
      LOGIN INHERIT
      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
      CONNECTION LIMIT 5;
  END IF;
END
$roles$;

GRANT zoon_org_reader TO zoon_org_reader_login;
GRANT USAGE ON SCHEMA identity TO zoon_org_reader;

ALTER ROLE zoon_org_reader_login
  SET statement_timeout = '15s';
ALTER ROLE zoon_org_reader_login
  SET idle_in_transaction_session_timeout = '15s';
ALTER ROLE zoon_org_reader_login
  SET default_transaction_read_only = on;
ALTER ROLE zoon_org_reader_login
  SET search_path = pg_catalog, identity;

CREATE OR REPLACE FUNCTION identity.can_read_platform_organizations()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO pg_catalog, identity, auth
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM identity.auth_identities ai
    JOIN identity.users actor
      ON actor.id = ai.user_id
    JOIN identity.platform_role_assignments pra
      ON pra.user_id = actor.id
    JOIN identity.platform_roles pr
      ON pr.id = pra.role_id
    JOIN identity.platform_role_permissions prp
      ON prp.role_id = pr.id
    JOIN identity.permission_catalog pc
      ON pc.id = prp.permission_id
     AND pc.scope = prp.permission_scope
    WHERE ai.auth_user_id = auth.uid()
      AND ai.email_verified = true
      AND actor.status = 'ACTIVE'
      AND pra.revoked_at IS NULL
      AND (pra.expires_at IS NULL OR pra.expires_at > now())
      AND pc.scope = 'PLATFORM'
      AND pc.permission_key = 'platform.organizations.read'
      AND prp.permission_scope = 'PLATFORM'
  );
$function$;

ALTER FUNCTION identity.can_read_platform_organizations() OWNER TO postgres;
REVOKE ALL ON FUNCTION identity.can_read_platform_organizations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION identity.can_read_platform_organizations() TO zoon_org_reader;

GRANT SELECT (id, slug, name, organization_type, status, created_at, updated_at)
  ON identity.organizations TO zoon_org_reader;
GRANT SELECT (organization_id, user_id, is_primary, ended_at)
  ON identity.organization_ownerships TO zoon_org_reader;
GRANT SELECT (user_id, display_name)
  ON identity.user_profiles TO zoon_org_reader;
GRANT SELECT (id, organization_id, user_id, status, joined_at, ended_at)
  ON identity.organization_memberships TO zoon_org_reader;
GRANT SELECT (id, organization_id, role_key, name, description, is_system, created_at)
  ON identity.organization_roles TO zoon_org_reader;
GRANT SELECT (id, membership_id, organization_id, role_id, assigned_at, revoked_at)
  ON identity.membership_role_assignments TO zoon_org_reader;
GRANT SELECT (organization_id, role_id, permission_id, permission_scope, created_at)
  ON identity.role_permissions TO zoon_org_reader;
GRANT SELECT (id, permission_key, scope)
  ON identity.permission_catalog TO zoon_org_reader;

DROP POLICY IF EXISTS zoon_org_reader_platform_select ON identity.organizations;
CREATE POLICY zoon_org_reader_platform_select
  ON identity.organizations
  FOR SELECT TO zoon_org_reader
  USING (identity.can_read_platform_organizations());

DROP POLICY IF EXISTS zoon_org_reader_platform_select ON identity.organization_ownerships;
CREATE POLICY zoon_org_reader_platform_select
  ON identity.organization_ownerships
  FOR SELECT TO zoon_org_reader
  USING (identity.can_read_platform_organizations());

DROP POLICY IF EXISTS zoon_org_reader_platform_select ON identity.user_profiles;
CREATE POLICY zoon_org_reader_platform_select
  ON identity.user_profiles
  FOR SELECT TO zoon_org_reader
  USING (identity.can_read_platform_organizations());

DROP POLICY IF EXISTS zoon_org_reader_platform_select ON identity.organization_memberships;
CREATE POLICY zoon_org_reader_platform_select
  ON identity.organization_memberships
  FOR SELECT TO zoon_org_reader
  USING (identity.can_read_platform_organizations());

DROP POLICY IF EXISTS zoon_org_reader_platform_select ON identity.organization_roles;
CREATE POLICY zoon_org_reader_platform_select
  ON identity.organization_roles
  FOR SELECT TO zoon_org_reader
  USING (identity.can_read_platform_organizations());

DROP POLICY IF EXISTS zoon_org_reader_platform_select ON identity.membership_role_assignments;
CREATE POLICY zoon_org_reader_platform_select
  ON identity.membership_role_assignments
  FOR SELECT TO zoon_org_reader
  USING (identity.can_read_platform_organizations());

DROP POLICY IF EXISTS zoon_org_reader_platform_select ON identity.role_permissions;
CREATE POLICY zoon_org_reader_platform_select
  ON identity.role_permissions
  FOR SELECT TO zoon_org_reader
  USING (identity.can_read_platform_organizations());

DROP POLICY IF EXISTS zoon_org_reader_platform_select ON identity.permission_catalog;
CREATE POLICY zoon_org_reader_platform_select
  ON identity.permission_catalog
  FOR SELECT TO zoon_org_reader
  USING (
    identity.can_read_platform_organizations()
    AND EXISTS (
      SELECT 1
      FROM identity.role_permissions rp
      WHERE rp.permission_id = permission_catalog.id
    )
  );
