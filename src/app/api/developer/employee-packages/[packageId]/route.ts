import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  EmployeeCompatibilitySchema,
  EmployeeComponentBindingSchema,
  EmployeeProfileSchema,
} from "@/core/employee-release";
import { resolveDeveloperEmployeeSession } from "@/lib/developer/employee-release-auth";
import {
  employeeRepoErrorToResponse,
  extractIdempotencyKey,
} from "@/lib/developer/employee-release-http";
import {
  getEmployeeReleasePackageDetail,
  updateEmployeeReleaseDraftRecord,
} from "@/lib/developer/employee-release-repository";

export const dynamic = "force-dynamic";

const UpdateDraftBodySchema = z
  .object({
    employeeProfile: EmployeeProfileSchema,
    componentBindings: z.array(EmployeeComponentBindingSchema).min(1),
    compatibility: EmployeeCompatibilitySchema,
  })
  .strict();

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ packageId: string }> }
) {
  const { packageId } = await context.params;
  const organizationId = request.nextUrl.searchParams.get("organizationId");
  const session = await resolveDeveloperEmployeeSession(
    request,
    organizationId,
    "developer.employees.read"
  );
  if (!session.ok) {
    return NextResponse.json(
      { error: session.code, code: session.code },
      { status: session.status }
    );
  }

  try {
    const pkg = await getEmployeeReleasePackageDetail(
      session.verifiedAuthUserId,
      packageId
    );
    if (!pkg || pkg.organizationId !== session.organizationId) {
      return NextResponse.json(
        { error: "EMPLOYEE_PACKAGE_NOT_FOUND", code: "NOT_FOUND" },
        { status: 404 }
      );
    }
    return NextResponse.json({ package: pkg });
  } catch (err) {
    return employeeRepoErrorToResponse(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ packageId: string }> }
) {
  const { packageId } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "INVALID_JSON_BODY", code: "INVALID_BODY" },
      { status: 400 }
    );
  }

  const organizationIdInput =
    rawBody && typeof rawBody === "object" && "organizationId" in rawBody
      ? String((rawBody as { organizationId?: unknown }).organizationId ?? "")
      : request.nextUrl.searchParams.get("organizationId");

  const session = await resolveDeveloperEmployeeSession(
    request,
    organizationIdInput,
    "developer.employees.manage"
  );
  if (!session.ok) {
    return NextResponse.json(
      { error: session.code, code: session.code },
      { status: session.status }
    );
  }

  const idempotencyKey = extractIdempotencyKey(request, rawBody);
  if (!idempotencyKey) {
    return NextResponse.json(
      {
        error: "IDEMPOTENCY_KEY_REQUIRED",
        code: "IDEMPOTENCY_KEY_REQUIRED",
      },
      { status: 400 }
    );
  }

  const candidate =
    rawBody && typeof rawBody === "object"
      ? (() => {
          const clone = { ...(rawBody as Record<string, unknown>) };
          delete clone.organizationId;
          delete clone.idempotencyKey;
          return clone;
        })()
      : rawBody;

  const parsed = UpdateDraftBodySchema.safeParse(candidate);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_FAILED",
        code: "VALIDATION_FAILED",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.map(String).join(".") || "$root",
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  try {
    const existing = await getEmployeeReleasePackageDetail(
      session.verifiedAuthUserId,
      packageId
    );
    if (!existing || existing.organizationId !== session.organizationId) {
      return NextResponse.json(
        { error: "EMPLOYEE_PACKAGE_NOT_FOUND", code: "NOT_FOUND" },
        { status: 404 }
      );
    }
    if (existing.lifecycleState !== "DRAFT") {
      return NextResponse.json(
        {
          error: "PACKAGE_IS_IMMUTABLE",
          code: "IMMUTABLE_PACKAGE",
          message: `Cannot edit package in state ${existing.lifecycleState}. Create a new package version instead.`,
        },
        { status: 409 }
      );
    }

    const updated = await updateEmployeeReleaseDraftRecord({
      verifiedAuthUserId: session.verifiedAuthUserId,
      packageId,
      draft: parsed.data,
      idempotencyKey,
    });
    return NextResponse.json({ package: updated });
  } catch (err) {
    return employeeRepoErrorToResponse(err);
  }
}
