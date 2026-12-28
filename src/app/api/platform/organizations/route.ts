import { NextRequest, NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/auth/require-platform-permission";
import {
  OrganizationCreationRepositoryError,
  createDeveloperOrganization,
} from "@/lib/platform/organization-creation-repository";
import { parseOrganizationCreationInput } from "@/lib/platform/organization-creation-input";
import { listPlatformOrganizations } from "@/lib/platform/platform-organization-registry-repository";

export const dynamic = "force-dynamic";

const ORGANIZATION_PERMISSION = "platform.organizations.manage";
const ORGANIZATION_READ_PERMISSION = "platform.organizations.read";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Lists organizations through the dedicated read-only registry repository.
 * Requires platform.organizations.read and fails closed when unprovisioned.
 */
export async function GET(request: NextRequest) {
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

  const rawCursor = request.nextUrl.searchParams.get("cursor");
  if (rawCursor !== null && !UUID_PATTERN.test(rawCursor)) {
    return NextResponse.json(
      {
        error: "INVALID_ORGANIZATION_CURSOR",
        code: "INVALID_ORGANIZATION_CURSOR",
      },
      { status: 400 }
    );
  }

  try {
    const page = await listPlatformOrganizations(
      authorization.verifiedAuthUserId,
      rawCursor
    );
    return NextResponse.json({
      organizations: page.organizations.map((org) => ({
        organization_id: org.organizationId,
        slug: org.slug,
        name: org.name,
        organization_type: org.organizationType,
        status: org.status,
        primary_owner_user_id: org.primaryOwnerUserId,
        primary_owner_display_name: org.primaryOwnerDisplayName,
        created_at: org.createdAt,
        updated_at: org.updatedAt,
      })),
      next_cursor: page.nextCursor,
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

/**
 * Creates an organization only through the dedicated transactional writer.
 * The verified Auth subject is server-derived and never accepted from input.
 */
export async function POST(request: NextRequest) {
  const authorization = await requirePlatformPermission(
    request,
    ORGANIZATION_PERMISSION
  );

  if (!authorization.ok) {
    return NextResponse.json(
      { error: authorization.code, code: authorization.code },
      { status: authorization.status }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "INVALID_ORGANIZATION_REQUEST", code: "INVALID_BODY" },
      { status: 400 }
    );
  }

  const parsed = parseOrganizationCreationInput(body);
  if (!parsed.ok) {
    return NextResponse.json(
      {
        error: "INVALID_ORGANIZATION_REQUEST",
        code: parsed.code,
      },
      { status: 400 }
    );
  }

  try {
    const created = await createDeveloperOrganization(
      authorization.verifiedAuthUserId,
      parsed.value,
      parsed.requestHash
    );
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof OrganizationCreationRepositoryError) {
      const statusByCode = {
        IDEMPOTENCY_CONFLICT: 409,
        SLUG_CONFLICT: 409,
        INITIAL_OWNER_NOT_ACTIVE: 422,
        INITIAL_OWNER_AUTH_LINK_REQUIRED: 422,
        PLATFORM_AUTHORITY_REQUIRED: 403,
        ORGANIZATION_CREATION_UNAVAILABLE: 503,
      } as const;
      return NextResponse.json(
        { error: error.code, code: error.code },
        { status: statusByCode[error.code] }
      );
    }

    return NextResponse.json(
      {
        error: "ORGANIZATION_CREATION_UNAVAILABLE",
        code: "ORGANIZATION_CREATION_UNAVAILABLE",
      },
      { status: 503 }
    );
  }
}
