jest.mock("server-only", () => ({}));

jest.mock("node:fs", () => ({
  readFileSync: jest.fn(() => "-----BEGIN CERTIFICATE-----\nTEST-CA\n-----END CERTIFICATE-----\n"),
}));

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
  getPlatformOrganizationDetails,
  listPlatformOrganizations,
  resetPlatformOrganizationReaderPoolForTests,
} from "@/lib/platform/platform-organization-registry-repository";

const AUTH_SUBJECT = "10000000-0000-4000-8000-000000000001";
const ORG_ID_1 = "2e3a4b5c-6d7e-4890-8123-456789abcdef";
const ORG_ID_2 = "3e3a4b5c-6d7e-4890-8123-456789abcdef";
const OWNER_ID = "da8c38a6-cd00-4c50-bb9f-7036351ab0f0";

describe("platform organization registry repository", () => {
  const originalUrl = process.env.ZOON_ORG_READER_DATABASE_URL;

  beforeEach(() => {
    jest.clearAllMocks();
    resetPlatformOrganizationReaderPoolForTests();
    process.env.ZOON_ORG_READER_DATABASE_URL =
      "postgresql://org_reader:secret@db.example.com:6543/postgres?sslmode=require";
    mockPoolConnect.mockResolvedValue({
      query: mockClientQuery,
      release: mockClientRelease,
    });
  });

  afterAll(() => {
    if (originalUrl === undefined) {
      delete process.env.ZOON_ORG_READER_DATABASE_URL;
    } else {
      process.env.ZOON_ORG_READER_DATABASE_URL = originalUrl;
    }
  });

  it("fails closed when ZOON_ORG_READER_DATABASE_URL is missing", async () => {
    delete process.env.ZOON_ORG_READER_DATABASE_URL;

    await expect(listPlatformOrganizations(AUTH_SUBJECT, null)).rejects.toThrow(
      "ZOON_ORG_READER_DATABASE_NOT_CONFIGURED"
    );
    expect(mockPoolConnect).not.toHaveBeenCalled();
  });

  it("rejects malformed Auth subjects and cursors before acquiring a connection", async () => {
    await expect(listPlatformOrganizations("invalid", null)).rejects.toThrow(
      "ZOON_ORG_READER_INVALID_AUTH_SUBJECT"
    );
    await expect(listPlatformOrganizations(AUTH_SUBJECT, "bad")).rejects.toThrow(
      "ZOON_ORG_READER_INVALID_CURSOR"
    );
    await expect(
      getPlatformOrganizationDetails(AUTH_SUBJECT, "bad")
    ).rejects.toThrow("ZOON_ORG_READER_INVALID_ORGANIZATION_ID");
    expect(mockPoolConnect).not.toHaveBeenCalled();
  });

  it("lists organizations in a READ ONLY transaction with verified RLS subject and TLS CA", async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rows: [] }) // BEGIN READ ONLY
      .mockResolvedValueOnce({ rows: [] }) // set_config
      .mockResolvedValueOnce({
        rows: [
          {
            organization_id: ORG_ID_1,
            slug: "mamdouh-ghanem",
            name: "ممدوح غانم",
            organization_type: "FREELANCER",
            status: "ACTIVE",
            primary_owner_user_id: OWNER_ID,
            primary_owner_display_name: "Mamdouh Ghanem",
            created_at: new Date("2026-12-27T10:00:00.000Z"),
            updated_at: new Date("2026-12-27T10:00:00.000Z"),
          },
          {
            organization_id: ORG_ID_2,
            slug: "escope",
            name: "أسكوب",
            organization_type: "DEVELOPER_COMPANY",
            status: "ACTIVE",
            primary_owner_user_id: OWNER_ID,
            primary_owner_display_name: "Mamdouh Ghanem",
            created_at: "2026-12-27T11:00:00.000Z",
            updated_at: "2026-12-27T11:00:00.000Z",
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const page = await listPlatformOrganizations(AUTH_SUBJECT, null);

    expect(page.organizations).toHaveLength(2);
    expect(page.nextCursor).toBeNull();
    expect(page.organizations[0]).toEqual({
      organizationId: ORG_ID_1,
      slug: "mamdouh-ghanem",
      name: "ممدوح غانم",
      organizationType: "FREELANCER",
      status: "ACTIVE",
      primaryOwnerUserId: OWNER_ID,
      primaryOwnerDisplayName: "Mamdouh Ghanem",
      createdAt: "2026-12-27T10:00:00.000Z",
      updatedAt: "2026-12-27T10:00:00.000Z",
    });

    const poolConfig = mockPoolConstructor.mock.calls[0][0] as {
      connectionString: string;
      ssl: { ca: string; rejectUnauthorized: boolean };
      application_name: string;
    };
    expect(poolConfig.application_name).toBe(
      "zoon-platform-organization-reader"
    );
    expect(new URL(poolConfig.connectionString).searchParams.has("sslmode")).toBe(
      false
    );
    expect(poolConfig.ssl.rejectUnauthorized).toBe(true);
    expect(poolConfig.ssl.ca).toContain("BEGIN CERTIFICATE");

    expect(mockClientQuery).toHaveBeenNthCalledWith(1, "BEGIN READ ONLY");
    expect(mockClientQuery).toHaveBeenNthCalledWith(
      2,
      "select set_config('request.jwt.claim.sub', $1, true)",
      [AUTH_SUBJECT]
    );
    expect(mockClientQuery).toHaveBeenNthCalledWith(4, "COMMIT");
    expect(mockClientRelease).toHaveBeenCalledTimes(1);
  });

  it("returns null for missing or RLS-filtered organization details", async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rows: [] }) // BEGIN READ ONLY
      .mockResolvedValueOnce({ rows: [] }) // set_config
      .mockResolvedValueOnce({ rows: [] }) // organization lookup
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const result = await getPlatformOrganizationDetails(AUTH_SUBJECT, ORG_ID_1);

    expect(result).toBeNull();
    expect(mockClientQuery).toHaveBeenCalledTimes(4);
    expect(mockClientRelease).toHaveBeenCalledTimes(1);
  });

  it("aggregates organization-scoped role templates with sorted unique permissions", async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rows: [] }) // BEGIN READ ONLY
      .mockResolvedValueOnce({ rows: [] }) // set_config
      .mockResolvedValueOnce({
        rows: [
          {
            organization_id: ORG_ID_2,
            slug: "escope",
            name: "أسكوب",
            organization_type: "DEVELOPER_COMPANY",
            status: "ACTIVE",
            primary_owner_user_id: OWNER_ID,
            primary_owner_display_name: "Mamdouh Ghanem",
            created_at: "2026-12-27T11:00:00.000Z",
            updated_at: "2026-12-27T11:00:00.000Z",
            active_membership_count: 1,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            role_key: "DEVELOPER_OWNER",
            name: "Developer Owner",
            is_system: true,
            permission_key: "developer.organization.manage",
          },
          {
            role_key: "DEVELOPER_OWNER",
            name: "Developer Owner",
            is_system: true,
            permission_key: "developer.artifacts.read",
          },
          {
            role_key: "DEVELOPER_OWNER",
            name: "Developer Owner",
            is_system: true,
            permission_key: "developer.artifacts.read",
          },
          {
            role_key: "DEVELOPER_AUDITOR",
            name: "Developer Auditor",
            is_system: true,
            permission_key: "developer.releases.read",
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const detail = await getPlatformOrganizationDetails(AUTH_SUBJECT, ORG_ID_2);

    expect(detail).toMatchObject({
      organizationId: ORG_ID_2,
      activeMembershipCount: 1,
      roles: [
        {
          roleKey: "DEVELOPER_AUDITOR",
          name: "Developer Auditor",
          isSystem: true,
          permissions: ["developer.releases.read"],
        },
        {
          roleKey: "DEVELOPER_OWNER",
          name: "Developer Owner",
          isSystem: true,
          permissions: [
            "developer.artifacts.read",
            "developer.organization.manage",
          ],
        },
      ],
    });
    expect(mockClientQuery.mock.calls[3][0]).toContain(
      "where r.organization_id = $1::uuid"
    );
    expect(mockClientQuery.mock.calls[3][1]).toEqual([ORG_ID_2]);
  });

  it("rolls back and releases the client when a query fails", async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rows: [] }) // BEGIN READ ONLY
      .mockResolvedValueOnce({ rows: [] }) // set_config
      .mockRejectedValueOnce(new Error("permission denied"))
      .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

    await expect(listPlatformOrganizations(AUTH_SUBJECT, null)).rejects.toThrow(
      "permission denied"
    );
    expect(mockClientQuery).toHaveBeenLastCalledWith("ROLLBACK");
    expect(mockClientRelease).toHaveBeenCalledTimes(1);
  });
});
