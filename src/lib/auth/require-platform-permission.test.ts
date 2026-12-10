jest.mock("server-only", () => ({}));

const mockResolveCurrentPlatformPrincipal = jest.fn();
const mockLoggerError = jest.fn();

jest.mock("@/lib/auth/resolve-current-platform-principal", () => ({
  resolveCurrentPlatformPrincipal: (...args: unknown[]) =>
    mockResolveCurrentPlatformPrincipal(...args),
}));

jest.mock("@/lib/logger-safe", () => ({
  apiLogger: {
    error: (...args: unknown[]) => mockLoggerError(...args),
    warn: jest.fn(),
    info: jest.fn(),
  },
}));

import { NextRequest } from "next/server";
import {
  requirePlatformPermission,
  requirePlatformPermissions,
} from "@/lib/auth/require-platform-permission";

describe("requirePlatformPermission", () => {
  const verifiedAuthUserId = "4c47968d-8a55-4a75-81db-6e460da724d4";
  const asResolved = <T,>(principal: T) => ({
    principal,
    verifiedAuthUserId,
  });
  const request = new NextRequest("http://localhost:3000/api/platform/test");

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns 401 when there is no verified canonical principal", async () => {
    mockResolveCurrentPlatformPrincipal.mockResolvedValue(null);

    await expect(
      requirePlatformPermission(request, "platform.users.read")
    ).resolves.toEqual({
      ok: false,
      status: 401,
      code: "AUTH_REQUIRED",
    });
  });

  it("allows only the exact requested PLATFORM permission and retains verified subject server-side", async () => {
    const principal = {
      userId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
      platformRoles: ["PLATFORM_OWNER"],
      permissions: [
        { key: "platform.users.read", scope: "PLATFORM" as const },
        { key: "platform.settings.manage", scope: "PLATFORM" as const },
      ],
    };
    mockResolveCurrentPlatformPrincipal.mockResolvedValue(asResolved(principal));

    await expect(
      requirePlatformPermission(request, "platform.settings.manage")
    ).resolves.toEqual({ ok: true, principal, verifiedAuthUserId });
  });

  it("returns 403 when the requested permission is absent", async () => {
    mockResolveCurrentPlatformPrincipal.mockResolvedValue(asResolved({
      userId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
      platformRoles: ["PLATFORM_AUDITOR"],
      permissions: [{ key: "platform.audit.read", scope: "PLATFORM" }],
    }));

    await expect(
      requirePlatformPermission(request, "platform.settings.manage")
    ).resolves.toEqual({
      ok: false,
      status: 403,
      code: "PLATFORM_PERMISSION_REQUIRED",
    });
  });

  it("does not accept a matching key from a non-platform scope", async () => {
    mockResolveCurrentPlatformPrincipal.mockResolvedValue(asResolved({
      userId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
      platformRoles: ["PLATFORM_AUDITOR"],
      permissions: [{ key: "platform.audit.read", scope: "ORGANIZATION" }],
    }));

    await expect(
      requirePlatformPermission(request, "platform.audit.read")
    ).resolves.toMatchObject({
      ok: false,
      status: 403,
      code: "PLATFORM_PERMISSION_REQUIRED",
    });
  });

  it("returns 403 when an authenticated user has no canonical identity mapping", async () => {
    mockResolveCurrentPlatformPrincipal.mockRejectedValue(
      new Error("ZOON_CANONICAL_IDENTITY_NOT_FOUND")
    );

    await expect(
      requirePlatformPermission(request, "platform.users.read")
    ).resolves.toEqual({
      ok: false,
      status: 403,
      code: "CANONICAL_IDENTITY_REQUIRED",
    });
    expect(mockLoggerError).not.toHaveBeenCalled();
  });

  it("returns 503 and logs safely when canonical authority is unavailable", async () => {
    mockResolveCurrentPlatformPrincipal.mockRejectedValue(
      new Error("ZOON_IDENTITY_DATABASE_NOT_CONFIGURED")
    );

    await expect(
      requirePlatformPermission(request, "platform.users.read")
    ).resolves.toEqual({
      ok: false,
      status: 503,
      code: "PLATFORM_AUTHORITY_UNAVAILABLE",
    });
    expect(mockLoggerError).toHaveBeenCalledTimes(1);
  });

  it("requires every requested platform permission from the same principal", async () => {
    const principal = {
      userId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
      platformRoles: ["PLATFORM_OWNER"],
      permissions: [
        { key: "platform.organizations.manage", scope: "PLATFORM" as const },
        { key: "platform.users.read", scope: "PLATFORM" as const },
      ],
    };
    mockResolveCurrentPlatformPrincipal.mockResolvedValue(asResolved(principal));

    await expect(
      requirePlatformPermissions(request, [
        "platform.organizations.manage",
        "platform.users.read",
      ])
    ).resolves.toEqual({ ok: true, principal, verifiedAuthUserId });

    expect(mockResolveCurrentPlatformPrincipal).toHaveBeenCalledTimes(1);
  });

  it("denies a combined permission requirement when even one permission is missing", async () => {
    mockResolveCurrentPlatformPrincipal.mockResolvedValue(asResolved({
      userId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
      platformRoles: ["PLATFORM_ADMIN"],
      permissions: [
        { key: "platform.organizations.manage", scope: "PLATFORM" },
      ],
    }));

    await expect(
      requirePlatformPermissions(request, [
        "platform.organizations.manage",
        "platform.users.read",
      ])
    ).resolves.toEqual({
      ok: false,
      status: 403,
      code: "PLATFORM_PERMISSION_REQUIRED",
    });
  });

  it("rejects an empty combined permission requirement before checking identity", async () => {
    await expect(
      requirePlatformPermissions(request, [])
    ).rejects.toThrow("ZOON_PLATFORM_PERMISSION_KEY_INVALID");
    expect(mockResolveCurrentPlatformPrincipal).not.toHaveBeenCalled();
  });

  it("rejects malformed permission keys before checking identity", async () => {
    await expect(
      requirePlatformPermission(request, "PLATFORM_OWNER")
    ).rejects.toThrow("ZOON_PLATFORM_PERMISSION_KEY_INVALID");
    expect(mockResolveCurrentPlatformPrincipal).not.toHaveBeenCalled();
  });
});
