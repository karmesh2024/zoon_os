jest.mock("server-only", () => ({}));

jest.mock("@/lib/supabase/zoon-admin", () => {
  const rows = new Map<string, any>();
  let selectedRef: string | null = null;
  const builder: any = {
    insert: jest.fn(async (row: any) => {
      rows.set(row.secret_ref, row);
      return { error: null };
    }),
    select: jest.fn(() => builder),
    eq: jest.fn((_column: string, value: string) => {
      selectedRef = value;
      return builder;
    }),
    maybeSingle: jest.fn(async () => ({
      data: selectedRef ? rows.get(selectedRef) || null : null,
      error: null,
    })),
    delete: jest.fn(() => builder),
  };
  return {
    getSupabaseAdmin: () => ({ from: () => builder }),
    __secretRows: rows,
  };
});

import { LocalDevelopmentConnectionSecretProvider } from "./connection-secret-provider";
import { sanitizeConnectionRecord } from "./resolve-server-dsn";
const { __secretRows } = jest.requireMock("@/lib/supabase/zoon-admin") as { __secretRows: Map<string, any> };

describe("saved database connection secret boundary", () => {
  const originalProvider = process.env.ZOON_SECRET_PROVIDER;
  const originalKey = process.env.ZOON_LOCAL_SECRET_ENCRYPTION_KEY;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    __secretRows.clear();
    process.env.NODE_ENV = "test";
    process.env.ZOON_SECRET_PROVIDER = "local-development";
    process.env.ZOON_LOCAL_SECRET_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  });

  afterAll(() => {
    if (originalProvider === undefined) delete process.env.ZOON_SECRET_PROVIDER;
    else process.env.ZOON_SECRET_PROVIDER = originalProvider;
    if (originalKey === undefined) delete process.env.ZOON_LOCAL_SECRET_ENCRYPTION_KEY;
    else process.env.ZOON_LOCAL_SECRET_ENCRYPTION_KEY = originalKey;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  });

  it("encrypts a DSN and retrieves it only through the server-side provider", async () => {
    const dsn = "postgresql://test_user:do-not-leak@db.example.test:5432/testdb?sslmode=require";
    const provider = new LocalDevelopmentConnectionSecretProvider();
    const secretRef = await provider.storeSecret(dsn);
    const stored = __secretRows.get(secretRef);

    expect(secretRef).toBeTruthy();
    expect(stored.ciphertext).not.toContain("do-not-leak");
    expect(stored.nonce).toBeTruthy();
    expect(stored.auth_tag).toBeTruthy();
    await expect(provider.retrieveSecret(secretRef)).resolves.toBe(dsn);
  });

  it("does not return DSN, password, or secret reference in browser metadata", () => {
    const safe = sanitizeConnectionRecord({
      connection_id: "neon_test_db",
      connection_name: "Neon test",
      db_engine: "postgresql",
      host: "db.example.test",
      username: "test_user",
      custom_dsn: "postgresql://test_user:do-not-leak@db.example.test/testdb",
      secret_ref: "opaque-secret-reference",
    });

    const serialized = JSON.stringify(safe);
    expect(serialized).not.toContain("do-not-leak");
    expect(serialized).not.toContain("opaque-secret-reference");
    expect(serialized).not.toContain("custom_dsn");
    expect(safe.has_credentials).toBe(true);
  });

  it("fails closed when the local provider is used in production", async () => {
    process.env.NODE_ENV = "production";
    const provider = new LocalDevelopmentConnectionSecretProvider();
    await expect(provider.storeSecret("postgresql://user:pass@db.example.test/db"))
      .rejects.toThrow("LOCAL_SECRET_PROVIDER_FORBIDDEN_IN_PRODUCTION");
  });
});
