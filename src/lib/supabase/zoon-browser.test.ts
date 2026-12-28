const mockCreateBrowserClient = jest.fn(() => ({ auth: {} }));

jest.mock("@supabase/ssr", () => ({
  createBrowserClient: (...args: unknown[]) =>
    (mockCreateBrowserClient as (...params: unknown[]) => unknown)(...args),
}));

import {
  getZoonBrowserClient,
  resetZoonBrowserClientForTests,
} from "@/lib/supabase/zoon-browser";

describe("getZoonBrowserClient", () => {
  const originalUrl = process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL;
  const originalAnonKey = process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    resetZoonBrowserClientForTests();
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL =
      "https://zoon-project-ref.supabase.co";
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY = "zoon-public-anon-key";
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL = originalUrl;
    process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY = originalAnonKey;
  });

  it("disables @supabase/ssr global singleton and binds cookies to the Zoon project ref", () => {
    const first = getZoonBrowserClient();
    const second = getZoonBrowserClient();

    expect(first).toBe(second);
    expect(mockCreateBrowserClient).toHaveBeenCalledTimes(1);
    expect(mockCreateBrowserClient).toHaveBeenCalledWith(
      "https://zoon-project-ref.supabase.co",
      "zoon-public-anon-key",
      {
        isSingleton: false,
        cookieOptions: {
          name: "sb-zoon-project-ref-auth-token",
          path: "/",
          sameSite: "lax",
        },
      }
    );
  });
});
