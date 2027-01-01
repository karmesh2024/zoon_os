jest.mock("server-only", () => ({}));
jest.mock("@/lib/auth/resolve-current-platform-principal", () => ({
  resolveCurrentPlatformPrincipal: jest.fn(),
}));

import type { NextRequest } from "next/server";
import { resolveCurrentPlatformPrincipal } from "@/lib/auth/resolve-current-platform-principal";
import {
  issueVerifiedResolverContextFromTrustedServerPrincipal,
} from "@/core/component-registry/p3-index";
import { createComponentRegistrySessionFromRequest } from "./component-registry-server-factory";

const mockedResolvePrincipal =
  resolveCurrentPlatformPrincipal as jest.MockedFunction<
    typeof resolveCurrentPlatformPrincipal
  >;

const USER_ID = "da8c38a6-cd00-4c50-bb9f-7036351ab0f0";
const AUTH_UID = "4c47968d-8a55-4a75-81db-6e460da724d4";
const ORG_ID = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";
const TS = "2027-01-01T14:00:00.000Z";

function makeFakeRequest(): NextRequest {
  return { headers: new Headers() } as unknown as NextRequest;
}

describe("createComponentRegistrySessionFromRequest (P3-3)", () => {
  beforeEach(() => {
    mockedResolvePrincipal.mockReset();
  });

  it("returns null when the request is unauthenticated", async () => {
    mockedResolvePrincipal.mockResolvedValue(null);

    const session = await createComponentRegistrySessionFromRequest(
      makeFakeRequest()
    );
    expect(session).toBeNull();
  });

  it("builds a frozen session bound strictly to the server-verified authUserId and rejects foreign contexts", async () => {
    mockedResolvePrincipal.mockResolvedValue({
      verifiedAuthUserId: AUTH_UID,
      principal: {
        userId: USER_ID,
        platformRoles: ["PLATFORM_SECURITY_ADMIN"],
        permissions: [
          { key: "platform.components.resolve", scope: "PLATFORM" },
        ],
      },
    });

    const session = await createComponentRegistrySessionFromRequest(
      makeFakeRequest(),
      { organizationId: ORG_ID, authenticatedAt: TS }
    );
    expect(session).not.toBeNull();
    if (!session) return;

    expect(Object.isFrozen(session)).toBe(true);
    expect(session.context.principal.actorUserId).toBe(USER_ID);
    expect(session.context.principal.isPlatformOperator).toBe(true);
    expect(session.context.principal.permissions).toEqual([
      "platform.components.resolve",
    ]);
    expect(session.signingService).toBeUndefined();

    // Passing a separately forged context (even with identical fields) must fail closed
    const foreignContext = issueVerifiedResolverContextFromTrustedServerPrincipal({
      actorUserId: USER_ID,
      organizationId: ORG_ID,
      isPlatformOperator: true,
      permissions: ["platform.components.resolve"],
      authenticationSource: "ZOON_SERVER_AUTH",
      authenticatedAt: TS,
    });

    const lookupResult = await session.repository.getReleaseById({
      context: foreignContext,
      releaseId: "cb394a07-4967-4110-ac41-9882fb33af82",
    });
    expect(lookupResult).toEqual({ status: "ACCESS_DENIED" });
  });
});
