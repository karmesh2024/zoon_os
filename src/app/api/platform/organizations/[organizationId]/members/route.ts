import { NextRequest, NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/auth/require-platform-permission";
import { listPlatformOrganizationMembers } from "@/lib/platform/platform-organization-members-repository";

export const dynamic = "force-dynamic";

const ORGANIZATION_READ_PERMISSION = "platform.organizations.read";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Lists memberships and active organization-scoped role assignments for a
 * single organization through the read-only `zoon_org_reader` principal.
 * Requires `platform.organizations.read`; returns 404 when the organization
 * does not exist or is excluded by RLS.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ organizationId: string }> }
) {
  const authorization = await requirePlatformPermission(
    request,
    ORGANIZATION_READ_PERMISSION
  );

  if (!authorization.ok) {
    return NextResponse.json(
      { error: authorization.code, code: authorization.code },
      { status: authorization.status }
    );
  }

  const { organizationId } = await context.params;
  if (!UUID_PATTERN.test(organizationId)) {
    return NextResponse.json(
      {
        error: "INVALID_ORGANIZATION_ID",
        code: "INVALID_ORGANIZATION_ID",
      },
      { status: 400 }
    );
  }

  const rawCursor = request.nextUrl.searchParams.get("cursor");
  if (rawCursor !== null && !UUID_PATTERN.test(rawCursor)) {
    return NextResponse.json(
      {
        error: "INVALID_MEMBER_CURSOR",
        code: "INVALID_MEMBER_CURSOR",
      },
      { status: 400 }
    );
  }

  try {
    const page = await listPlatformOrganizationMembers(
      authorization.verifiedAuthUserId,
      organizationId,
      rawCursor
    );

    if (!page) {
      return NextResponse.json(
        {
          error: "ORGANIZATION_NOT_FOUND",
          code: "ORGANIZATION_NOT_FOUND",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      organization_id: page.organizationId,
      members: page.members.map((member) => ({
        membership_id: member.membershipId,
        user_id: member.userId,
        display_name: member.displayName,
        status: member.status,
        is_primary_owner: member.isPrimaryOwner,
        joined_at: member.joinedAt,
        ended_at: member.endedAt,
        roles: member.roles.map((role) => ({
          role_key: role.roleKey,
          name: role.name,
          is_system: role.isSystem,
          assigned_at: role.assignedAt,
        })),
      })),
      next_cursor: page.nextCursor,
    });
  } catch {
    return NextResponse.json(
      {
        error: "PLATFORM_ORGANIZATION_MEMBERS_UNAVAILABLE",
        code: "PLATFORM_ORGANIZATION_MEMBERS_UNAVAILABLE",
      },
      { status: 503 }
    );
  }
}
