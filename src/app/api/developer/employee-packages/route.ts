import { NextRequest, NextResponse } from "next/server";
import { EmployeeReleaseDraftInputSchema } from "@/core/employee-release";
import { resolveDeveloperEmployeeSession } from "@/lib/developer/employee-release-auth";
import {
  employeeRepoErrorToResponse,
  extractIdempotencyKey,
} from "@/lib/developer/employee-release-http";
import {
  createEmployeeReleaseDraftRecord,
  listEmployeeReleasePackages,
} from "@/lib/developer/employee-release-repository";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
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
    const packages = await listEmployeeReleasePackages(
      session.verifiedAuthUserId,
      session.organizationId
    );
    return NextResponse.json({
      organizationId: session.organizationId,
      packages,
    });
  } catch (err) {
    return employeeRepoErrorToResponse(err);
  }
}

export async function POST(request: NextRequest) {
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
        message:
          "Provide a valid Idempotency-Key header (8-128 chars: A-Z, a-z, 0-9, ., _, :, -).",
      },
      { status: 400 }
    );
  }

  const draftCandidate =
    rawBody && typeof rawBody === "object"
      ? (() => {
          const clone = { ...(rawBody as Record<string, unknown>) };
          delete clone.organizationId;
          delete clone.idempotencyKey;
          return clone;
        })()
      : rawBody;

  const parsed = EmployeeReleaseDraftInputSchema.safeParse(draftCandidate);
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
    const pkg = await createEmployeeReleaseDraftRecord({
      verifiedAuthUserId: session.verifiedAuthUserId,
      organizationId: session.organizationId,
      draft: parsed.data,
      idempotencyKey,
    });
    return NextResponse.json({ package: pkg }, { status: 201 });
  } catch (err) {
    return employeeRepoErrorToResponse(err);
  }
}
