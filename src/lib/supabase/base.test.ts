jest.mock("@supabase/supabase-js", () => ({
  createClient: jest.fn((url: string, key: string, options: unknown) => ({
    url,
    key,
    options,
  })),
}));

jest.mock("../logger-safe", () => ({
  logger: { error: jest.fn() },
}));

const originalEnv = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY,
  zoonService: process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY,
};

const getCreateClientMock = () =>
  jest.requireMock("@supabase/supabase-js").createClient as jest.Mock;

describe("legacy Supabase base client credential boundary", () => {
  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://remony-project.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "remony-anon-key";
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY = "zoon-service-role-key";
  });

  afterAll(() => {
    const restore = (key: string, value: string | undefined) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    };

    restore("NEXT_PUBLIC_SUPABASE_URL", originalEnv.url);
    restore("NEXT_PUBLIC_SUPABASE_ANON_KEY", originalEnv.anon);
    restore("SUPABASE_SERVICE_ROLE_KEY", originalEnv.service);
    restore("ZOON_SUPABASE_SERVICE_ROLE_KEY", originalEnv.zoonService);
  });

  it("does not pair a ZOON service-role key with the generic project URL", () => {
    const { supabaseServiceRole } = require("./base");
    const createClient = getCreateClientMock();

    expect(createClient).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledWith(
      "https://remony-project.supabase.co",
      "remony-anon-key",
      expect.objectContaining({
        auth: expect.objectContaining({
          persistSession: false,
          autoRefreshToken: false,
        }),
      })
    );
    expect(supabaseServiceRole).toBeNull();
  });

  it("uses the generic service-role key only with the generic project URL", () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "remony-service-role-key";

    const { supabaseServiceRole } = require("./base");
    const createClient = getCreateClientMock();

    expect(createClient).toHaveBeenCalledTimes(2);
    expect(createClient).toHaveBeenNthCalledWith(
      2,
      "https://remony-project.supabase.co",
      "remony-service-role-key",
      expect.objectContaining({
        auth: expect.objectContaining({
          persistSession: false,
          autoRefreshToken: false,
        }),
      })
    );
    expect(supabaseServiceRole).toEqual(
      expect.objectContaining({
        url: "https://remony-project.supabase.co",
        key: "remony-service-role-key",
      })
    );
  });
});
