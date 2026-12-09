import { NextRequest, NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/auth/require-platform-permission";
import { getZoonIdentityDatabaseRuntimeDiagnostics } from "@/lib/auth/zoon-identity-repository";

/**
 * Read-only diagnostic for the dedicated Zoon identity DB connection.
 * Restricted to platform security operators; never returns connection secrets.
 */
export async function GET(request: NextRequest) {
  const authorization = await requirePlatformPermission(
    request,
    "platform.security.manage"
  );

  if (!authorization.ok) {
    return NextResponse.json(
      { success: false, error: authorization.code },
      { status: authorization.status }
    );
  }

  try {
    const diagnostics = await getZoonIdentityDatabaseRuntimeDiagnostics();

    return NextResponse.json({
      success: true,
      diagnostics,
      evaluatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const errorName =
      error instanceof Error ? error.name : "UNKNOWN";

    return NextResponse.json(
      {
        success: false,
        error: "ZOON_IDENTITY_RUNTIME_DIAGNOSTICS_UNAVAILABLE",
        errorName,
      },
      { status: 503 }
    );
  }
}
