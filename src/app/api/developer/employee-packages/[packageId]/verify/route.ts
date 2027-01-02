import { NextRequest, NextResponse } from "next/server";
import { verifyEmployeeReleaseComposition } from "@/core/employee-release";
import { ComponentReleaseResolver } from "@/core/component-registry/p3-index";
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
  buildLegalPayloadFromPackageDetail,
  getEmployeeReleasePackageDetail,
  persistVerifiedEmployeeReleasePackage,
} from "@/lib/developer/employee-release-repository";
import { PublicKeyTrustAnchorSignatureVerifier } from "@/lib/developer/public-key-signature-verifier";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ packageId: string }> }
) {
  const { packageId } = await context.params;

  let rawBody: unknown = {};
  try {
    const text = await request.text();
    if (text.trim().length > 0) {
      rawBody = JSON.parse(text);
    }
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
    "developer.employees.verify"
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

  const hasExpectedDraftRevision =
    rawBody !== null &&
    typeof rawBody === "object" &&
    "expectedDraftRevision" in rawBody &&
    (rawBody as { expectedDraftRevision?: unknown }).expectedDraftRevision !==
      undefined;

  let callerExpectedDraftRevision: number | null = null;
  if (hasExpectedDraftRevision) {
    const rawRev = (rawBody as { expectedDraftRevision?: unknown })
      .expectedDraftRevision;
    if (
      typeof rawRev !== "number" ||
      !Number.isInteger(rawRev) ||
      rawRev < 1
    ) {
      return NextResponse.json(
        {
          error: "VALIDATION_FAILED",
          code: "VALIDATION_FAILED",
          issues: [
            {
              path: "expectedDraftRevision",
              message: "expectedDraftRevision must be a positive integer.",
            },
          ],
        },
        { status: 400 }
      );
    }
    callerExpectedDraftRevision = rawRev;
  }

  const requireProductionTrust = Boolean(
    process.env.NODE_ENV === "production" ||
      (rawBody &&
        typeof rawBody === "object" &&
        (rawBody as { requireProductionTrust?: unknown })
          .requireProductionTrust === true)
  );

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
          error: "INVALID_STATE_TRANSITION",
          code: "INVALID_STATE_TRANSITION",
          message: `Only DRAFT packages can be verified (current state: ${existing.lifecycleState}).`,
        },
        { status: 409 }
      );
    }

    if (
      callerExpectedDraftRevision !== null &&
      existing.draftRevision !== callerExpectedDraftRevision
    ) {
      return NextResponse.json(
        {
          error: "DRAFT_REVISION_CONFLICT",
          code: "DRAFT_REVISION_CONFLICT",
          message:
            "Draft revision does not match the latest stored draft. Reload and verify again.",
        },
        { status: 409 }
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

    const verifiedAt = new Date().toISOString();
    const legalPayload = buildLegalPayloadFromPackageDetail(existing);

    const verification = await verifyEmployeeReleaseComposition({
      payload: legalPayload,
      context: session.resolverContext,
      resolver,
      verifiedAt,
      requireProductionTrust,
    });

    if (!verification.ok) {
      return NextResponse.json(
        {
          error: verification.code,
          code: verification.code,
          message: verification.message,
          evidence: verification.evidence,
        },
        { status: 422 }
      );
    }

    const directByKey = new Map<
      string,
      { slotKey: string; roleInEmployee: string }
    >();
    for (const binding of existing.componentBindings) {
      const ref = binding.componentRef;
      const key = `${ref.organizationId}:${ref.componentType}:${ref.componentKey}:${ref.version}:${ref.digest}`;
      directByKey.set(key, {
        slotKey: binding.slotKey,
        roleInEmployee: binding.roleInEmployee,
      });
    }

    const pinnedComponents = verification.allPinnedReferences.map((ref) => {
      const key = `${ref.organizationId}:${ref.componentType}:${ref.componentKey}:${ref.version}:${ref.digest}`;
      const direct = directByKey.get(key);
      return {
        slotKey: direct ? direct.slotKey : null,
        roleInEmployee: direct ? direct.roleInEmployee : null,
        isTransitive: !direct,
        organizationId: ref.organizationId,
        componentType: ref.componentType,
        componentKey: ref.componentKey,
        version: ref.version,
        digest: ref.digest,
      };
    });

    const updated = await persistVerifiedEmployeeReleasePackage({
      verifiedAuthUserId: session.verifiedAuthUserId,
      packageId,
      expectedDraftRevision: existing.draftRevision,
      canonicalPayloadText: verification.canonicalPayloadJson,
      packageDigest: verification.packageDigest,
      dependencyClosureDigest:
        verification.computedClosure.status === "SEALED"
          ? verification.computedClosure.closureDigest
          : null,
      verificationEvidence: verification.evidence,
      pinnedComponents,
      verifiedAt,
      idempotencyKey,
    });

    return NextResponse.json({
      package: updated,
      evidence: verification.evidence,
    });
  } catch (err) {
    return employeeRepoErrorToResponse(err);
  }
}
