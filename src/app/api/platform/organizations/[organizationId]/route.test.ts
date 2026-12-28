jest.mock("server-only", () => ({}));

const mockRequirePlatformPermission = jest.fn();
const mockGetPlatformOrganizationDetails = jest.fn();

jest.mock("@/lib/auth/require-platform-permission", () => ({
  requirePlatformPermission: (...args: unknown[]) =>
    mockRequirePlatformPermission(...args),
}));

jest.mock("@/lib/platform/platform-organization-registry-repository", () => ({
  getPlatformOrganizationDetails: (...args: unknown[]) =>
    mockGetPlatformOrganizationDetails(...args),
}));

import { NextRequest } from "next/server";
import { GET } from "@/app/api/platform/organizations/[organizationId]/route";

const ORG_ID = "2e3a4b5c-6d7e-4890-8123-456789abcdef";
const AUTH_SUBJECT = "10000000-0000-4000-8000-000000000001";

function makeRequest(organizationId: string) {
  return new NextRequest(
    `http://localhost:3000/api/platform/organizations/${organizationId}`
  );
}

describe("GET /api/platform/organizations/[organizationId]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRequirePlatformPermission.mockResolvedValue({
      ok: true,
      principal: { userId: "canonical-platform-user", permissions: [] },
      verifiedAuthUserId: AUTH_SUBJECT,
    });
  });

  it.each([
    ["AUTH_REQUIRED", 401],
    ["PLATFORM_PERMISSION_REQUIRED", 403],
    ["PLATFORM_AUTHORITY_UNAVAILABLE", 503],
  ])("fails closed with %s (%d) before reading details", async (code, status) => {
    mockRequirePlatformPermission.mockResolvedValue({ ok: false, status, code });
    const request = makeRequest(ORG_ID);

    const response = await GET(request, {
      params: Promise.resolve({ organizationId: ORG_ID }),
    });

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: code, code });
    expect(mockRequirePlatformPermission).toHaveBeenCalledWith(
      request,
      "platform.organizations.read"
    );
    expect(mockGetPlatformOrganizationDetails).not.toHaveBeenCalled();
  });

  it("rejects malformed organization IDs with 400", async () => {
    const response = await GET(makeRequest("not-a-uuid"), {
      params: Promise.resolve({ organizationId: "not-a-uuid" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "INVALID_ORGANIZATION_ID",
      code: "INVALID_ORGANIZATION_ID",
    });
    expect(mockGetPlatformOrganizationDetails).not.toHaveBeenCalled();
  });

  it("returns 404 when the organization is missing or excluded by RLS scope", async () => {
    mockGetPlatformOrganizationDetails.mockResolvedValue(null);

    const response = await GET(makeRequest(ORG_ID), {
      params: Promise.resolve({ organizationId: ORG_ID }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "ORGANIZATION_NOT_FOUND",
      code: "ORGANIZATION_NOT_FOUND",
    });
  });

  it("returns the safe detail projection with organization-scoped roles", async () => {
    mockGetPlatformOrganizationDetails.mockResolvedValue({
      organizationId: ORG_ID,
      slug: "mamdouh-ghanem",
      name: "ممدوح غانم",
      organizationType: "FREELANCER",
      status: "ACTIVE",
      primaryOwnerUserId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
      primaryOwnerDisplayName: "Mamdouh Ghanem",
      activeMembershipCount: 1,
      createdAt: "2026-12-27T10:00:00.000Z",
      updatedAt: "2026-12-27T10:00:00.000Z",
      roles: [
        {
          roleKey: "FREELANCER_OWNER",
          name: "Freelancer Owner",
          isSystem: true,
          permissions: ["developer.organization.manage"],
        },
      ],
    });

    const response = await GET(makeRequest(ORG_ID), {
      params: Promise.resolve({ organizationId: ORG_ID }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({
      organization_id: ORG_ID,
      slug: "mamdouh-ghanem",
      name: "ممدوح غانم",
      organization_type: "FREELANCER",
      status: "ACTIVE",
      primary_owner_user_id: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
      primary_owner_display_name: "Mamdouh Ghanem",
      active_membership_count: 1,
      created_at: "2026-12-27T10:00:00.000Z",
      updated_at: "2026-12-27T10:00:00.000Z",
      roles: [
        {
          role_key: "FREELANCER_OWNER",
          name: "Freelancer Owner",
          is_system: true,
          permissions: ["developer.organization.manage"],
        },
      ],
    });
    expect(JSON.stringify(body)).not.toContain("auth_user_id");
    expect(JSON.stringify(body)).not.toContain("email");
    expect(mockGetPlatformOrganizationDetails).toHaveBeenCalledWith(
      AUTH_SUBJECT,
      ORG_ID
    );
  });

  it("ignores client-supplied auth user IDs when reading organization details", async () => {
    mockGetPlatformOrganizationDetails.mockResolvedValue(null);
    const request = new NextRequest(
      `http://localhost:3000/api/platform/organizations/${ORG_ID}?authUserId=99999999-9999-4999-8999-999999999999&user_id=99999999-9999-4999-8999-999999999999`,
      {
        headers: {
          "x-auth-user-id": "99999999-9999-4999-8999-999999999999",
          "x-user-id": "99999999-9999-4999-8999-999999999999",
        },
      }
    );

    const response = await GET(request, {
      params: Promise.resolve({ organizationId: ORG_ID }),
    });

    expect(response.status).toBe(404);
    expect(mockRequirePlatformPermission).toHaveBeenCalledWith(
      request,
      "platform.organizations.read"
    );
    expect(mockGetPlatformOrganizationDetails).toHaveBeenCalledTimes(1);
    expect(mockGetPlatformOrganizationDetails).toHaveBeenCalledWith(
      AUTH_SUBJECT,
      ORG_ID
    );
  });

  it("returns a safe 503 when the dedicated reader principal is unavailable", async () => {
    mockGetPlatformOrganizationDetails.mockRejectedValue(
      new Error("ZOON_ORG_READER_DATABASE_NOT_CONFIGURED")
    );

    const response = await GET(makeRequest(ORG_ID), {
      params: Promise.resolve({ organizationId: ORG_ID }),
    });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "PLATFORM_ORGANIZATION_REGISTRY_UNAVAILABLE",
      code: "PLATFORM_ORGANIZATION_REGISTRY_UNAVAILABLE",
    });
  });
});
