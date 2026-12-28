jest.mock("server-only", () => ({}));

const mockRequirePlatformPermission = jest.fn();
const mockCreateDeveloperOrganization = jest.fn();
const mockListPlatformOrganizations = jest.fn();

jest.mock("@/lib/auth/require-platform-permission", () => ({
  requirePlatformPermission: (...args: unknown[]) =>
    mockRequirePlatformPermission(...args),
}));

jest.mock("@/lib/platform/organization-creation-repository", () => {
  class MockOrganizationCreationRepositoryError extends Error {
    constructor(public readonly code: string) {
      super(code);
      this.name = "OrganizationCreationRepositoryError";
    }
  }
  return {
    OrganizationCreationRepositoryError: MockOrganizationCreationRepositoryError,
    createDeveloperOrganization: (...args: unknown[]) =>
      mockCreateDeveloperOrganization(...args),
  };
});

jest.mock("@/lib/platform/platform-organization-registry-repository", () => ({
  listPlatformOrganizations: (...args: unknown[]) =>
    mockListPlatformOrganizations(...args),
}));

import { NextRequest } from "next/server";
import {
  OrganizationCreationRepositoryError,
} from "@/lib/platform/organization-creation-repository";
import { GET, POST } from "@/app/api/platform/organizations/route";

const validBody = {
  name: "Example Org",
  organizationType: "DEVELOPER_COMPANY",
  initialOwnerUserId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
  idempotencyKey: "request-key-000001",
};

function makeRequest(body: string) {
  return new NextRequest("http://localhost:3000/api/platform/organizations", {
    method: "POST",
    body,
    headers: { "content-type": "application/json" },
  });
}

describe("POST /api/platform/organizations", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRequirePlatformPermission.mockResolvedValue({
      ok: true,
      principal: { userId: "canonical-platform-user", permissions: [] },
      verifiedAuthUserId: "10000000-0000-4000-8000-000000000001",
    });
  });

  it("returns the authorization status without parsing or writing when denied", async () => {
    mockRequirePlatformPermission.mockResolvedValue({
      ok: false,
      status: 403,
      code: "PLATFORM_PERMISSION_REQUIRED",
    });

    const response = await POST(makeRequest(JSON.stringify({ invalid: true })));

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "PLATFORM_PERMISSION_REQUIRED",
    });
    expect(mockRequirePlatformPermission).toHaveBeenCalledWith(
      expect.any(NextRequest),
      "platform.organizations.manage"
    );
    expect(mockCreateDeveloperOrganization).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON after authorization", async () => {
    const response = await POST(makeRequest("{"));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "INVALID_BODY" });
    expect(mockCreateDeveloperOrganization).not.toHaveBeenCalled();
  });

  it("rejects invalid request fields and never reaches a writer", async () => {
    const response = await POST(
      makeRequest(
        JSON.stringify({
          ...validBody,
          organizationType: "CUSTOMER",
        })
      )
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "INVALID_ORGANIZATION_TYPE",
    });
    expect(mockCreateDeveloperOrganization).not.toHaveBeenCalled();
  });

  it("passes only the verified Auth subject and normalized semantic request to the writer", async () => {
    mockCreateDeveloperOrganization.mockResolvedValue({
      organizationId: "2e3a4b5c-6d7e-4890-8123-456789abcdef",
      slug: "example-org",
      name: "Example Org",
      organizationType: "DEVELOPER_COMPANY",
      initialOwnerUserId: validBody.initialOwnerUserId,
    });

    const response = await POST(makeRequest(JSON.stringify(validBody)));

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      organizationId: "2e3a4b5c-6d7e-4890-8123-456789abcdef",
      slug: "example-org",
      name: "Example Org",
      organizationType: "DEVELOPER_COMPANY",
    });
    expect(mockCreateDeveloperOrganization).toHaveBeenCalledTimes(1);
    const [verifiedSubject, normalizedInput, requestHash] =
      mockCreateDeveloperOrganization.mock.calls[0];
    expect(verifiedSubject).toBe(
      "10000000-0000-4000-8000-000000000001"
    );
    expect(normalizedInput).toMatchObject({
      name: "Example Org",
      organizationType: "DEVELOPER_COMPANY",
      initialOwnerUserId: validBody.initialOwnerUserId,
    });
    expect(typeof requestHash).toBe("string");
    expect(requestHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("returns 409 when an idempotency key is reused with different content", async () => {
    mockCreateDeveloperOrganization.mockRejectedValue(
      new OrganizationCreationRepositoryError("IDEMPOTENCY_CONFLICT")
    );

    const response = await POST(makeRequest(JSON.stringify(validBody)));

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "IDEMPOTENCY_CONFLICT",
    });
  });

  it("returns 409 SLUG_CONFLICT when an explicit slug collides", async () => {
    mockCreateDeveloperOrganization.mockRejectedValue(
      new OrganizationCreationRepositoryError("SLUG_CONFLICT")
    );

    const response = await POST(
      makeRequest(JSON.stringify({ ...validBody, slug: "existing-org" }))
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "SLUG_CONFLICT",
    });
  });

  it("returns 422 when the initial owner is not active", async () => {
    mockCreateDeveloperOrganization.mockRejectedValue(
      new OrganizationCreationRepositoryError("INITIAL_OWNER_NOT_ACTIVE")
    );

    const response = await POST(makeRequest(JSON.stringify(validBody)));

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      code: "INITIAL_OWNER_NOT_ACTIVE",
    });
  });

  it("returns 422 when the initial owner lacks a verified auth link", async () => {
    mockCreateDeveloperOrganization.mockRejectedValue(
      new OrganizationCreationRepositoryError("INITIAL_OWNER_AUTH_LINK_REQUIRED")
    );

    const response = await POST(makeRequest(JSON.stringify(validBody)));

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      code: "INITIAL_OWNER_AUTH_LINK_REQUIRED",
    });
  });

  it("fails closed with 503 when the dedicated writer is not configured", async () => {
    mockCreateDeveloperOrganization.mockRejectedValue(
      new OrganizationCreationRepositoryError(
        "ORGANIZATION_CREATION_UNAVAILABLE"
      )
    );

    const response = await POST(makeRequest(JSON.stringify(validBody)));

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      code: "ORGANIZATION_CREATION_UNAVAILABLE",
    });
  });
});

