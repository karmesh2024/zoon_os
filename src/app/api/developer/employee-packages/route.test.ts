import { NextRequest } from "next/server";

const mockResolveDeveloperEmployeeSession = jest.fn();
const mockGetBoundAuthUserIdForDeveloperContext = jest.fn();
const mockListPublishedComponents = jest.fn();
const mockListPackages = jest.fn();
const mockGetPackageDetail = jest.fn();
const mockCreateDraft = jest.fn();
const mockUpdateDraft = jest.fn();
const mockPersistVerified = jest.fn();
const mockIssuePackage = jest.fn();
const mockVerifyComposition = jest.fn();

jest.mock("@/lib/developer/employee-release-auth", () => ({
  resolveDeveloperEmployeeSession: (...args: unknown[]) =>
    mockResolveDeveloperEmployeeSession(...args),
  getBoundAuthUserIdForDeveloperContext: (...args: unknown[]) =>
    mockGetBoundAuthUserIdForDeveloperContext(...args),
}));

jest.mock("@/lib/developer/employee-release-repository", () => {
  const actual = jest.requireActual("@/lib/developer/employee-release-repository");
  return {
    ...actual,
    listPublishedComponentsForEmployeeBuilder: (...args: unknown[]) =>
      mockListPublishedComponents(...args),
    listEmployeeReleasePackages: (...args: unknown[]) =>
      mockListPackages(...args),
    getEmployeeReleasePackageDetail: (...args: unknown[]) =>
      mockGetPackageDetail(...args),
    createEmployeeReleaseDraftRecord: (...args: unknown[]) =>
      mockCreateDraft(...args),
    updateEmployeeReleaseDraftRecord: (...args: unknown[]) =>
      mockUpdateDraft(...args),
    persistVerifiedEmployeeReleasePackage: (...args: unknown[]) =>
      mockPersistVerified(...args),
    issueEmployeeReleasePackageRecord: (...args: unknown[]) =>
      mockIssuePackage(...args),
  };
});

jest.mock("@/core/employee-release", () => {
  const actual = jest.requireActual("@/core/employee-release");
  return {
    ...actual,
    verifyEmployeeReleaseComposition: (...args: unknown[]) =>
      mockVerifyComposition(...args),
  };
});

jest.mock("@/lib/platform/pg-component-registry-repository", () => ({
  PgComponentRegistryRepository: jest.fn().mockImplementation(() => ({})),
}));

jest.mock("@/lib/platform/pg-trust-anchor-resolver", () => ({
  PgTrustAnchorResolver: jest.fn().mockImplementation(() => ({})),
}));

jest.mock("@/lib/developer/public-key-signature-verifier", () => ({
  PublicKeyTrustAnchorSignatureVerifier: jest.fn().mockImplementation(() => ({})),
}));

import { GET as getPublishedComponents } from "../published-components/route";
import { GET as listPackages, POST as createPackage } from "./route";
import { GET as getPackage, PATCH as patchPackage } from "./[packageId]/route";
import { POST as verifyPackage } from "./[packageId]/verify/route";
import { POST as issuePackage } from "./[packageId]/issue/route";
import { EmployeeReleaseRepositoryError } from "@/lib/developer/employee-release-repository";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const PKG_ID = "22222222-2222-4222-8222-222222222222";
const DIGEST_A = "a".repeat(64);
const DIGEST_B = "b".repeat(64);
const AUTH_UID = "33333333-3333-4333-8333-333333333333";

function validDraftBody(overrides?: Record<string, unknown>) {
  return {
    organizationId: ORG_ID,
    employeeKey: "support-analyst",
    version: "1.0.0",
    publisherKey: "zoon-dev",
    employeeProfile: {
      displayName: "محلل دعم العملاء",
      roleTitle: "Support Analyst",
      responsibilitySummary: "تحليل تذاكر الدعم وتقديم ردود دقيقة للمستخدمين.",
      operatingScope: "دعم تقني داخل بيئة المؤسسة",
    },
    componentBindings: [
      {
        slotKey: "primary-agent",
        roleInEmployee: "Primary Responder",
        componentRef: {
          organizationId: ORG_ID,
          componentType: "Agent",
          componentKey: "support-responder",
          version: "1.0.0",
          digest: DIGEST_A,
        },
      },
    ],
    compatibility: {
      minRegistryPayloadFormat: "ZOON_COMPONENT_LEGAL_PAYLOAD_V1.2",
      requiredExecutionModes: ["SANDBOX"],
      requiredCapabilities: [],
    },
    ...overrides,
  };
}

