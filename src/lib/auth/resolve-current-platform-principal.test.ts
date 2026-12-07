import type { NextRequest } from "next/server";

jest.mock("server-only", () => ({}));

const mockGetCurrentUserId = jest.fn<(request: NextRequest) => Promise<string | null>>();
const mockResolvePlatformPrincipal = jest.fn<(authUserId: string) => Promise<unknown>>();
const mockGetZoonIdentityRepository = jest.fn(() => ({
  resolvePlatformPrincipal: mockResolvePlatformPrincipal,
}));

jest.mock("@/lib/auth/get-current-user", () => ({
  getCurrentUserId: (request: NextRequest) => mockGetCurrentUserId(request),
}));

jest.mock("@/lib/auth/zoon-identity-repository", () => ({
  getZoonIdentityRepository: () => mockGetZoonIdentityRepository(),
}));

import { NextRequest } from "next/server";
import { resolveCurrentPlatformPrincipal } from "@/lib/auth/resolve-current-platform-principal";

describe("resolveCurrentPlatformPrincipal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("does not access the identity database without a verified ZOON user", async () => {
    mockGetCurrentUserId.mockResolvedValue(null);
    const request = new NextRequest("http://localhost:3000/api/platform/test");

    await expect(resolveCurrentPlatformPrincipal(request)).resolves.toBeNull();
    expect(mockGetZoonIdentityRepository).not.toHaveBeenCalled();
    expect(mockResolvePlatformPrincipal).not.toHaveBeenCalled();
  });

  it("passes only the Auth subject returned by the ZOON verifier to the repository", async () => {
    const request = new NextRequest("http://localhost:3000/api/platform/test", {
      headers: {
        authorization: "Bearer valid-zoon-token",
        "x-user-id": "attacker-selected-user",
      },
    });
    const principal = {
      userId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
      platformRoles: ["PLATFORM_OWNER"],
      permissions: [{ key: "platform.users.read", scope: "PLATFORM" as const }],
    };

    mockGetCurrentUserId.mockResolvedValue(
      "4c47968d-8a55-4a75-81db-6e460da724d4"
    );
    mockResolvePlatformPrincipal.mockResolvedValue(principal);

    await expect(
      resolveCurrentPlatformPrincipal(request)
    ).resolves.toEqual(principal);

    expect(mockGetCurrentUserId).toHaveBeenCalledWith(request);
    expect(mockResolvePlatformPrincipal).toHaveBeenCalledWith(
      "4c47968d-8a55-4a75-81db-6e460da724d4"
    );
  });

  it("distinguishes an authenticated subject without a canonical identity mapping", async () => {
    const request = new NextRequest("http://localhost:3000/api/platform/test");
    mockGetCurrentUserId.mockResolvedValue(
      "4c47968d-8a55-4a75-81db-6e460da724d4"
    );
    mockResolvePlatformPrincipal.mockResolvedValue(null);

    await expect(
      resolveCurrentPlatformPrincipal(request)
    ).rejects.toThrow("ZOON_CANONICAL_IDENTITY_NOT_FOUND");
  });

  it("propagates identity repository outages for fail-closed route handling", async () => {
    const request = new NextRequest("http://localhost:3000/api/platform/test");
    mockGetCurrentUserId.mockResolvedValue(
      "4c47968d-8a55-4a75-81db-6e460da724d4"
    );
    mockResolvePlatformPrincipal.mockRejectedValue(
      new Error("ZOON_IDENTITY_DATABASE_NOT_CONFIGURED")
    );

    await expect(
      resolveCurrentPlatformPrincipal(request)
    ).rejects.toThrow("ZOON_IDENTITY_DATABASE_NOT_CONFIGURED");
  });
});