describe("GET /api/platform/organizations", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRequirePlatformPermission.mockResolvedValue({
      ok: true,
      principal: { userId: "canonical-platform-user", permissions: [] },
      verifiedAuthUserId: "10000000-0000-4000-8000-000000000001",
    });
  });

  function makeGetRequest(query = "") {
    return new NextRequest(
      `http://localhost:3000/api/platform/organizations${query}`
    );
  }

  it.each([
    ["AUTH_REQUIRED", 401],
    ["PLATFORM_PERMISSION_REQUIRED", 403],
    ["PLATFORM_AUTHORITY_UNAVAILABLE", 503],
  ])("returns %s (%d) without querying the registry", async (code, status) => {
    mockRequirePlatformPermission.mockResolvedValue({ ok: false, status, code });
    const request = makeGetRequest();

    const response = await GET(request);

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: code, code });
    expect(mockRequirePlatformPermission).toHaveBeenCalledWith(
      request,
      "platform.organizations.read"
    );
    expect(mockListPlatformOrganizations).not.toHaveBeenCalled();
  });

  it("rejects an invalid cursor with 400", async () => {
    const response = await GET(makeGetRequest("?cursor=not-a-uuid"));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "INVALID_ORGANIZATION_CURSOR",
      code: "INVALID_ORGANIZATION_CURSOR",
    });
    expect(mockListPlatformOrganizations).not.toHaveBeenCalled();
  });

  it("returns the safe list projection for the two registered organizations", async () => {
    mockListPlatformOrganizations.mockResolvedValue({
      organizations: [
        {
          organizationId: "2e3a4b5c-6d7e-4890-8123-456789abcdef",
          slug: "mamdouh-ghanem",
          name: "ممدوح غانم",
          organizationType: "FREELANCER",
          status: "ACTIVE",
          primaryOwnerUserId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
          primaryOwnerDisplayName: "Mamdouh Ghanem",
          createdAt: "2026-12-27T10:00:00.000Z",
          updatedAt: "2026-12-27T10:00:00.000Z",
        },
        {
          organizationId: "3e3a4b5c-6d7e-4890-8123-456789abcdef",
          slug: "escope",
          name: "أسكوب",
          organizationType: "DEVELOPER_COMPANY",
          status: "ACTIVE",
          primaryOwnerUserId: "da8c38a6-cd00-4c50-bb9f-7036351ab0f0",
          primaryOwnerDisplayName: "Mamdouh Ghanem",
          createdAt: "2026-12-27T11:00:00.000Z",
          updatedAt: "2026-12-27T11:00:00.000Z",
        },
      ],
      nextCursor: null,
    });

    const response = await GET(makeGetRequest());

    expect(response.status).toBe(200);
    expect(mockListPlatformOrganizations).toHaveBeenCalledTimes(1);
    expect(mockListPlatformOrganizations).toHaveBeenCalledWith(
      "10000000-0000-4000-8000-000000000001",
      null
    );
    const body = await response.json();
    expect(body.organizations).toHaveLength(2);
    expect(body.next_cursor).toBeNull();
    expect(JSON.stringify(body)).not.toContain("auth_user_id");
    expect(JSON.stringify(body)).not.toContain("email");
  });

  it("ignores client-supplied auth user IDs and passes only the server-verified subject", async () => {
    mockListPlatformOrganizations.mockResolvedValue({
      organizations: [],
      nextCursor: null,
    });

    const request = new NextRequest(
      "http://localhost:3000/api/platform/organizations?authUserId=99999999-9999-4999-8999-999999999999&user_id=99999999-9999-4999-8999-999999999999",
      {
        headers: {
          "x-auth-user-id": "99999999-9999-4999-8999-999999999999",
          "x-user-id": "99999999-9999-4999-8999-999999999999",
        },
      }
    );

    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(mockRequirePlatformPermission).toHaveBeenCalledWith(
      request,
      "platform.organizations.read"
    );
    expect(mockListPlatformOrganizations).toHaveBeenCalledTimes(1);
    expect(mockListPlatformOrganizations).toHaveBeenCalledWith(
      "10000000-0000-4000-8000-000000000001",
      null
    );
  });

  it("returns a safe 503 when the dedicated organization reader is unavailable", async () => {
    mockListPlatformOrganizations.mockRejectedValue(
      new Error("ZOON_ORG_READER_DATABASE_NOT_CONFIGURED")
    );

    const response = await GET(makeGetRequest());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "PLATFORM_ORGANIZATION_REGISTRY_UNAVAILABLE",
      code: "PLATFORM_ORGANIZATION_REGISTRY_UNAVAILABLE",
    });
  });
});