function samplePackageDetail(
  lifecycleState: "DRAFT" | "VERIFIED" | "ISSUED",
  packageDigest: string | null = null,
  draftRevision = 1,
  overrides?: {
    canonicalPayloadText?: string | null;
    integrityCheck?:
      | { status: "VALID"; recomputedDigest: string }
      | { status: "TAMPERED"; expectedDigest: string; recomputedDigest: string }
      | { status: "INVALID_PAYLOAD"; message: string }
      | null;
  }
) {
  return {
    packageId: PKG_ID,
    organizationId: ORG_ID,
    employeeKey: "support-analyst",
    version: "1.0.0",
    previousPackageId: null,
    previousPackageVersion: null,
    publisherKey: "zoon-dev",
    publisherDisplayName: null,
    employeeDisplayName: "محلل دعم العملاء",
    employeeRoleTitle: "Support Analyst",
    employeeResponsibilitySummary: "تحليل تذاكر الدعم وتقديم ردود دقيقة للمستخدمين.",
    operatingScope: "دعم تقني داخل بيئة المؤسسة",
    lifecycleState,
    draftRevision,
    packageDigest,
    dependencyClosureDigest: null,
    bindingCount: 1,
    verifiedAt: lifecycleState === "DRAFT" ? null : "2027-01-01T00:00:00.000Z",
    issuedAt: lifecycleState === "ISSUED" ? "2027-01-01T00:05:00.000Z" : null,
    createdAt: "2027-01-01T00:00:00.000Z",
    updatedAt: "2027-01-01T00:00:00.000Z",
    payloadFormat: "ZOON_EMPLOYEE_RELEASE_PACKAGE_V1",
    canonicalPayloadText:
      overrides?.canonicalPayloadText !== undefined
        ? overrides.canonicalPayloadText
        : lifecycleState === "DRAFT"
          ? null
          : '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
    componentBindings: validDraftBody().componentBindings,
    compatibility: validDraftBody().compatibility,
    verificationEvidence: null,
    integrityCheck:
      overrides?.integrityCheck !== undefined
        ? overrides.integrityCheck
        : lifecycleState === "DRAFT" || !packageDigest
          ? null
          : { status: "VALID", recomputedDigest: packageDigest },
    transitions: [],
  };
}

