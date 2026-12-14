jest.mock("server-only", () => ({}));

const mockRequirePlatformPermission = jest.fn();
const mockCreateDeveloperOrganization = jest.fn();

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

import { NextRequest } from "next/server";
import {
  OrganizationCreationRepositoryError,
} from "@/lib/platform/organization-creation-repository";
import { POST } from "@/app/api/platform/organizations/route";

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
