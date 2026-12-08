import { getZoonPublicSupabaseConfig } from "@/lib/supabase/zoon-config";

describe("ZOON public Supabase configuration boundary", () => {
  const keys = [
    "NEXT_PUBLIC_ZOON_SUPABASE_URL",
    "NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  ] as const;
  const original = Object.fromEntries(
    keys.map((key) => [key, process.env[key]])
  );

  beforeEach(() => {
    for (const key of keys) delete process.env[key];
  });

  afterAll(() => {
    for (const key of keys) {
      const value = original[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("uses only the dedicated ZOON URL and anon key", () => {
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL =
      "https://zoon-project.supabase.co";
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY = "zoon-public-key";
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      "https://remony-project.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "remony-public-key";

    expect(getZoonPublicSupabaseConfig()).toEqual({
      url: "https://zoon-project.supabase.co",
      anonKey: "zoon-public-key",
    });
  });

  it("fails closed instead of falling back to generic Remony variables", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      "https://remony-project.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "remony-public-key";

    expect(() => getZoonPublicSupabaseConfig()).toThrow(
      "Zoon Supabase public configuration is missing"
    );
  });

  it("rejects malformed ZOON URLs", () => {
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL = "not-a-url";
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY = "zoon-public-key";

    expect(() => getZoonPublicSupabaseConfig()).toThrow(
      "NEXT_PUBLIC_ZOON_SUPABASE_URL must be a valid URL"
    );
  });

  it("rejects non-HTTPS remote ZOON endpoints", () => {
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL =
      "http://zoon-project.supabase.co";
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY = "zoon-public-key";

    expect(() => getZoonPublicSupabaseConfig()).toThrow(
      "Zoon Supabase URL must use HTTPS outside localhost"
    );
  });

  it("rejects an empty public key", () => {
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL =
      "https://zoon-project.supabase.co";
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY = "   ";

    expect(() => getZoonPublicSupabaseConfig()).toThrow(
      "NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY must not be empty"
    );
  });
});
