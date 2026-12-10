jest.mock("server-only", () => ({}));

const mockRequirePlatformPermissions = jest.fn();

jest.mock("@/lib/auth/require-platform-permission", () => ({
  requirePlatformPermissions: (...args: unknown[]) =>
    mockRequirePlatformPermissions(...args),
}));

import { NextRequest } from "next/server";
import { GET } from "@/app/api/platform/users/directory/route";

describe("GET /api/platform/users/directory", () => {
  beforeEach(() => jest.clearAllMocks());

  function createRequest() {
    return new NextRequest(
      "http://localhost:3000/api/platform/users/directory"
    );
  }

  it.each([
    ["missing platform.organizations.manage", "PLATFORM_PERMISSION_REQUIRED"],
    ["missing platform.users.read", "PLATFORM_PERMISSION_REQUIRED"],
    ["missing authenticated session", "AUTH_REQUIRED"],
    ["canonical identity unavailable", "PLATFORM_AUTHORITY_UNAVAILABLE"],
  ])("returns %s without accessing directory data", async (_case, code) => {
    const status =
      code === "AUTH_REQUIRED" ? 401 : code === "PLATFORM_AUTHORITY_UNAVAILABLE" ? 503 : 403;
    mockRequirePlatformPermissions.mockResolvedValue({
      ok: false,
      status,
      code,
    });
    const request = createRequest();

    const response = await GET(request);

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: code, code });
    expect(mockRequirePlatformPermissions).toHaveBeenCalledTimes(1);
    expect(mockRequirePlatformPermissions).toHaveBeenCalledWith(request, [
      "platform.organizations.manage",
      "platform.users.read",
    ]);
  });

  it("fails closed when the dedicated read-only directory authority is unavailable", async () => {
    mockRequirePlatformPermissions.mockResolvedValue({
      ok: true,
      principal: { userId: "canonical-user", permissions: [] },
      verifiedAuthUserId: "4c47968d-8a55-4a75-81db-6e460da724d4",
    });
    const request = createRequest();

    const response = await GET(request);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "PLATFORM_USER_DIRECTORY_UNAVAILABLE",
      code: "PLATFORM_USER_DIRECTORY_UNAVAILABLE",
    });
    expect(mockRequirePlatformPermissions).toHaveBeenCalledTimes(1);
  });
});
