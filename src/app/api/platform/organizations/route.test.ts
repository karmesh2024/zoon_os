jest.mock("server-only", () => ({}));

const mockRequirePlatformPermission = jest.fn();

jest.mock("@/lib/auth/require-platform-permission", () => ({
  requirePlatformPermission: (...args: unknown[]) =>
    mockRequirePlatformPermission(...args),
}));

import { NextRequest } from "next/server";
import { POST } from "@/app/api/platform/organizations/route";

describe("POST /api/platform/organizations", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns the authorization status without parsing or writing when denied", async () => {
    mockRequirePlatformPermission.mockResolvedValue({
      ok: false,
      status: 403,
      code: "PLATFORM_PERMISSION_REQUIRED",
    });
    const request = new NextRequest(
      "http://localhost:3000/api/platform/organizations",
      {
        method: "POST",
        body: JSON.stringify({ invalid: true }),
        headers: { "content-type": "application/json" },
      }
    );

    const response = await POST(request);

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "PLATFORM_PERMISSION_REQUIRED",
    });
    expect(mockRequirePlatformPermission).toHaveBeenCalledTimes(1);
    expect(mockRequirePlatformPermission).toHaveBeenCalledWith(
      request,
      "platform.organizations.manage"
    );
  });

  it("rejects malformed JSON after authorization", async () => {
    mockRequirePlatformPermission.mockResolvedValue({
      ok: true,
      principal: { userId: "canonical-user", permissions: [] },
    });
    const request = new NextRequest(
      "http://localhost:3000/api/platform/organizations",
      {
        method: "POST",
        body: "{",
        headers: { "content-type": "application/json" },
      }
    );

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "INVALID_BODY" });
  });

  it("rejects invalid request fields and never reaches a writer", async () => {
    mockRequirePlatformPermission.mockResolvedValue({
      ok: true,
      principal: { userId: "canonical-user", permissions: [] },
    });
    const request = new NextRequest(
      "http://localhost:3000/api/platform/organizations",
      {
        method: "POST",
        body: JSON.stringify({
          name: "Example Org",
          organizationType: "CUSTOMER",
          initialOwnerUserId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
          idempotencyKey: "request-key-000001",
        }),
        headers: { "content-type": "application/json" },
      }
    );

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "INVALID_ORGANIZATION_TYPE",
    });
  });

  it("returns 503 for valid input while the approved transactional writer is absent", async () => {
    mockRequirePlatformPermission.mockResolvedValue({
      ok: true,
      principal: { userId: "canonical-user", permissions: [] },
    });
    const request = new NextRequest(
      "http://localhost:3000/api/platform/organizations",
      {
        method: "POST",
        body: JSON.stringify({
          name: "Example Org",
          organizationType: "DEVELOPER_COMPANY",
          initialOwnerUserId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
          idempotencyKey: "request-key-000001",
        }),
        headers: { "content-type": "application/json" },
      }
    );

    const response = await POST(request);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      code: "ORGANIZATION_CREATION_UNAVAILABLE",
    });
  });
});
