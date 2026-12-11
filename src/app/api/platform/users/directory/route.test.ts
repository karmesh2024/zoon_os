jest.mock("server-only", () => ({}));

const mockRequirePlatformPermissions = jest.fn();
const mockListPlatformDirectoryUsers = jest.fn();

jest.mock("@/lib/auth/require-platform-permission", () => ({
  requirePlatformPermissions: (...args: unknown[]) =>
    mockRequirePlatformPermissions(...args),
}));

jest.mock("@/lib/platform/platform-user-directory-repository", () => ({
  listPlatformDirectoryUsers: (...args: unknown[]) =>
    mockListPlatformDirectoryUsers(...args),
}));

import { NextRequest } from "next/server";
import { GET } from "@/app/api/platform/users/directory/route";

describe("GET /api/platform/users/directory", () => {
  beforeEach(() => jest.clearAllMocks());

  function createRequest(query = "") {
    return new NextRequest(
      `http://localhost:3000/api/platform/users/directory${query}`
    );
  }

  it.each([
    ["missing platform.organizations.manage", "PLATFORM_PERMISSION_REQUIRED", 403],
    ["missing platform.users.read", "PLATFORM_PERMISSION_REQUIRED", 403],
    ["missing authenticated session", "AUTH_REQUIRED", 401],
    ["canonical identity unavailable", "PLATFORM_AUTHORITY_UNAVAILABLE", 503],
  ])("returns %s without accessing directory data", async (_case, code, status) => {
    mockRequirePlatformPermissions.mockResolvedValue({ ok: false, status, code });
    const request = createRequest();

    const response = await GET(request);

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: code, code });
    expect(mockRequirePlatformPermissions).toHaveBeenCalledWith(request, [
      "platform.organizations.manage",
      "platform.users.read",
    ]);
    expect(mockListPlatformDirectoryUsers).not.toHaveBeenCalled();
  });

  it("rejects an invalid keyset cursor before querying", async () => {
    mockRequirePlatformPermissions.mockResolvedValue({
      ok: true,
      principal: { userId: "canonical-user", permissions: [] },
      verifiedAuthUserId: "4c47968d-8a55-4a75-81db-6e460da724d4",
    });

    const response = await GET(createRequest("?cursor=not-a-uuid"));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "INVALID_DIRECTORY_CURSOR",
      code: "INVALID_DIRECTORY_CURSOR",
    });
    expect(mockListPlatformDirectoryUsers).not.toHaveBeenCalled();
  });

  it("returns only the allowlisted directory projection and the next cursor", async () => {
    const verifiedAuthUserId = "4c47968d-8a55-4a75-81db-6e460da724d4";
    const cursor = "6c47968d-8a55-4a75-81db-6e460da724d4";
    mockRequirePlatformPermissions.mockResolvedValue({
      ok: true,
      principal: { userId: "canonical-user", permissions: [] },
      verifiedAuthUserId,
    });
    mockListPlatformDirectoryUsers.mockResolvedValue({
      users: [{
        userId: "7c47968d-8a55-4a75-81db-6e460da724d4",
        status: "ACTIVE",
        displayName: "Platform User",
      }],
      nextCursor: "7c47968d-8a55-4a75-81db-6e460da724d4",
    });

    const response = await GET(createRequest(`?cursor=${cursor}`));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      users: [{
        user_id: "7c47968d-8a55-4a75-81db-6e460da724d4",
        status: "ACTIVE",
        display_name: "Platform User",
      }],
      next_cursor: "7c47968d-8a55-4a75-81db-6e460da724d4",
    });
    expect(mockListPlatformDirectoryUsers).toHaveBeenCalledWith(
      verifiedAuthUserId,
      cursor
    );
    const body = JSON.stringify(await (async () => ({
      verifiedAuthUserId,
      response: await response.clone().json(),
    }))());
    expect(body).not.toContain("email");
    expect(body).not.toContain("auth_user_id");
  });

  it("returns a safe 503 when the dedicated database principal is unavailable", async () => {
    mockRequirePlatformPermissions.mockResolvedValue({
      ok: true,
      principal: { userId: "canonical-user", permissions: [] },
      verifiedAuthUserId: "4c47968d-8a55-4a75-81db-6e460da724d4",
    });
    mockListPlatformDirectoryUsers.mockRejectedValue(
      new Error("ZOON_ORG_DIRECTORY_DATABASE_NOT_CONFIGURED")
    );

    const response = await GET(createRequest());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "PLATFORM_USER_DIRECTORY_UNAVAILABLE",
      code: "PLATFORM_USER_DIRECTORY_UNAVAILABLE",
    });
  });
});
