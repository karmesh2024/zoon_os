jest.mock("server-only", () => ({}));

const mockClientQuery = jest.fn();
const mockClientRelease = jest.fn();
const mockPoolConnect = jest.fn();
const mockPoolConstructor = jest.fn();

jest.mock("pg", () => ({
  Pool: function MockPool(config: unknown) {
    mockPoolConstructor(config);
    return {
      connect: mockPoolConnect,
    };
  },
}));

import {
  createDeveloperOrganization,
  OrganizationCreationRepositoryError,
} from "@/lib/platform/organization-creation-repository";
import type { NormalizedOrganizationCreationInput } from "@/lib/platform/organization-creation-input";

const AUTH_SUBJECT = "10000000-0000-4000-8000-000000000001";
const OWNER_USER_ID = "da8c38a6-cd00-4c50-bb9f-7036351ab0f0";
const ORG_ID = "2e3a4b5c-6d7e-4890-8123-456789abcdef";

const SAMPLE_INPUT: NormalizedOrganizationCreationInput = {
  name: "Example Org",
  organizationType: "DEVELOPER_COMPANY",
  initialOwnerUserId: OWNER_USER_ID,
  idempotencyKey: "request-key-000001",
  slugMode: "AUTO",
  slugBase: "example-org",
};

const REQUEST_HASH = "a".repeat(64);

describe("createDeveloperOrganization writer repository", () => {
  const originalWriterUrl = process.env.ZOON_ORG_WRITER_DATABASE_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.ZOON_ORG_WRITER_DATABASE_URL =
      "postgresql://org_writer:secret@db.example.com:6543/postgres?sslmode=require";
    mockPoolConnect.mockResolvedValue({
      query: mockClientQuery,
      release: mockClientRelease,
    });
  });

  afterAll(() => {
    if (originalWriterUrl === undefined) {
      delete process.env.ZOON_ORG_WRITER_DATABASE_URL;
    } else {
      process.env.ZOON_ORG_WRITER_DATABASE_URL = originalWriterUrl;
    }
  });

  it("rejects malformed Auth subjects before touching the writer pool", async () => {
    await expect(
      createDeveloperOrganization("not-a-uuid", SAMPLE_INPUT, REQUEST_HASH)
    ).rejects.toThrow(OrganizationCreationRepositoryError);

    expect(mockPoolConnect).not.toHaveBeenCalled();
  });

  it("fails closed when ZOON_ORG_WRITER_DATABASE_URL is missing", async () => {
    delete process.env.ZOON_ORG_WRITER_DATABASE_URL;

    await expect(
      createDeveloperOrganization(AUTH_SUBJECT, SAMPLE_INPUT, REQUEST_HASH)
    ).rejects.toMatchObject({
      code: "ORGANIZATION_CREATION_UNAVAILABLE",
    });

    expect(mockPoolConnect).not.toHaveBeenCalled();
  });

  it("configures TLS with Supabase CA and runs the SECURITY DEFINER writer transaction", async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // set_config
      .mockResolvedValueOnce({
        rows: [
          {
            result: {
              organizationId: ORG_ID,
              slug: "example-org",
              name: "Example Org",
              organizationType: "DEVELOPER_COMPANY",
              initialOwnerUserId: OWNER_USER_ID,
            },
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const created = await createDeveloperOrganization(
      AUTH_SUBJECT,
      SAMPLE_INPUT,
      REQUEST_HASH
    );

    expect(created).toEqual({
      organizationId: ORG_ID,
      slug: "example-org",
      name: "Example Org",
      organizationType: "DEVELOPER_COMPANY",
      initialOwnerUserId: OWNER_USER_ID,
    });

    expect(mockPoolConstructor).toHaveBeenCalledTimes(1);
    const poolConfig = mockPoolConstructor.mock.calls[0][0] as {
      connectionString: string;
      ssl: { ca: string; rejectUnauthorized: boolean };
      application_name: string;
    };
    expect(poolConfig.application_name).toBe("zoon-platform-organization-writer");
    expect(new URL(poolConfig.connectionString).searchParams.has("sslmode")).toBe(
      false
    );
    expect(poolConfig.ssl.rejectUnauthorized).toBe(true);
    expect(poolConfig.ssl.ca).toContain("BEGIN CERTIFICATE");

    expect(mockClientQuery).toHaveBeenNthCalledWith(1, "BEGIN");
    expect(mockClientQuery).toHaveBeenNthCalledWith(
      2,
      "select set_config('request.jwt.claim.sub', $1, true)",
      [AUTH_SUBJECT]
    );
    expect(mockClientQuery.mock.calls[2][0]).toContain(
      "internal.create_developer_organization"
    );
    expect(mockClientQuery.mock.calls[2][1]).toEqual([
      "Example Org",
      "DEVELOPER_COMPANY",
      OWNER_USER_ID,
      "example-org",
      "request-key-000001",
      REQUEST_HASH,
      expect.any(String),
      "AUTO",
    ]);
    expect(mockClientQuery).toHaveBeenNthCalledWith(4, "COMMIT");
    expect(mockClientRelease).toHaveBeenCalledTimes(1);
  });

  it("maps explicit slug conflict and unverified auth owner failures to controlled repository codes", async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(new Error("ORGANIZATION_SLUG_CONFLICT"))
      .mockResolvedValueOnce({ rows: [] });

    await expect(
      createDeveloperOrganization(
        AUTH_SUBJECT,
        { ...SAMPLE_INPUT, slugMode: "EXPLICIT", slugBase: "taken-slug" },
        REQUEST_HASH
      )
    ).rejects.toMatchObject({
      code: "SLUG_CONFLICT",
    });

    mockClientQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(new Error("INITIAL_OWNER_AUTH_IDENTITY_REQUIRED"))
      .mockResolvedValueOnce({ rows: [] });

    await expect(
      createDeveloperOrganization(AUTH_SUBJECT, SAMPLE_INPUT, REQUEST_HASH)
    ).rejects.toMatchObject({
      code: "INITIAL_OWNER_AUTH_LINK_REQUIRED",
    });
  });

  it("rolls back and maps domain failures without leaking database errors", async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // set_config
      .mockRejectedValueOnce(new Error("ACTIVE_INITIAL_OWNER_REQUIRED"))
      .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

    await expect(
      createDeveloperOrganization(AUTH_SUBJECT, SAMPLE_INPUT, REQUEST_HASH)
    ).rejects.toMatchObject({
      code: "INITIAL_OWNER_NOT_ACTIVE",
    });

    expect(mockClientQuery).toHaveBeenLastCalledWith("ROLLBACK");
    expect(mockClientRelease).toHaveBeenCalledTimes(1);
  });
});