describe("Developer Employee Release Package API routes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockResolveDeveloperEmployeeSession.mockResolvedValue({
      ok: true,
      principal: { userId: "44444444-4444-4444-8444-444444444444" },
      verifiedAuthUserId: AUTH_UID,
      organizationId: ORG_ID,
      resolverContext: {},
    });
  });

  it("returns 401 when unauthenticated on list and published components", async () => {
    mockResolveDeveloperEmployeeSession.mockResolvedValue({
      ok: false,
      status: 401,
      code: "AUTH_REQUIRED",
    });

    const res1 = await listPackages(
      new NextRequest(`http://localhost/api/developer/employee-packages?organizationId=${ORG_ID}`)
    );
    expect(res1.status).toBe(401);

    const res2 = await getPublishedComponents(
      new NextRequest(`http://localhost/api/developer/published-components?organizationId=${ORG_ID}`)
    );
    expect(res2.status).toBe(401);
  });

  it("returns 403 when repository denies authorization", async () => {
    mockListPackages.mockRejectedValue(
      new EmployeeReleaseRepositoryError("AUTHORIZATION_DENIED")
    );

    const res = await listPackages(
      new NextRequest(`http://localhost/api/developer/employee-packages?organizationId=${ORG_ID}`)
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("PERMISSION_DENIED");
  });

  it("returns 503 when employee release database is unavailable", async () => {
    mockListPackages.mockRejectedValue(
      new EmployeeReleaseRepositoryError("DATABASE_NOT_CONFIGURED")
    );

    const res = await listPackages(
      new NextRequest(`http://localhost/api/developer/employee-packages?organizationId=${ORG_ID}`)
    );
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe("REGISTRY_UNAVAILABLE");
  });

  it("returns 400 when Idempotency-Key is missing on POST create", async () => {
    const req = new NextRequest("http://localhost/api/developer/employee-packages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validDraftBody()),
    });
    const res = await createPackage(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("IDEMPOTENCY_KEY_REQUIRED");
  });

  it("rejects mutable component version 'latest' with 400", async () => {
    const bad = validDraftBody({
      componentBindings: [
        {
          slotKey: "primary-agent",
          roleInEmployee: "Primary Responder",
          componentRef: {
            organizationId: ORG_ID,
            componentType: "Agent",
            componentKey: "support-responder",
            version: "latest",
            digest: DIGEST_A,
          },
        },
      ],
    });
    const req = new NextRequest("http://localhost/api/developer/employee-packages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "draft-create-001",
      },
      body: JSON.stringify(bad),
    });
    const res = await createPackage(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_FAILED");
  });

  it("creates a DRAFT package with 201 when payload and idempotency key are valid", async () => {
    const created = samplePackageDetail("DRAFT");
    mockCreateDraft.mockResolvedValue(created);

    const req = new NextRequest("http://localhost/api/developer/employee-packages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "draft-create-002",
      },
      body: JSON.stringify(validDraftBody()),
    });
    const res = await createPackage(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.package.lifecycleState).toBe("DRAFT");
    expect(mockCreateDraft).toHaveBeenCalledTimes(1);
  });

  it("blocks PATCH edits to VERIFIED or ISSUED packages with 409", async () => {
    mockGetPackageDetail.mockResolvedValue(samplePackageDetail("ISSUED", DIGEST_A));

    const bodyInput = validDraftBody();
    const req = new NextRequest(
      `http://localhost/api/developer/employee-packages/${PKG_ID}`,
      {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "draft-patch-001",
        },
        body: JSON.stringify({
          organizationId: ORG_ID,
          employeeProfile: bodyInput.employeeProfile,
          componentBindings: bodyInput.componentBindings,
          compatibility: bodyInput.compatibility,
        }),
      }
    );

    const res = await patchPackage(req, {
      params: Promise.resolve({ packageId: PKG_ID }),
    });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("IMMUTABLE_PACKAGE");
    expect(mockUpdateDraft).not.toHaveBeenCalled();
  });

  it("returns 404 when package belongs to another organization on GET", async () => {
    mockGetPackageDetail.mockResolvedValue({
      ...samplePackageDetail("DRAFT"),
      organizationId: "99999999-9999-4999-8999-999999999999",
    });

    const res = await getPackage(
      new NextRequest(
        `http://localhost/api/developer/employee-packages/${PKG_ID}?organizationId=${ORG_ID}`
      ),
      { params: Promise.resolve({ packageId: PKG_ID }) }
    );
    expect(res.status).toBe(404);
  });

  it("surfaces distinct CONTENT_UNAVAILABLE vs DIGEST_MISMATCH diagnostics on POST /verify", async () => {
    mockGetPackageDetail.mockResolvedValue(samplePackageDetail("DRAFT"));
    mockVerifyComposition.mockResolvedValue({
      ok: false,
      code: "COMPONENT_VERIFICATION_FAILED",
      message: "Component verification failed",
      evidence: {
        format: "ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1",
        verifiedAt: "2027-01-01T00:00:00.000Z",
        overallStatus: "FAILED",
        bindingResults: [
          {
            slotKey: "slot-unavailable",
            referenceKey: "k1",
            pinnedDigest: DIGEST_A,
            status: "CONTENT_UNAVAILABLE",
            message: "Content missing",
          },
          {
            slotKey: "slot-tampered",
            referenceKey: "k2",
            pinnedDigest: DIGEST_B,
            status: "DIGEST_MISMATCH",
            reasonCode: "LEGAL_PAYLOAD_DIGEST_MISMATCH",
            diagnosticCategory: "CONTENT_INTEGRITY",
            message: "Digest mismatch",
          },
        ],
        dependencyClosureDigest: null,
        transitiveReferenceCount: 0,
        computedPackageDigest: null,
      },
    });

    const req = new NextRequest(
      `http://localhost/api/developer/employee-packages/${PKG_ID}/verify`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "emp-verify-001",
        },
        body: JSON.stringify({ organizationId: ORG_ID }),
      }
    );

    const res = await verifyPackage(req, {
      params: Promise.resolve({ packageId: PKG_ID }),
    });
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.evidence.bindingResults[0].status).toBe("CONTENT_UNAVAILABLE");
    expect(body.evidence.bindingResults[1].status).toBe("DIGEST_MISMATCH");
    expect(mockPersistVerified).not.toHaveBeenCalled();
  });

  it("rejects POST /verify with 400 when expectedDraftRevision is invalid", async () => {
    const req = new NextRequest(
      `http://localhost/api/developer/employee-packages/${PKG_ID}/verify`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "emp-verify-rev-bad",
        },
        body: JSON.stringify({
          organizationId: ORG_ID,
          expectedDraftRevision: 0,
        }),
      }
    );

    const res = await verifyPackage(req, {
      params: Promise.resolve({ packageId: PKG_ID }),
    });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("VALIDATION_FAILED");
    expect(mockVerifyComposition).not.toHaveBeenCalled();
  });

  it("rejects POST /verify with 409 before verifying when caller expectedDraftRevision is stale", async () => {
    mockGetPackageDetail.mockResolvedValue(samplePackageDetail("DRAFT", null, 3));

    const req = new NextRequest(
      `http://localhost/api/developer/employee-packages/${PKG_ID}/verify`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "emp-verify-rev-stale",
        },
        body: JSON.stringify({
          organizationId: ORG_ID,
          expectedDraftRevision: 2,
        }),
      }
    );

    const res = await verifyPackage(req, {
      params: Promise.resolve({ packageId: PKG_ID }),
    });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("DRAFT_REVISION_CONFLICT");
    expect(mockVerifyComposition).not.toHaveBeenCalled();
    expect(mockPersistVerified).not.toHaveBeenCalled();
  });

  it("passes existing.draftRevision and maps concurrent DRAFT_REVISION_CONFLICT to 409", async () => {
    mockGetPackageDetail.mockResolvedValue(samplePackageDetail("DRAFT", null, 2));
    mockVerifyComposition.mockResolvedValue({
      ok: true,
      canonicalPayloadJson: '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
      packageDigest: DIGEST_A,
      computedClosure: { status: "SEALED", closureDigest: DIGEST_B, pinnedReferences: [] },
      allPinnedReferences: [],
      evidence: {
        format: "ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1",
        verifiedAt: "2027-01-01T00:00:00.000Z",
        overallStatus: "VERIFIED",
        bindingResults: [],
        dependencyClosureDigest: DIGEST_B,
        transitiveReferenceCount: 1,
        computedPackageDigest: DIGEST_A,
      },
    });
    mockPersistVerified.mockRejectedValue(
      new EmployeeReleaseRepositoryError("DRAFT_REVISION_CONFLICT")
    );

    const req = new NextRequest(
      `http://localhost/api/developer/employee-packages/${PKG_ID}/verify`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "emp-verify-rev-race",
        },
        body: JSON.stringify({ organizationId: ORG_ID }),
      }
    );

    const res = await verifyPackage(req, {
      params: Promise.resolve({ packageId: PKG_ID }),
    });
    expect(mockPersistVerified).toHaveBeenCalledWith(
      expect.objectContaining({
        packageId: PKG_ID,
        expectedDraftRevision: 2,
      })
    );
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("DRAFT_REVISION_CONFLICT");
  });

  it("rejects POST /issue when digest mismatches or state is not VERIFIED", async () => {
    mockGetPackageDetail.mockResolvedValue(samplePackageDetail("VERIFIED", DIGEST_A));

    const mismatchReq = new NextRequest(
      `http://localhost/api/developer/employee-packages/${PKG_ID}/issue`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "emp-issue-001",
        },
        body: JSON.stringify({
          organizationId: ORG_ID,
          expectedPackageDigest: DIGEST_B,
        }),
      }
    );
    const res1 = await issuePackage(mismatchReq, {
      params: Promise.resolve({ packageId: PKG_ID }),
    });
    expect(res1.status).toBe(409);
    expect((await res1.json()).code).toBe("DIGEST_MISMATCH");
    expect(mockIssuePackage).not.toHaveBeenCalled();
  });

  it("issues a VERIFIED package when expectedPackageDigest matches and re-verification passes", async () => {
    mockGetPackageDetail.mockResolvedValue(samplePackageDetail("VERIFIED", DIGEST_A));
    mockVerifyComposition.mockResolvedValue({
      ok: true,
      canonicalPayloadJson: '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
      packageDigest: DIGEST_A,
      computedClosure: { status: "SEALED", closureDigest: DIGEST_B, pinnedReferences: [] },
      allPinnedReferences: [],
      evidence: {
        format: "ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1",
        verifiedAt: "2027-01-01T00:04:00.000Z",
        overallStatus: "VERIFIED",
        bindingResults: [],
        dependencyClosureDigest: DIGEST_B,
        transitiveReferenceCount: 1,
        computedPackageDigest: DIGEST_A,
      },
    });
    mockIssuePackage.mockResolvedValue(samplePackageDetail("ISSUED", DIGEST_A));

    const req = new NextRequest(
      `http://localhost/api/developer/employee-packages/${PKG_ID}/issue`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "emp-issue-002",
        },
        body: JSON.stringify({
          organizationId: ORG_ID,
          expectedPackageDigest: DIGEST_A,
        }),
      }
    );
    const res = await issuePackage(req, {
      params: Promise.resolve({ packageId: PKG_ID }),
    });
    expect(res.status).toBe(200);
    expect((await res.json()).package.lifecycleState).toBe("ISSUED");
    expect(mockVerifyComposition).toHaveBeenCalledWith(
      expect.objectContaining({ enforceDeclaredClosureMatch: true })
    );
    expect(mockIssuePackage).toHaveBeenCalledTimes(1);
  });

  it("blocks POST /issue with 409 when stored canonical payload fails integrityCheck", async () => {
    mockGetPackageDetail.mockResolvedValue(
      samplePackageDetail("VERIFIED", DIGEST_A, 1, {
        integrityCheck: {
          status: "TAMPERED",
          expectedDigest: DIGEST_A,
          recomputedDigest: DIGEST_B,
        },
      })
    );

    const req = new NextRequest(
      `http://localhost/api/developer/employee-packages/${PKG_ID}/issue`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "emp-issue-tampered",
        },
        body: JSON.stringify({
          organizationId: ORG_ID,
          expectedPackageDigest: DIGEST_A,
        }),
      }
    );
    const res = await issuePackage(req, {
      params: Promise.resolve({ packageId: PKG_ID }),
    });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("DIGEST_MISMATCH");
    expect(mockVerifyComposition).not.toHaveBeenCalled();
    expect(mockIssuePackage).not.toHaveBeenCalled();
  });

  it("blocks POST /issue with 422 when component or trust anchor re-verification fails", async () => {
    mockGetPackageDetail.mockResolvedValue(samplePackageDetail("VERIFIED", DIGEST_A));
    mockVerifyComposition.mockResolvedValue({
      ok: false,
      code: "COMPONENT_VERIFICATION_FAILED",
      message: "Component was revoked after verification",
      evidence: {
        format: "ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1",
        verifiedAt: "2027-01-01T00:04:00.000Z",
        overallStatus: "FAILED",
        bindingResults: [
          {
            slotKey: "primary-agent",
            referenceKey: "k1",
            pinnedDigest: DIGEST_A,
            status: "UNRESOLVABLE_REFERENCE",
            reasonCode: "STATE_NOT_RESOLVABLE",
            message: "Release lifecycle state 'REVOKED' is not allowed",
          },
        ],
        dependencyClosureDigest: null,
        transitiveReferenceCount: 0,
        computedPackageDigest: null,
      },
    });

    const req = new NextRequest(
      `http://localhost/api/developer/employee-packages/${PKG_ID}/issue`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "emp-issue-revoked",
        },
        body: JSON.stringify({
          organizationId: ORG_ID,
          expectedPackageDigest: DIGEST_A,
        }),
      }
    );
    const res = await issuePackage(req, {
      params: Promise.resolve({ packageId: PKG_ID }),
    });
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.evidence.bindingResults[0].reasonCode).toBe("STATE_NOT_RESOLVABLE");
    expect(mockIssuePackage).not.toHaveBeenCalled();
  });

  it("passes organizationId when listing published components", async () => {
    mockListPublishedComponents.mockResolvedValue([]);
    const res = await getPublishedComponents(
      new NextRequest(
        `http://localhost/api/developer/published-components?organizationId=${ORG_ID}`
      )
    );
    expect(res.status).toBe(200);
    expect(mockListPublishedComponents).toHaveBeenCalledWith(AUTH_UID, ORG_ID);
  });

  it("maps atomic DB R2 anchor revocation and PRIVATE_ORG denial cleanly", async () => {
    mockGetPackageDetail.mockResolvedValue(samplePackageDetail("VERIFIED", DIGEST_A));
    mockVerifyComposition.mockResolvedValue({
      ok: true,
      canonicalPayloadJson: '{"payloadFormat":"ZOON_EMPLOYEE_RELEASE_PACKAGE_V1"}',
      packageDigest: DIGEST_A,
      computedClosure: { status: "SEALED", closureDigest: DIGEST_B, pinnedReferences: [] },
      allPinnedReferences: [],
      evidence: {
        format: "ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1",
        verifiedAt: "2027-01-01T00:04:00.000Z",
        overallStatus: "VERIFIED",
        bindingResults: [],
        dependencyClosureDigest: DIGEST_B,
        transitiveReferenceCount: 1,
        computedPackageDigest: DIGEST_A,
      },
    });
    mockIssuePackage.mockRejectedValueOnce(
      new EmployeeReleaseRepositoryError("COMPONENT_SIGNATURE_OR_ANCHOR_INVALID")
    );
    const res1 = await issuePackage(
      new NextRequest(
        `http://localhost/api/developer/employee-packages/${PKG_ID}/issue`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": "emp-issue-anchor-race",
          },
          body: JSON.stringify({
            organizationId: ORG_ID,
            expectedPackageDigest: DIGEST_A,
          }),
        }
      ),
      { params: Promise.resolve({ packageId: PKG_ID }) }
    );
    expect(res1.status).toBe(422);
    expect((await res1.json()).code).toBe("COMPONENT_SIGNATURE_OR_ANCHOR_INVALID");

    mockIssuePackage.mockRejectedValueOnce(
      new EmployeeReleaseRepositoryError("COMPONENT_PRIVATE_ORG_ACCESS_DENIED")
    );
    const res2 = await issuePackage(
      new NextRequest(
        `http://localhost/api/developer/employee-packages/${PKG_ID}/issue`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": "emp-issue-private-org",
          },
          body: JSON.stringify({
            organizationId: ORG_ID,
            expectedPackageDigest: DIGEST_A,
          }),
        }
      ),
      { params: Promise.resolve({ packageId: PKG_ID }) }
    );
    expect(res2.status).toBe(403);
    expect((await res2.json()).code).toBe("COMPONENT_PRIVATE_ORG_ACCESS_DENIED");
  });

  it("enforces exact ORGANIZATION permission per endpoint (P5-R3-A / F1)", async () => {
    mockListPublishedComponents.mockResolvedValue([]);
    await getPublishedComponents(
      new NextRequest(
        `http://localhost/api/developer/published-components?organizationId=${ORG_ID}`
      )
    );
    expect(mockResolveDeveloperEmployeeSession).toHaveBeenLastCalledWith(
      expect.anything(),
      ORG_ID,
      "developer.components.resolve"
    );

    mockListPackages.mockResolvedValue([]);
    await listPackages(
      new NextRequest(
        `http://localhost/api/developer/employee-packages?organizationId=${ORG_ID}`
      )
    );
    expect(mockResolveDeveloperEmployeeSession).toHaveBeenLastCalledWith(
      expect.anything(),
      ORG_ID,
      "developer.employees.read"
    );

    mockCreateDraft.mockResolvedValue(samplePackageDetail("DRAFT"));
    await createPackage(
      new NextRequest("http://localhost/api/developer/employee-packages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "perm-check-create",
        },
        body: JSON.stringify(validDraftBody()),
      })
    );
    expect(mockResolveDeveloperEmployeeSession).toHaveBeenLastCalledWith(
      expect.anything(),
      ORG_ID,
      "developer.employees.manage"
    );

    mockGetPackageDetail.mockResolvedValue(samplePackageDetail("DRAFT"));
    await getPackage(
      new NextRequest(
        `http://localhost/api/developer/employee-packages/${PKG_ID}?organizationId=${ORG_ID}`
      ),
      { params: Promise.resolve({ packageId: PKG_ID }) }
    );
    expect(mockResolveDeveloperEmployeeSession).toHaveBeenLastCalledWith(
      expect.anything(),
      ORG_ID,
      "developer.employees.read"
    );

    mockUpdateDraft.mockResolvedValue(samplePackageDetail("DRAFT"));
    const body = validDraftBody();
    await patchPackage(
      new NextRequest(
        `http://localhost/api/developer/employee-packages/${PKG_ID}`,
        {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            "idempotency-key": "perm-check-patch",
          },
          body: JSON.stringify({
            organizationId: ORG_ID,
            employeeProfile: body.employeeProfile,
            componentBindings: body.componentBindings,
            compatibility: body.compatibility,
          }),
        }
      ),
      { params: Promise.resolve({ packageId: PKG_ID }) }
    );
    expect(mockResolveDeveloperEmployeeSession).toHaveBeenLastCalledWith(
      expect.anything(),
      ORG_ID,
      "developer.employees.manage"
    );

    mockVerifyComposition.mockResolvedValue({
      ok: false,
      code: "COMPONENT_VERIFICATION_FAILED",
      message: "fail",
      evidence: {
        format: "ZOON_EMPLOYEE_RELEASE_VERIFICATION_V1",
        verifiedAt: "2027-01-01T00:00:00.000Z",
        overallStatus: "FAILED",
        bindingResults: [],
        dependencyClosureDigest: null,
        transitiveReferenceCount: 0,
        computedPackageDigest: null,
      },
    });
    await verifyPackage(
      new NextRequest(
        `http://localhost/api/developer/employee-packages/${PKG_ID}/verify`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": "perm-check-verify",
          },
          body: JSON.stringify({ organizationId: ORG_ID }),
        }
      ),
      { params: Promise.resolve({ packageId: PKG_ID }) }
    );
    expect(mockResolveDeveloperEmployeeSession).toHaveBeenLastCalledWith(
      expect.anything(),
      ORG_ID,
      "developer.employees.verify"
    );

    mockGetPackageDetail.mockResolvedValue(samplePackageDetail("VERIFIED", DIGEST_A));
    await issuePackage(
      new NextRequest(
        `http://localhost/api/developer/employee-packages/${PKG_ID}/issue`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": "perm-check-issue",
          },
          body: JSON.stringify({
            organizationId: ORG_ID,
            expectedPackageDigest: DIGEST_A,
          }),
        }
      ),
      { params: Promise.resolve({ packageId: PKG_ID }) }
    );
    expect(mockResolveDeveloperEmployeeSession).toHaveBeenLastCalledWith(
      expect.anything(),
      ORG_ID,
      "developer.employees.issue"
    );
  });

  it("rejects cross-employee or mismatched previousPackageId lineage with 409 LINEAGE_MISMATCH (P5-R3-B / F9)", async () => {
    mockCreateDraft.mockRejectedValueOnce(
      new EmployeeReleaseRepositoryError("LINEAGE_MISMATCH")
    );

    const req = new NextRequest("http://localhost/api/developer/employee-packages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "r3b-lineage-mismatch",
      },
      body: JSON.stringify(
        validDraftBody({
          employeeKey: "different-employee",
          version: "2.0.0",
          previousPackageId: PKG_ID,
          previousPackageVersion: "1.0.0",
        })
      ),
    });

    const res = await createPackage(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("LINEAGE_MISMATCH");
  });

  it("returns 404 when previousPackageId belongs to another organization (P5-R3-B / F9)", async () => {
    mockCreateDraft.mockRejectedValueOnce(
      new EmployeeReleaseRepositoryError(
        "NOT_FOUND",
        "PREVIOUS_EMPLOYEE_PACKAGE_NOT_FOUND"
      )
    );

    const req = new NextRequest("http://localhost/api/developer/employee-packages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "r3b-lineage-cross-org",
      },
      body: JSON.stringify(
        validDraftBody({
          version: "2.0.0",
          previousPackageId: PKG_ID,
          previousPackageVersion: "1.0.0",
        })
      ),
    });

    const res = await createPackage(req);
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe("NOT_FOUND");
  });
});
