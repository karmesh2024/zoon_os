import { NextRequest, NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/auth/require-platform-permission";
import { getPlatformOrganizationDetails } from "@/lib/platform/platform-organization-registry-repository";

export const dynamic = "force-dynamic";

const ORGANIZATION_READ_PERMISSION = "platform.organizations.read";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Reads a single organization and its organization-scoped role templates
 * through the dedicated read-only registry principal.
 * Returns 404 when absent or excluded by RLS to avoid leaking existence.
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

  try {
    const organization = await getPlatformOrganizationDetails(
      authorization.verifiedAuthUserId,
      organizationId
    );

    if (!organization) {
      return NextResponse.json(
        {
          error: "ORGANIZATION_NOT_FOUND",
          code: "ORGANIZATION_NOT_FOUND",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      organization_id: organization.organizationId,
      slug: organization.slug,
      name: organization.name,
      organization_type: organization.organizationType,
      status: organization.status,
      primary_owner_user_id: organization.primaryOwnerUserId,
      primary_owner_display_name: organization.primaryOwnerDisplayName,
      active_membership_count: organization.activeMembershipCount,
      created_at: organization.createdAt,
      updated_at: organization.updatedAt,
      roles: organization.roles.map((role) => ({
        role_key: role.roleKey,
        name: role.name,
        is_system: role.isSystem,
        permissions: role.permissions,
      })),
    });
  } catch {
    return NextResponse.json(
      {
        error: "PLATFORM_ORGANIZATION_REGISTRY_UNAVAILABLE",
        code: "PLATFORM_ORGANIZATION_REGISTRY_UNAVAILABLE",
      },
      { status: 503 }
    );
  }
}
