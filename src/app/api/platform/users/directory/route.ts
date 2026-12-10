import { NextRequest, NextResponse } from "next/server";
import { requirePlatformPermissions } from "@/lib/auth/require-platform-permission";

export const dynamic = "force-dynamic";

const DIRECTORY_PERMISSIONS = [
  "platform.organizations.manage",
  "platform.users.read",
] as const;

/**
 * B1 fail-closed directory boundary.
 * No directory query runs until its dedicated read-only principal and RLS
 * policy path have been independently reviewed and approved.
 */
export async function GET(request: NextRequest) {
  const authorization = await requirePlatformPermissions(
    request,
    DIRECTORY_PERMISSIONS
  );

  if (!authorization.ok) {
    return NextResponse.json(
      { error: authorization.code, code: authorization.code },
      { status: authorization.status }
    );
  }

  return NextResponse.json(
    {
      error: "PLATFORM_USER_DIRECTORY_UNAVAILABLE",
      code: "PLATFORM_USER_DIRECTORY_UNAVAILABLE",
    },
    { status: 503 }
  );
}
