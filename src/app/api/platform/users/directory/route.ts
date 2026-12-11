import { NextRequest, NextResponse } from "next/server";
import { requirePlatformPermissions } from "@/lib/auth/require-platform-permission";
import { listPlatformDirectoryUsers } from "@/lib/platform/platform-user-directory-repository";

export const dynamic = "force-dynamic";

const DIRECTORY_PERMISSIONS = [
  "platform.organizations.manage",
  "platform.users.read",
] as const;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Read-only canonical user directory. The repository uses a separate,
 * dedicated database principal and fails closed when it is not provisioned.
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

  const rawCursor = request.nextUrl.searchParams.get("cursor");
  if (rawCursor !== null && !UUID_PATTERN.test(rawCursor)) {
    return NextResponse.json(
      { error: "INVALID_DIRECTORY_CURSOR", code: "INVALID_DIRECTORY_CURSOR" },
      { status: 400 }
    );
  }

  try {
    const page = await listPlatformDirectoryUsers(
      authorization.verifiedAuthUserId,
      rawCursor
    );
    return NextResponse.json({
      users: page.users.map((user) => ({
        user_id: user.userId,
        status: user.status,
        display_name: user.displayName,
      })),
      next_cursor: page.nextCursor,
    });
  } catch {
    // Do not expose database errors, schema details or connection metadata.
    return NextResponse.json(
      {
        error: "PLATFORM_USER_DIRECTORY_UNAVAILABLE",
        code: "PLATFORM_USER_DIRECTORY_UNAVAILABLE",
      },
      { status: 503 }
    );
  }
}
