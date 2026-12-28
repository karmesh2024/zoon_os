jest.mock("server-only", () => ({}));

const mockRequirePlatformPermission = jest.fn();
const mockListPlatformOrganizationMembers = jest.fn();

jest.mock("@/lib/auth/require-platform-permission", () => ({
  requirePlatformPermission: (...args: unknown[]) =>
    mockRequirePlatformPermission(...args),
}));

jest.mock("@/lib/platform/platform-organization-members-repository", () => ({
  listPlatformOrganizationMembers: (...args: unknown[]) =>
    mockListPlatformOrganizationMembers(...args),
}));

import { NextRequest } from "next/server";
import * as membersRoute from "@/app/api/platform/organizations/[organizationId]/members/route";

const ORG_ID = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";
const MEMBERSHIP_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "da8c38a6-cd00-4c50-bb9f-7036351ab0f0";
const AUTH_SUBJECT = "4c47968d-8a55-4a75-81db-6e460da724d4";

function makeRequest(organizationId: string, query = "", headers: Record<string, string> = {}) {
  return new NextRequest(
    `http://localhost:3000/api/platform/organizations/${organizationId}/members${query}`,
    { headers }
  );
}

describe("GET /api/platform/organizations/[organizationId]/members", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRequirePlatformPermission.mockResolvedValue({
      ok: true,
      principal: { userId: USER_ID, permissions: [] },
      verifiedAuthUserId: AUTH_SUBJECT,
    });
  });

  it("exports GET only (no mutation handlers in B3-1)", () => {
    expect(typeof membersRoute.GET).toBe("function");
    expect("POST" in membersRoute).toBe(false);
    expect("PATCH" in membersRoute).toBe(false);
    expect("PUT" in membersRoute).toBe(false);
    expect("DELETE" in membersRoute).toBe(false);
  });

  it.each([
    ["AUTH_REQUIRED", 401],
    ["PLATFORM_PERMISSION_REQUIRED", 403],
    ["PLATFORM_AUTHORITY_UNAVAILABLE", 503],
  ])("fails closed with %s (%d) before reading memberships", async (code, status) => {
    mockRequirePlatformPermission.mockResolvedValue({ ok: false, status, code });
    const request = makeRequest(ORG_ID);

    const response = await membersRoute.GET(request, {
      params: Promise.resolve({ organizationId: ORG_ID }),
    });

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: code, code });
    expect(mockRequirePlatformPermission).toHaveBeenCalledWith(
      request,
      "platform.organizations.read"
    );
    expect(mockListPlatformOrganizationMembers).not.toHaveBeenCalled();
  });

  it("rejects malformed organization IDs and cursors with 400", async () => {
    const badOrgResponse = await membersRoute.GET(makeRequest("not-a-uuid"), {
      params: Promise.resolve({ organizationId: "not-a-uuid" }),
    });
    expect(badOrgResponse.status).toBe(400);
    expect(await badOrgResponse.json()).toEqual({
      error: "INVALID_ORGANIZATION_ID",
      code: "INVALID_ORGANIZATION_ID",
    });

    const badCursorResponse = await membersRoute.GET(
      makeRequest(ORG_ID, "?cursor=invalid"),
      { params: Promise.resolve({ organizationId: ORG_ID }) }
    );
    expect(badCursorResponse.status).toBe(400);
    expect(await badCursorResponse.json()).toEqual({
      error: "INVALID_MEMBER_CURSOR",
      code: "INVALID_MEMBER_CURSOR",
    });

    expect(mockListPlatformOrganizationMembers).not.toHaveBeenCalled();
  });

  it("returns 404 when the organization is missing or RLS-filtered", async () => {
    mockListPlatformOrganizationMembers.mockResolvedValue(null);

    const response = await membersRoute.GET(makeRequest(ORG_ID), {
      params: Promise.resolve({ organizationId: ORG_ID }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "ORGANIZATION_NOT_FOUND",
      code: "ORGANIZATION_NOT_FOUND",
    });
  });

  it("returns the safe member projection without email or auth_user_id", async () => {
    mockListPlatformOrganizationMembers.mockResolvedValue({
      organizationId: ORG_ID,
      members: [
        {
          membershipId: MEMBERSHIP_ID,
          userId: USER_ID,
          displayName: null,
          status: "ACTIVE",
          isPrimaryOwner: true,
          joinedAt: "2026-12-27T13:23:02.202Z",
          endedAt: null,
          roles: [
            {
              roleKey: "DEVELOPER_OWNER",
              name: "Developer Owner",
              isSystem: true,
              assignedAt: "2026-12-27T13:23:02.202Z",
            },
          ],
        },
      ],
      nextCursor: null,
    });

    const response = await membersRoute.GET(makeRequest(ORG_ID), {
      params: Promise.resolve({ organizationId: ORG_ID }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({
      organization_id: ORG_ID,
      members: [
        {
          membership_id: MEMBERSHIP_ID,
          user_id: USER_ID,
          display_name: null,
          status: "ACTIVE",
          is_primary_owner: true,
          joined_at: "2026-12-27T13:23:02.202Z",
          ended_at: null,
          roles: [
            {
              role_key: "DEVELOPER_OWNER",
              name: "Developer Owner",
              is_system: true,
              assigned_at: "2026-12-27T13:23:02.202Z",
            },
          ],
        },
      ],
      next_cursor: null,
    });
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("email");
    expect(serialized).not.toContain("auth_user_id");
    expect(serialized).not.toContain("assigned_by");
    expect(serialized).not.toContain(AUTH_SUBJECT);
    expect(mockListPlatformOrganizationMembers).toHaveBeenCalledWith(
      AUTH_SUBJECT,
      ORG_ID,
      null
    );
  });

  it("ignores client-supplied auth user IDs and passes only the server-verified subject", async () => {
    mockListPlatformOrganizationMembers.mockResolvedValue({
      organizationId: ORG_ID,
      members: [],
      nextCursor: null,
    });

    const response = await membersRoute.GET(
      makeRequest(
        ORG_ID,
        "?authUserId=99999999-9999-4999-8999-999999999999&user_id=99999999-9999-4999-8999-999999999999",
        {
          "x-auth-user-id": "99999999-9999-4999-8999-999999999999",
          "x-user-id": "99999999-9999-4999-8999-999999999999",
        }
      ),
      { params: Promise.resolve({ organizationId: ORG_ID }) }
    );

    expect(response.status).toBe(200);
    expect(mockListPlatformOrganizationMembers).toHaveBeenCalledWith(
      AUTH_SUBJECT,
      ORG_ID,
      null
    );
  });

  it("returns a safe 503 when the member reader fails", async () => {
    mockListPlatformOrganizationMembers.mockRejectedValue(
      new Error("ZOON_ORG_READER_DATABASE_NOT_CONFIGURED")
    );

    const response = await membersRoute.GET(makeRequest(ORG_ID), {
      params: Promise.resolve({ organizationId: ORG_ID }),
    });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "PLATFORM_ORGANIZATION_MEMBERS_UNAVAILABLE",
      code: "PLATFORM_ORGANIZATION_MEMBERS_UNAVAILABLE",
    });
  });
});
