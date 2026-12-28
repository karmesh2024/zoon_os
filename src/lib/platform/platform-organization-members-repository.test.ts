jest.mock("server-only", () => ({}));

const mockClientQuery = jest.fn();
const mockWithOrganizationReaderClient = jest.fn();

jest.mock("@/lib/platform/platform-organization-registry-repository", () => ({
  withOrganizationReaderClient: (...args: unknown[]) =>
    mockWithOrganizationReaderClient(...args),
}));

import { listPlatformOrganizationMembers } from "@/lib/platform/platform-organization-members-repository";

const AUTH_SUBJECT = "4c47968d-8a55-4a75-81db-6e460da724d4";
const ORG_ID = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";
const MEMBERSHIP_1 = "11111111-1111-4111-8111-111111111111";
const MEMBERSHIP_2 = "22222222-2222-4222-8222-222222222222";
const USER_1 = "da8c38a6-cd00-4c50-bb9f-7036351ab0f0";
const USER_2 = "33333333-3333-4333-8333-333333333333";

describe("platform organization members repository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWithOrganizationReaderClient.mockImplementation(
      async (
        _verifiedAuthUserId: string,
        operation: (client: { query: jest.Mock }) => Promise<unknown>
      ) => operation({ query: mockClientQuery })
    );
  });

  it("rejects malformed organization IDs and cursors before acquiring a client", async () => {
    await expect(
      listPlatformOrganizationMembers(AUTH_SUBJECT, "not-a-uuid", null)
    ).rejects.toThrow("ZOON_ORG_READER_INVALID_ORGANIZATION_ID");
    await expect(
      listPlatformOrganizationMembers(AUTH_SUBJECT, ORG_ID, "bad-cursor")
    ).rejects.toThrow("ZOON_ORG_READER_INVALID_MEMBER_CURSOR");
    expect(mockWithOrganizationReaderClient).not.toHaveBeenCalled();
  });

  it("returns null when the organization does not exist or is excluded by RLS", async () => {
    mockClientQuery.mockResolvedValueOnce({ rows: [] });

    const page = await listPlatformOrganizationMembers(
      AUTH_SUBJECT,
      ORG_ID,
      null
    );

    expect(page).toBeNull();
    expect(mockWithOrganizationReaderClient).toHaveBeenCalledWith(
      AUTH_SUBJECT,
      expect.any(Function)
    );
    expect(mockClientQuery).toHaveBeenCalledTimes(1);
  });

  it("returns empty members page without querying role assignments when none exist", async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rows: [{ organization_id: ORG_ID }] })
      .mockResolvedValueOnce({ rows: [] });

    const page = await listPlatformOrganizationMembers(
      AUTH_SUBJECT,
      ORG_ID,
      null
    );

    expect(page).toEqual({
      organizationId: ORG_ID,
      members: [],
      nextCursor: null,
    });
    expect(mockClientQuery).toHaveBeenCalledTimes(2);
  });

  it("lists members and active roles strictly within Migration 011 column grants", async () => {
    mockClientQuery
      .mockResolvedValueOnce({ rows: [{ organization_id: ORG_ID }] })
      .mockResolvedValueOnce({
        rows: [
          {
            membership_id: MEMBERSHIP_1,
            user_id: USER_1,
            display_name: null,
            status: "ACTIVE",
            is_primary_owner: true,
            joined_at: new Date("2026-12-27T13:23:02.202Z"),
            ended_at: null,
          },
          {
            membership_id: MEMBERSHIP_2,
            user_id: USER_2,
            display_name: "Second Member",
            status: "SUSPENDED",
            is_primary_owner: false,
            joined_at: "2026-12-27T14:00:00.000Z",
            ended_at: null,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            membership_id: MEMBERSHIP_1,
            role_key: "DEVELOPER_OWNER",
            name: "Developer Owner",
            is_system: true,
            assigned_at: new Date("2026-12-27T13:23:02.202Z"),
          },
        ],
      });

    const page = await listPlatformOrganizationMembers(
      AUTH_SUBJECT,
      ORG_ID,
      null
    );

    expect(page).toEqual({
      organizationId: ORG_ID,
      members: [
        {
          membershipId: MEMBERSHIP_1,
          userId: USER_1,
          displayName: null,
          status: "ACTIVE",
          isPrimaryOwner: true,
          joinedAt: "2026-12-27T13:23:02.202Z",
          endedAt: null,
          roles: [
            {
              roleKey: "DEVELOPER_OWNER",
              name: "Developer Owner",
              isSystem: true,
              assignedAt: "2026-12-27T13:23:02.202Z",
            },
          ],
        },
        {
          membershipId: MEMBERSHIP_2,
          userId: USER_2,
          displayName: "Second Member",
          status: "SUSPENDED",
          isPrimaryOwner: false,
          joinedAt: "2026-12-27T14:00:00.000Z",
          endedAt: null,
          roles: [],
        },
      ],
      nextCursor: null,
    });

    const membersSql = mockClientQuery.mock.calls[1][0] as string;
    const rolesSql = mockClientQuery.mock.calls[2][0] as string;
    expect(membersSql).not.toContain("created_at");
    expect(membersSql).not.toContain("auth_user_id");
    expect(membersSql).not.toContain("email");
    expect(membersSql).not.toContain("organization_invitations");
    expect(rolesSql).not.toContain("assigned_by");
    expect(rolesSql).toContain("mra.revoked_at is null");
    expect(rolesSql).toContain("r.organization_id = mra.organization_id");
    expect(mockClientQuery.mock.calls[2][1]).toEqual([
      ORG_ID,
      [MEMBERSHIP_1, MEMBERSHIP_2],
    ]);
  });

  it("computes nextCursor when more than one page of memberships exists", async () => {
    const rows = Array.from({ length: 51 }, (_, index) => {
      const idSuffix = String(index + 1).padStart(12, "0");
      return {
        membership_id: `10000000-0000-4000-8000-${idSuffix}`,
        user_id: USER_1,
        display_name: null,
        status: "ACTIVE" as const,
        is_primary_owner: index === 0,
        joined_at: "2026-12-27T13:23:02.202Z",
        ended_at: null,
      };
    });

    mockClientQuery
      .mockResolvedValueOnce({ rows: [{ organization_id: ORG_ID }] })
      .mockResolvedValueOnce({ rows })
      .mockResolvedValueOnce({ rows: [] });

    const page = await listPlatformOrganizationMembers(
      AUTH_SUBJECT,
      ORG_ID,
      null
    );

    expect(page?.members).toHaveLength(50);
    expect(page?.nextCursor).toBe("10000000-0000-4000-8000-000000000050");
    expect(mockClientQuery.mock.calls[2][1][1]).toHaveLength(50);
  });
});
