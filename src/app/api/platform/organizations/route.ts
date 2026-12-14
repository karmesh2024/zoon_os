import { NextRequest, NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/auth/require-platform-permission";
import {
  OrganizationCreationRepositoryError,
  createDeveloperOrganization,
} from "@/lib/platform/organization-creation-repository";
import { parseOrganizationCreationInput } from "@/lib/platform/organization-creation-input";

export const dynamic = "force-dynamic";

const ORGANIZATION_PERMISSION = "platform.organizations.manage";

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
