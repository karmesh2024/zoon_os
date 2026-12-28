import "server-only";

import type { QueryResultRow } from "pg";
import { withOrganizationReaderClient } from "@/lib/platform/platform-organization-registry-repository";

export type PlatformOrganizationMembershipStatus =
  | "INVITED"
  | "ACTIVE"
  | "SUSPENDED"
  | "LEFT"
  | "REVOKED";

export interface PlatformOrganizationMemberRole {
  roleKey: string;
  name: string;
  isSystem: boolean;
  assignedAt: string;
}

export interface PlatformOrganizationMember {
  membershipId: string;
  userId: string;
  displayName: string | null;
  status: PlatformOrganizationMembershipStatus;
  isPrimaryOwner: boolean;
  joinedAt: string | null;
  endedAt: string | null;
  roles: PlatformOrganizationMemberRole[];
}

export interface PlatformOrganizationMemberPage {
  organizationId: string;
  members: PlatformOrganizationMember[];
  nextCursor: string | null;
}

interface OrganizationExistsRow extends QueryResultRow {
  organization_id: string;
}

interface MemberRow extends QueryResultRow {
  membership_id: string;
  user_id: string;
  display_name: string | null;
  status: PlatformOrganizationMembershipStatus;
  is_primary_owner: boolean;
  joined_at: Date | string | null;
  ended_at: Date | string | null;
}

interface MemberRoleRow extends QueryResultRow {
  membership_id: string;
  role_key: string;
  name: string;
  is_system: boolean;
  assigned_at: Date | string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 50;

// Strictly stays within Migration 011 column-level SELECT grants on
// identity.organizations, organization_memberships, user_profiles,
// organization_ownerships, membership_role_assignments, and organization_roles.
const CHECK_ORGANIZATION_VISIBLE_SQL = `
  select o.id::text as organization_id
  from identity.organizations as o
  where o.id = $1::uuid
`;

const LIST_MEMBERS_SQL = `
  select
    m.id::text as membership_id,
    m.user_id::text as user_id,
    p.display_name as display_name,
    m.status as status,
    exists (
      select 1
      from identity.organization_ownerships as ow
      where ow.organization_id = m.organization_id
        and ow.user_id = m.user_id
        and ow.is_primary = true
        and ow.ended_at is null
    ) as is_primary_owner,
    m.joined_at as joined_at,
    m.ended_at as ended_at
  from identity.organization_memberships as m
  left join identity.user_profiles as p
    on p.user_id = m.user_id
  where m.organization_id = $1::uuid
    and ($2::uuid is null or m.id > $2::uuid)
  order by m.id asc
  limit $3
`;

const LIST_MEMBER_ACTIVE_ROLES_SQL = `
  select
    mra.membership_id::text as membership_id,
    r.role_key as role_key,
    r.name as name,
    r.is_system as is_system,
    mra.assigned_at as assigned_at
  from identity.membership_role_assignments as mra
  join identity.organization_roles as r
    on r.id = mra.role_id
   and r.organization_id = mra.organization_id
  where mra.organization_id = $1::uuid
    and mra.membership_id = any($2::uuid[])
    and mra.revoked_at is null
  order by mra.membership_id asc, r.role_key asc
`;

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function toNullableIsoString(value: Date | string | null): string | null {
  if (value === null) return null;
  return toIsoString(value);
}

/**
 * Reads memberships and active assigned roles for one organization through the
 * existing shared `zoon_org_reader` read-only pool (CONNECTION LIMIT 5).
 *
 * Returns null when the organization does not exist or is excluded by RLS.
 * Never selects emails, `auth_user_id`, invitations, or `assigned_by`, and
 * never falls back to `service_role` or any other principal.
 */
export async function listPlatformOrganizationMembers(
  verifiedAuthUserId: string,
  organizationId: string,
  cursor: string | null
): Promise<PlatformOrganizationMemberPage | null> {
  if (!UUID_PATTERN.test(organizationId)) {
    throw new Error("ZOON_ORG_READER_INVALID_ORGANIZATION_ID");
  }
  if (cursor !== null && !UUID_PATTERN.test(cursor)) {
    throw new Error("ZOON_ORG_READER_INVALID_MEMBER_CURSOR");
  }

  return withOrganizationReaderClient(verifiedAuthUserId, async (client) => {
    const orgCheck = await client.query<OrganizationExistsRow>(
      CHECK_ORGANIZATION_VISIBLE_SQL,
      [organizationId]
    );
    if (!orgCheck.rows[0]) {
      return null;
    }

    const memberResult = await client.query<MemberRow>(LIST_MEMBERS_SQL, [
      organizationId,
      cursor,
      PAGE_SIZE + 1,
    ]);

    const hasMore = memberResult.rows.length > PAGE_SIZE;
    const pageRows = memberResult.rows.slice(0, PAGE_SIZE);
    const membershipIds = pageRows.map((row) => row.membership_id);

    const rolesByMembership = new Map<string, PlatformOrganizationMemberRole[]>();

    if (membershipIds.length > 0) {
      const rolesResult = await client.query<MemberRoleRow>(
        LIST_MEMBER_ACTIVE_ROLES_SQL,
        [organizationId, membershipIds]
      );

      for (const roleRow of rolesResult.rows) {
        const list = rolesByMembership.get(roleRow.membership_id) ?? [];
        list.push({
          roleKey: roleRow.role_key,
          name: roleRow.name,
          isSystem: roleRow.is_system,
          assignedAt: toIsoString(roleRow.assigned_at),
        });
        rolesByMembership.set(roleRow.membership_id, list);
      }
    }

    const members: PlatformOrganizationMember[] = pageRows.map((row) => ({
      membershipId: row.membership_id,
      userId: row.user_id,
      displayName: row.display_name,
      status: row.status,
      isPrimaryOwner: Boolean(row.is_primary_owner),
      joinedAt: toNullableIsoString(row.joined_at),
      endedAt: toNullableIsoString(row.ended_at),
      roles: rolesByMembership.get(row.membership_id) ?? [],
    }));

    return {
      organizationId,
      members,
      nextCursor: hasMore
        ? pageRows[pageRows.length - 1]?.membership_id ?? null
        : null,
    };
  });
}
