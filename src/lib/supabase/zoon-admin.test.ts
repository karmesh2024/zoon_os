jest.mock("server-only", () => ({}));

const mockCreateClient = jest.fn(
  (_url: string, _key: string, _options: unknown) => ({ mocked: true })
);

jest.mock("@supabase/supabase-js", () => ({
  createClient: (url: string, key: string, options: unknown) =>
    mockCreateClient(url, key, options),
}));

import {
  getSupabaseAdmin,
  resetSupabaseAdminForTests,
} from "./zoon-admin";

describe("Zoon isolated admin credential contract", () => {
  const original = {
    url: process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL,
    anon: process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY,
    service: process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY,
    genericUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    genericService: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };

  beforeEach(() => {
    resetSupabaseAdminForTests();
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL = "https://zoon-project.supabase.co";
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY = "zoon-anon-key";
    delete process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://remony-project.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "remony-service-role-key";
  });

  afterAll(() => {
    const restore = (key: string, value: string | undefined) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    };
    restore("NEXT_PUBLIC_ZOON_SUPABASE_URL", original.url);
    restore("NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY", original.anon);
    restore("ZOON_SUPABASE_SERVICE_ROLE_KEY", original.service);
    restore("NEXT_PUBLIC_SUPABASE_URL", original.genericUrl);
    restore("SUPABASE_SERVICE_ROLE_KEY", original.genericService);
  });

  it("does not fall back to a generic service-role key", () => {
    expect(() => getSupabaseAdmin()).toThrow(
      "Zoon service-role credential is missing"
    );
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it("pairs the Zoon URL only with the Zoon service-role credential", () => {
    process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY = "zoon-service-role-key";

    getSupabaseAdmin();

    expect(mockCreateClient).toHaveBeenCalledWith(
      "https://zoon-project.supabase.co",
      "zoon-service-role-key",
      expect.objectContaining({
        auth: expect.objectContaining({
          persistSession: false,
          autoRefreshToken: false,
        }),
      })
    );
  });
});
