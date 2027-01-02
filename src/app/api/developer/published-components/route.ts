import { NextRequest, NextResponse } from "next/server";
import { resolveDeveloperEmployeeSession } from "@/lib/developer/employee-release-auth";
import { employeeRepoErrorToResponse } from "@/lib/developer/employee-release-http";
import { listPublishedComponentsForEmployeeBuilder } from "@/lib/developer/employee-release-repository";

export const dynamic = "force-dynamic";

/**
 * Lists strictly PUBLISHED Component Registry releases visible to the
 * authenticated operator for composing an EmployeeReleasePackage.
 * Zero demo/mock fallback — fails closed when unconfigured or unauthorized.
 */
export async function GET(request: NextRequest) {
  const organizationId = request.nextUrl.searchParams.get("organizationId");
  const session = await resolveDeveloperEmployeeSession(
    request,
    organizationId,
    "developer.components.resolve"
  );
  if (!session.ok) {
    return NextResponse.json(
      { error: session.code, code: session.code },
      { status: session.status }
    );
  }

  try {
    const components = await listPublishedComponentsForEmployeeBuilder(
      session.verifiedAuthUserId,
      session.organizationId
    );
    return NextResponse.json({
      organizationId: session.organizationId,
      components,
    });
  } catch (err) {
    return employeeRepoErrorToResponse(err);
  }
}
