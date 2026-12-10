import { NextRequest, NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/auth/require-platform-permission";
import { parseOrganizationCreationInput } from "@/lib/platform/organization-creation-input";

export const dynamic = "force-dynamic";

const ORGANIZATION_PERMISSION = "platform.organizations.manage";

/**
 * B1 fail-closed boundary.
 * No database writer is configured here; this route must never imply a write.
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

  // Intentionally fail closed until the dedicated transactional writer,
  // audit/idempotency stores, grants and RLS path are separately approved.
  return NextResponse.json(
    {
      error: "ORGANIZATION_CREATION_UNAVAILABLE",
      code: "ORGANIZATION_CREATION_UNAVAILABLE",
    },
    { status: 503 }
  );
}
