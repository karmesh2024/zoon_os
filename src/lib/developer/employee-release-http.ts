import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { EmployeeReleaseRepositoryError } from "./employee-release-repository";

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

export function extractIdempotencyKey(
  request: NextRequest,
  body?: unknown
): string | null {
  const headerVal = request.headers.get("idempotency-key")?.trim();
  if (headerVal && IDEMPOTENCY_KEY_PATTERN.test(headerVal)) {
    return headerVal;
  }
  if (body && typeof body === "object" && "idempotencyKey" in body) {
    const raw = (body as { idempotencyKey?: unknown }).idempotencyKey;
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (IDEMPOTENCY_KEY_PATTERN.test(trimmed)) {
        return trimmed;
      }
    }
  }
  return null;
}

export function employeeRepoErrorToResponse(err: unknown): NextResponse {
  if (err instanceof EmployeeReleaseRepositoryError) {
    switch (err.code) {
      case "AUTHORIZATION_DENIED":
        return NextResponse.json(
          { error: "PERMISSION_DENIED", code: "PERMISSION_DENIED" },
          { status: 403 }
        );
      case "NOT_FOUND":
        return NextResponse.json(
          { error: "EMPLOYEE_PACKAGE_NOT_FOUND", code: "NOT_FOUND" },
          { status: 404 }
        );
      case "VERSION_CONFLICT":
        return NextResponse.json(
          { error: "PACKAGE_VERSION_ALREADY_EXISTS", code: "VERSION_CONFLICT" },
          { status: 409 }
        );
      case "LINEAGE_MISMATCH":
        return NextResponse.json(
          {
            error: "EMPLOYEE_PACKAGE_LINEAGE_MISMATCH",
            code: "LINEAGE_MISMATCH",
            message:
              "previousPackageId and previousPackageVersion must belong to the same employeeKey and organization.",
          },
          { status: 409 }
        );
      case "DRAFT_REVISION_CONFLICT":
        return NextResponse.json(
          {
            error: "DRAFT_REVISION_CONFLICT",
            code: "DRAFT_REVISION_CONFLICT",
            message:
              "Draft was modified during verification. Reload the latest draft and verify again.",
          },
          { status: 409 }
        );
      case "IMMUTABLE_PACKAGE":
        return NextResponse.json(
          { error: "PACKAGE_IS_IMMUTABLE", code: "IMMUTABLE_PACKAGE" },
          { status: 409 }
        );
      case "INVALID_STATE_TRANSITION":
        return NextResponse.json(
          {
            error: "INVALID_STATE_TRANSITION",
            code: "INVALID_STATE_TRANSITION",
          },
          { status: 409 }
        );
      case "IDEMPOTENCY_CONFLICT":
        return NextResponse.json(
          { error: "IDEMPOTENCY_CONFLICT", code: "IDEMPOTENCY_CONFLICT" },
          { status: 409 }
        );
      case "COMPONENT_PRIVATE_ORG_ACCESS_DENIED":
        return NextResponse.json(
          {
            error: "COMPONENT_PRIVATE_ORG_ACCESS_DENIED",
            code: "COMPONENT_PRIVATE_ORG_ACCESS_DENIED",
            message:
              "One or more PRIVATE_ORG components are not accessible to this organization.",
          },
          { status: 403 }
        );
      case "EMPLOYEE_PACKAGE_COMPONENTS_EMPTY":
      case "COMPONENT_NOT_PUBLISHED":
      case "COMPONENT_DIGEST_MISMATCH":
      case "COMPONENT_SIGNATURE_OR_ANCHOR_INVALID":
        return NextResponse.json(
          {
            error: err.code,
            code: err.code,
            message:
              "Package cannot be issued because one or more pinned components or trust anchors are no longer valid.",
          },
          { status: 422 }
        );
      case "DIGEST_MISMATCH":
        return NextResponse.json(
          { error: "DIGEST_MISMATCH", code: "DIGEST_MISMATCH" },
          { status: 409 }
        );
      case "DATABASE_NOT_CONFIGURED":
      case "UNAVAILABLE":
      default:
        return NextResponse.json(
          {
            error: "EMPLOYEE_RELEASE_REGISTRY_UNAVAILABLE",
            code: "REGISTRY_UNAVAILABLE",
          },
          { status: 503 }
        );
    }
  }

  return NextResponse.json(
    {
      error: "EMPLOYEE_RELEASE_REGISTRY_UNAVAILABLE",
      code: "REGISTRY_UNAVAILABLE",
    },
    { status: 503 }
  );
}
