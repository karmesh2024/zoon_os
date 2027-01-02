jest.mock("server-only", () => ({}));

const mockGetCurrentUserId = jest.fn();
const mockResolveDeveloperOrgPrincipal = jest.fn();

jest.mock("@/lib/auth/get-current-user", () => ({
  getCurrentUserId: (...args: unknown[]) => mockGetCurrentUserId(...args),
}));

jest.mock("@/lib/developer/employee-release-repository", () => {
  const actual = jest.requireActual("@/lib/developer/employee-release-repository");
  return {
    ...actual,
    resolveDeveloperOrgPrincipal: (...args: unknown[]) =>
      mockResolveDeveloperOrgPrincipal(...args),
  };
});

import { NextRequest } from "next/server";
import { resolveDeveloperEmployeeSession } from "./employee-release-auth";
import { EmployeeReleaseRepositoryError } from "./employee-release-repository";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const AUTH_UID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";
const MEMBERSHIP_ID = "44444444-4444-4444-8444-444444444444";

describe("resolveDeveloperEmployeeSession (P5-R3-A / F1)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetCurrentUserId.mockResolvedValue(AUTH_UID);
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetCurrentUserId.mockResolvedValue(null);
    const res = await resolveDeveloperEmployeeSession(
      new NextRequest("http://localhost/api/developer/employee-packages"),
      ORG_ID,
      "developer.employees.read"
    );
    expect(res).toEqual({ ok: false, status: 401, code: "AUTH_REQUIRED" });
    expect(mockResolveDeveloperOrgPrincipal).not.toHaveBeenCalled();
  });

  it("returns 400 when organizationId is missing or invalid", async () => {
    const r1 = await resolveDeveloperEmployeeSession(
      new NextRequest("http://localhost/api/developer/employee-packages"),
      null,
      "developer.employees.read"
    );
    expect(r1).toEqual({ ok: false, status: 400, code: "ORGANIZATION_ID_REQUIRED" });

    const r2 = await resolveDeveloperEmployeeSession(
      new NextRequest("http://localhost/api/developer/employee-packages"),
      "not-a-uuid",
      "developer.employees.read"
    );
    expect(r2).toEqual({ ok: false, status: 400, code: "INVALID_ORGANIZATION_ID" });
  });

  it("returns 403 ORGANIZATION_MEMBERSHIP_REQUIRED when actor has no active membership (even if platform operator)", async () => {
    mockResolveDeveloperOrgPrincipal.mockResolvedValue({
      authorized: false,
      userId: USER_ID,
      reason: "ORGANIZATION_MEMBERSHIP_REQUIRED",
    });

    const res = await resolveDeveloperEmployeeSession(
      new NextRequest("http://localhost/api/developer/employee-packages"),
      ORG_ID,
      "developer.employees.read"
    );
    expect(res).toEqual({
      ok: false,
      status: 403,
      code: "ORGANIZATION_MEMBERSHIP_REQUIRED",
    });
  });

  it("returns 403 CANONICAL_IDENTITY_REQUIRED when DB rejects actor identity", async () => {
    mockResolveDeveloperOrgPrincipal.mockRejectedValue(
      new EmployeeReleaseRepositoryError("AUTHORIZATION_DENIED")
    );
    const res = await resolveDeveloperEmployeeSession(
      new NextRequest("http://localhost/api/developer/employee-packages"),
      ORG_ID,
      "developer.employees.read"
    );
    expect(res).toEqual({
      ok: false,
      status: 403,
      code: "CANONICAL_IDENTITY_REQUIRED",
    });
  });

  it("returns 403 PERMISSION_DENIED when member lacks the required permission", async () => {
    mockResolveDeveloperOrgPrincipal.mockResolvedValue({
      authorized: true,
      userId: USER_ID,
      organizationId: ORG_ID,
      membershipId: MEMBERSHIP_ID,
      roleKeys: ["DEVELOPER_AUDITOR"],
      permissions: ["developer.components.resolve", "developer.employees.read"],
    });

    const res = await resolveDeveloperEmployeeSession(
      new NextRequest("http://localhost/api/developer/employee-packages"),
      ORG_ID,
      "developer.employees.issue"
    );
    expect(res).toEqual({
      ok: false,
      status: 403,
      code: "PERMISSION_DENIED",
    });
  });

  it("builds resolverContext strictly with ORGANIZATION permissions and isPlatformOperator=false", async () => {
    mockResolveDeveloperOrgPrincipal.mockResolvedValue({
      authorized: true,
      userId: USER_ID,
      organizationId: ORG_ID,
      membershipId: MEMBERSHIP_ID,
      roleKeys: ["DEVELOPER_PUBLISHER"],
      permissions: [
        "developer.components.resolve",
        "developer.employees.read",
        "developer.employees.verify",
        "developer.employees.issue",
      ],
    });

    const res = await resolveDeveloperEmployeeSession(
      new NextRequest("http://localhost/api/developer/employee-packages"),
      ORG_ID,
      "developer.employees.issue"
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.organizationId).toBe(ORG_ID);
      expect(res.resolverContext.principal.actorUserId).toBe(USER_ID);
      expect(res.resolverContext.principal.organizationId).toBe(ORG_ID);
      expect(res.resolverContext.principal.isPlatformOperator).toBe(false);
      expect(res.resolverContext.principal.permissions).toEqual([
        "developer.components.resolve",
        "developer.employees.read",
        "developer.employees.verify",
        "developer.employees.issue",
      ]);
    }
  });

  it("returns 503 when authority repository is unavailable", async () => {
    mockResolveDeveloperOrgPrincipal.mockRejectedValue(
      new EmployeeReleaseRepositoryError("DATABASE_NOT_CONFIGURED")
    );
    const res = await resolveDeveloperEmployeeSession(
      new NextRequest("http://localhost/api/developer/employee-packages"),
      ORG_ID,
      "developer.employees.read"
    );
    expect(res).toEqual({
      ok: false,
      status: 503,
      code: "DEVELOPER_AUTHORITY_UNAVAILABLE",
    });
  });
});
