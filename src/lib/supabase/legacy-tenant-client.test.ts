jest.mock("@supabase/supabase-js", () => ({
  createClient: jest.fn((url: string, key: string, options: unknown) => ({
    url,
    key,
    options,
  })),
}));

import { getLegacyTenantClient } from "./legacy-tenant-client";

const getCreateClientMock = () =>
  jest.requireMock("@supabase/supabase-js").createClient as jest.Mock;

describe("legacy tenant client JWT boundary", () => {
  const originalEnv = {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    service: process.env.SUPABASE_SERVICE_ROLE_KEY,
    zoonUrl: process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL,
    zoonAnon: process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://legacy-project.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "legacy-anon-key";
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL = "https://zoon-project.supabase.co";
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY = "zoon-anon-key";
  });

  afterAll(() => {
    const restore = (key: string, value: string | undefined) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    };

    restore("NEXT_PUBLIC_SUPABASE_URL", originalEnv.url);
    restore("NEXT_PUBLIC_SUPABASE_ANON_KEY", originalEnv.anon);
    restore("SUPABASE_SERVICE_ROLE_KEY", originalEnv.service);
    restore("NEXT_PUBLIC_ZOON_SUPABASE_URL", originalEnv.zoonUrl);
    restore("NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY", originalEnv.zoonAnon);
  });

  it("rejects a missing verified user JWT", () => {
    expect(() => getLegacyTenantClient("")).toThrow(
      "LEGACY_TENANT_VERIFIED_JWT_REQUIRED"
    );
    expect(getCreateClientMock()).not.toHaveBeenCalled();
  });

  it("attaches the verified user's JWT and uses only the legacy anon key", () => {
    const client = getLegacyTenantClient("verified-user-access-token");
    const createClient = getCreateClientMock();

    expect(createClient).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledWith(
      "https://legacy-project.supabase.co",
      "legacy-anon-key",
      expect.objectContaining({
        auth: expect.objectContaining({
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        }),
        global: {
          headers: {
            Authorization: "Bearer verified-user-access-token",
          },
        },
      })
    );
    expect(client).toEqual(
      expect.objectContaining({
        url: "https://legacy-project.supabase.co",
        key: "legacy-anon-key",
      })
    );
  });
});
