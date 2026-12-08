jest.mock("server-only", () => ({}));

import {
  createZoonIdentityRepository,
  runIdentityQueryInSubjectTransaction,
  type IdentityQueryExecutor,
} from "@/lib/auth/zoon-identity-repository";

const AUTH_USER_ID = "4c47968d-8a55-4a75-81db-6e460da724d4";
const CANONICAL_USER_ID = "da8c38a6-cd00-4c50-bb9f-7036351ab0f0";

function makeExecutor(rows: Array<{
  canonical_user_id: string;
  role_key: string | null;
  permission_key: string | null;
  permission_scope: string | null;
}>): jest.Mocked<IdentityQueryExecutor> {
  return {
    query: jest.fn().mockResolvedValue({ rows }),
  };
}

describe("Zoon canonical identity repository", () => {
  it("resolves only the verified Auth subject and returns deduplicated platform authority", async () => {
    const executor = makeExecutor([
      {
        canonical_user_id: CANONICAL_USER_ID,
        role_key: "PLATFORM_OWNER",
        permission_key: "platform.users.read",
        permission_scope: "PLATFORM",
      },
      {
        canonical_user_id: CANONICAL_USER_ID,
        role_key: "PLATFORM_OWNER",
        permission_key: "platform.roles.manage",
        permission_scope: "PLATFORM",
      },
      {
        canonical_user_id: CANONICAL_USER_ID,
        role_key: "PLATFORM_OWNER",
        permission_key: "platform.users.read",
        permission_scope: "PLATFORM",
      },
    ]);
    const repository = createZoonIdentityRepository(executor);

    await expect(
      repository.resolvePlatformPrincipal(AUTH_USER_ID)
    ).resolves.toEqual({
      userId: CANONICAL_USER_ID,
      platformRoles: ["PLATFORM_OWNER"],
      permissions: [
        { key: "platform.roles.manage", scope: "PLATFORM" },
        { key: "platform.users.read", scope: "PLATFORM" },
      ],
    });

    expect(executor.query).toHaveBeenCalledTimes(1);
    const [sql, values] = executor.query.mock.calls[0];
    expect(values).toEqual([AUTH_USER_ID]);
    expect(executor.query.mock.calls[0][2]).toBe(AUTH_USER_ID);
    expect(sql).toContain("ai.auth_user_id = $1::uuid");
    expect(sql).toContain("u.status = 'ACTIVE'");
    expect(sql).toContain("pra.revoked_at is null");
    expect(sql).toContain("pra.expires_at > now()");
    expect(sql).toContain("pc.scope = 'PLATFORM'");
  });

  it("returns null when the verified Auth subject has no active canonical identity", async () => {
    const executor = makeExecutor([]);
    const repository = createZoonIdentityRepository(executor);

    await expect(
      repository.resolvePlatformPrincipal(AUTH_USER_ID)
    ).resolves.toBeNull();
  });

  it("rejects malformed subjects before reaching PostgreSQL", async () => {
    const executor = makeExecutor([]);
    const repository = createZoonIdentityRepository(executor);

    await expect(
      repository.resolvePlatformPrincipal("client-supplied-user")
    ).rejects.toThrow("ZOON_IDENTITY_INVALID_AUTH_SUBJECT");

    expect(executor.query).not.toHaveBeenCalled();
  });

  it("fails closed if a query returns more than one canonical identity", async () => {
    const executor = makeExecutor([
      {
        canonical_user_id: CANONICAL_USER_ID,
        role_key: null,
        permission_key: null,
        permission_scope: null,
      },
      {
        canonical_user_id: "9c47968d-8a55-4a75-81db-6e460da724d4",
        role_key: null,
        permission_key: null,
        permission_scope: null,
      },
    ]);
    const repository = createZoonIdentityRepository(executor);

    await expect(
      repository.resolvePlatformPrincipal(AUTH_USER_ID)
    ).rejects.toThrow("ZOON_IDENTITY_AMBIGUOUS_CANONICAL_MAPPING");
  });

  it("does not return non-platform permission scopes", async () => {
    const executor = makeExecutor([
      {
        canonical_user_id: CANONICAL_USER_ID,
        role_key: "PLATFORM_AUDITOR",
        permission_key: "platform.audit.read",
        permission_scope: "PLATFORM",
      },
      {
        canonical_user_id: CANONICAL_USER_ID,
        role_key: "PLATFORM_AUDITOR",
        permission_key: "organization.members.read",
        permission_scope: "ORGANIZATION",
      },
    ]);
    const repository = createZoonIdentityRepository(executor);

    await expect(
      repository.resolvePlatformPrincipal(AUTH_USER_ID)
    ).resolves.toEqual({
      userId: CANONICAL_USER_ID,
      platformRoles: ["PLATFORM_AUDITOR"],
      permissions: [
        { key: "platform.audit.read", scope: "PLATFORM" },
      ],
    });
  });

  it("propagates database failures so callers can fail closed", async () => {
    const executor = makeExecutor([]);
    executor.query.mockRejectedValueOnce(new Error("database unavailable"));
    const repository = createZoonIdentityRepository(executor);

    await expect(
      repository.resolvePlatformPrincipal(AUTH_USER_ID)
    ).rejects.toThrow("database unavailable");
  });
  it("sets the verified Auth subject transaction-locally before the RLS-protected query", async () => {
    const rows = [
      {
        canonical_user_id: CANONICAL_USER_ID,
        role_key: "PLATFORM_OWNER",
        permission_key: "platform.users.read",
        permission_scope: "PLATFORM",
      },
    ];
    const client = {
      query: jest.fn()
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows }) // identity SELECT
        .mockResolvedValueOnce({ rows: [] }), // COMMIT
      release: jest.fn(),
    };
    const pool = {
      connect: jest.fn().mockResolvedValue(client),
    };

    await expect(
      runIdentityQueryInSubjectTransaction(
        pool as any,
        "select identity",
        [AUTH_USER_ID],
        AUTH_USER_ID
      )
    ).resolves.toEqual({ rows });

    expect(client.query.mock.calls).toEqual([
      ["BEGIN"],
      ["select set_config('request.jwt.claim.sub', $1, true)", [AUTH_USER_ID]],
      ["select identity", [AUTH_USER_ID]],
      ["COMMIT"],
    ]);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it("rolls back and releases the connection when the RLS query fails", async () => {
    const failure = new Error("database unavailable");
    const client = {
      query: jest.fn()
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockRejectedValueOnce(failure) // identity SELECT
        .mockResolvedValueOnce({ rows: [] }), // ROLLBACK
      release: jest.fn(),
    };
    const pool = {
      connect: jest.fn().mockResolvedValue(client),
    };

    await expect(
      runIdentityQueryInSubjectTransaction(
        pool as any,
        "select identity",
        [AUTH_USER_ID],
        AUTH_USER_ID
      )
    ).rejects.toThrow("database unavailable");

    expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it("rejects an invalid subject before acquiring a database connection", async () => {
    const pool = { connect: jest.fn() };

    await expect(
      runIdentityQueryInSubjectTransaction(
        pool as any,
        "select identity",
        [],
        "unverified-subject"
      )
    ).rejects.toThrow("ZOON_IDENTITY_INVALID_AUTH_SUBJECT");

    expect(pool.connect).not.toHaveBeenCalled();
  });

});
