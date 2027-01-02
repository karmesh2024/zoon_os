import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Sha256HexSchema } from "@/core/component-registry";
import { ComponentReleaseResolver } from "@/core/component-registry/p3-index";
import {
  verifyEmployeeReleaseComposition,
  type EmployeeReleaseLegalPayload,
} from "@/core/employee-release";
import { PgComponentRegistryRepository } from "@/lib/platform/pg-component-registry-repository";
import { PgTrustAnchorResolver } from "@/lib/platform/pg-trust-anchor-resolver";
import {
  getBoundAuthUserIdForDeveloperContext,
  resolveDeveloperEmployeeSession,
} from "@/lib/developer/employee-release-auth";
import {
  employeeRepoErrorToResponse,
  extractIdempotencyKey,
} from "@/lib/developer/employee-release-http";
import {
  getEmployeeReleasePackageDetail,
  issueEmployeeReleasePackageRecord,
} from "@/lib/developer/employee-release-repository";
import { PublicKeyTrustAnchorSignatureVerifier } from "@/lib/developer/public-key-signature-verifier";

export const dynamic = "force-dynamic";

const IssueBodySchema = z
  .object({
    expectedPackageDigest: Sha256HexSchema,
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .strict();

export async function POST(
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
    "developer.employees.issue"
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

  const parsed = IssueBodySchema.safeParse(candidate);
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

    if (existing.lifecycleState !== "VERIFIED") {
      return NextResponse.json(
        {
          error: "INVALID_STATE_TRANSITION",
          code: "INVALID_STATE_TRANSITION",
          message: `Only VERIFIED packages can be issued (current state: ${existing.lifecycleState}).`,
        },
        { status: 409 }
      );
    }

    if (
      !existing.packageDigest ||
      existing.packageDigest !== parsed.data.expectedPackageDigest
    ) {
      return NextResponse.json(
        {
          error: "DIGEST_MISMATCH",
          code: "DIGEST_MISMATCH",
          message:
            "Provided expectedPackageDigest does not match the verified package digest.",
        },
        { status: 409 }
      );
    }

    if (
      !existing.canonicalPayloadText ||
      !existing.integrityCheck ||
      existing.integrityCheck.status !== "VALID"
    ) {
      return NextResponse.json(
        {
          error: "DIGEST_MISMATCH",
          code: "DIGEST_MISMATCH",
          message:
            "Stored canonical package payload failed integrity verification before issuance.",
        },
        { status: 409 }
      );
    }

    let storedLegalPayload: EmployeeReleaseLegalPayload;
    try {
      storedLegalPayload = JSON.parse(
        existing.canonicalPayloadText
      ) as EmployeeReleaseLegalPayload;
    } catch {
      return NextResponse.json(
        {
          error: "INVALID_EMPLOYEE_PAYLOAD",
          code: "INVALID_EMPLOYEE_PAYLOAD",
          message: "Stored canonical package payload is not valid JSON.",
        },
        { status: 422 }
      );
    }

    const repository = new PgComponentRegistryRepository({
      resolveVerifiedAuthUserId: async (ctx) =>
        getBoundAuthUserIdForDeveloperContext(ctx),
    });
    const trustAnchorResolver = new PgTrustAnchorResolver(
      process.env.NODE_ENV === "production" ? "production" : "test",
      session.verifiedAuthUserId
    );
    const verifier = new PublicKeyTrustAnchorSignatureVerifier(
      trustAnchorResolver
    );
    const resolver = new ComponentReleaseResolver(repository, verifier);

    // Server-side cryptographic re-verification complements the atomic DB FOR SHARE check.
    const recheck = await verifyEmployeeReleaseComposition({
      payload: storedLegalPayload,
      context: session.resolverContext,
      resolver,
      verifiedAt: new Date().toISOString(),
      requireProductionTrust: process.env.NODE_ENV === "production",
      enforceDeclaredClosureMatch: true,
    });

    if (!recheck.ok) {
      return NextResponse.json(
        {
          error: recheck.code,
          code: recheck.code,
          message: recheck.message,
          evidence: recheck.evidence,
        },
        { status: 422 }
      );
    }

    if (
      recheck.packageDigest !== existing.packageDigest ||
      recheck.packageDigest !== parsed.data.expectedPackageDigest
    ) {
      return NextResponse.json(
        {
          error: "DIGEST_MISMATCH",
          code: "DIGEST_MISMATCH",
          message:
            "Re-verified package digest does not match expectedPackageDigest.",
        },
        { status: 409 }
      );
    }

    const issued = await issueEmployeeReleasePackageRecord({
      verifiedAuthUserId: session.verifiedAuthUserId,
      packageId,
      expectedPackageDigest: parsed.data.expectedPackageDigest,
      reason: parsed.data.reason,
      idempotencyKey,
    });

    return NextResponse.json({
      package: issued,
      reverificationEvidence: recheck.evidence,
    });
  } catch (err) {
    return employeeRepoErrorToResponse(err);
  }
}
