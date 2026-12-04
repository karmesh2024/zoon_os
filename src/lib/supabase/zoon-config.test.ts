import { getZoonPublicSupabaseConfig } from "./zoon-config";

describe("Zoon Supabase public configuration isolation", () => {
  const original = {
    url: process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL,
    anon: process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY,
    genericUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    genericAnon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://remony-project.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "remony-anon-key";
  });

  afterAll(() => {
    const restore = (key: string, value: string | undefined) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    };
    restore("NEXT_PUBLIC_ZOON_SUPABASE_URL", original.url);
    restore("NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY", original.anon);
    restore("NEXT_PUBLIC_SUPABASE_URL", original.genericUrl);
    restore("NEXT_PUBLIC_SUPABASE_ANON_KEY", original.genericAnon);
  });

  it("fails closed when only generic (potentially Remony) credentials exist", () => {
    expect(() => getZoonPublicSupabaseConfig()).toThrow(
      "Zoon Supabase public configuration is missing"
    );
  });

  it("uses only explicitly configured Zoon credentials", () => {
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL = "https://zoon-project.supabase.co";
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY = "zoon-anon-key";

    expect(getZoonPublicSupabaseConfig()).toEqual({
      url: "https://zoon-project.supabase.co",
      anonKey: "zoon-anon-key",
    });
  });

  it("rejects non-HTTPS remote project URLs", () => {
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL = "http://zoon-project.supabase.co";
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY = "zoon-anon-key";

    expect(() => getZoonPublicSupabaseConfig()).toThrow(
      "Zoon Supabase URL must use HTTPS"
    );
  });
});
