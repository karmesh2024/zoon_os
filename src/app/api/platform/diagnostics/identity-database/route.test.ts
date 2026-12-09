jest.mock("@/lib/auth/require-platform-permission", () => ({
  requirePlatformPermission: jest.fn(),
}));

jest.mock("@/lib/auth/zoon-identity-repository", () => ({
  getZoonIdentityDatabaseRuntimeDiagnostics: jest.fn(),
}));

import { NextRequest } from "next/server";
import { requirePlatformPermission } from "@/lib/auth/require-platform-permission";
import { getZoonIdentityDatabaseRuntimeDiagnostics } from "@/lib/auth/zoon-identity-repository";
import { GET } from "@/app/api/platform/diagnostics/identity-database/route";

const mockRequirePermission =
  requirePlatformPermission as jest.MockedFunction<typeof requirePlatformPermission>;
const mockDiagnostics =
  getZoonIdentityDatabaseRuntimeDiagnostics as jest.MockedFunction<
    typeof getZoonIdentityDatabaseRuntimeDiagnostics
  >;

describe("GET /api/platform/diagnostics/identity-database", () => {
  const request = new NextRequest(
    "http://localhost:3000/api/platform/diagnostics/identity-database"
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("requires platform.security.manage before reading connection metadata", async () => {
    mockRequirePermission.mockResolvedValue({
      ok: false,
      status: 403,
      code: "PLATFORM_PERMISSION_REQUIRED",
    });

    const response = await GET(request);

    expect(response.status).toBe(403);
    expect(mockRequirePermission).toHaveBeenCalledWith(
      request,
      "platform.security.manage"
    );
    expect(mockDiagnostics).not.toHaveBeenCalled();
  });

  it("returns only non-secret runtime diagnostics to an authorized operator", async () => {
    mockRequirePermission.mockResolvedValue({
      ok: true,
      principal: {
        userId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
        platformRoles: ["PLATFORM_OWNER"],
        permissions: [
          { key: "platform.security.manage", scope: "PLATFORM" },
        ],
      },
    });
    mockDiagnostics.mockResolvedValue({
      currentUser: "zoon_identity_app",
      sessionUser: "zoon_identity_app",
      applicationName: "zoon-identity-reader",
      currentRoleCanLogin: true,
      currentRoleBypassRls: false,
      hasReaderMembership: true,
      readerMembershipAdminOption: false,
      hasAnyColumnSelectAccess: {
        "identity.auth_identities": true,
        "identity.users": true,
        "identity.platform_role_assignments": true,
        "identity.platform_roles": true,
        "identity.platform_role_permissions": true,
        "identity.permission_catalog": true,
      },
    });

    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.diagnostics.currentUser).toBe("zoon_identity_app");
    expect(body.diagnostics.currentRoleBypassRls).toBe(false);
    expect(body.diagnostics.readerMembershipAdminOption).toBe(false);
    expect(JSON.stringify(body)).not.toMatch(/postgresql:\/\/|password|secret|service_role/i);
  });

  it("fails closed when the identity database diagnostics are unavailable", async () => {
    mockRequirePermission.mockResolvedValue({
      ok: true,
      principal: {
        userId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
        platformRoles: ["PLATFORM_OWNER"],
        permissions: [
          { key: "platform.security.manage", scope: "PLATFORM" },
        ],
      },
    });
    mockDiagnostics.mockRejectedValue(new Error("connection failed"));

    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({
      success: false,
      error: "ZOON_IDENTITY_RUNTIME_DIAGNOSTICS_UNAVAILABLE",
      errorName: "Error",
    });
  });
});
