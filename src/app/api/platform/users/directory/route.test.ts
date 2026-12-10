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

  it("returns authorization failures without querying a directory", async () => {
    mockRequirePlatformPermissions.mockResolvedValue({
      ok: false,
      status: 403,
      code: "PLATFORM_PERMISSION_REQUIRED",
    });
    const request = new NextRequest(
      "http://localhost:3000/api/platform/users/directory"
    );

    const response = await GET(request);

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "PLATFORM_PERMISSION_REQUIRED",
    });
    expect(mockRequirePlatformPermissions).toHaveBeenCalledWith(request, [
      "platform.organizations.manage",
      "platform.users.read",
    ]);
  });

  it("fails closed when the dedicated read-only directory authority is unavailable", async () => {
    mockRequirePlatformPermissions.mockResolvedValue({
      ok: true,
      principal: { userId: "canonical-user", permissions: [] },
    });
    const request = new NextRequest(
      "http://localhost:3000/api/platform/users/directory"
    );

    const response = await GET(request);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      code: "PLATFORM_USER_DIRECTORY_UNAVAILABLE",
    });
  });
});
