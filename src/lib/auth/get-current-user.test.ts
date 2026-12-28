import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

const mockGetUser = jest.fn();
const mockMaybeSingle = jest.fn();
const mockGetSupabaseAdmin = jest.fn();

jest.mock("@supabase/supabase-js", () => ({
  createClient: jest.fn(),
}));

jest.mock("@/lib/supabase/zoon-config", () => ({
  getZoonPublicSupabaseConfig: jest.fn(() => ({
    url: "https://zoon-project.supabase.co",
    anonKey: "zoon-anon-key",
  })),
}));

jest.mock("@/lib/supabase/zoon-admin", () => ({
  getSupabaseAdmin: (...args: unknown[]) => mockGetSupabaseAdmin(...args),
}));

import {
  getCurrentAdminId,
  getCurrentUserId,
} from "@/lib/auth/get-current-user";

const mockedCreateClient = createClient as unknown as jest.Mock;

function makeRequest(headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("http://localhost:3000/api/test", { headers });
}

function makeAdminQuery() {
  const query = {
    select: jest.fn(),
    eq: jest.fn(),
    maybeSingle: mockMaybeSingle,
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return query;
}

describe("Zoon request identity isolation", () => {
  const originalEnv = {
    genericUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    genericAnon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    genericService: process.env.SUPABASE_SERVICE_ROLE_KEY,
    zoonUrl: process.env.NEXT_PUBLIC_ZOON_SUPABASE_URL,
    zoonAnon: process.env.NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY,
    zoonService: process.env.ZOON_SUPABASE_SERVICE_ROLE_KEY,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    // Poison generic variables with Remony-like values. Authentication must
    // still use only the Zoon config provider mocked above.
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://remony-project.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "remony-anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "remony-service-role-key";

    mockGetUser.mockResolvedValue({
      data: { user: { id: "zoon-user-1" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: { id: "zoon-admin-1" },
      error: null,
    });

    mockedCreateClient.mockReturnValue({
      auth: { getUser: mockGetUser },
    });

    const query = makeAdminQuery();
    mockGetSupabaseAdmin.mockReturnValue({
      from: jest.fn(() => query),
    });
  });

  afterAll(() => {
    const restore = (key: string, value: string | undefined) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    };
    restore("NEXT_PUBLIC_SUPABASE_URL", originalEnv.genericUrl);
    restore("NEXT_PUBLIC_SUPABASE_ANON_KEY", originalEnv.genericAnon);
    restore("SUPABASE_SERVICE_ROLE_KEY", originalEnv.genericService);
    restore("NEXT_PUBLIC_ZOON_SUPABASE_URL", originalEnv.zoonUrl);
    restore("NEXT_PUBLIC_ZOON_SUPABASE_ANON_KEY", originalEnv.zoonAnon);
    restore("ZOON_SUPABASE_SERVICE_ROLE_KEY", originalEnv.zoonService);
  });

  it("fails closed when no verified token exists, regardless of spoofed identity headers", async () => {
    const request = makeRequest({
      "x-user-id": "attacker-selected-user",
      "x-admin-id": "attacker-selected-admin",
    });

    await expect(getCurrentUserId(request)).resolves.toBeNull();
    await expect(getCurrentAdminId(request)).resolves.toBeNull();
    expect(mockedCreateClient).not.toHaveBeenCalled();
    expect(mockGetSupabaseAdmin).not.toHaveBeenCalled();
  });

  it("verifies Bearer tokens against the Zoon URL and anon key, ignoring generic Remony settings", async () => {
    const request = makeRequest({
      authorization: "Bearer valid-zoon-access-token",
      "x-user-id": "attacker-selected-user",
    });

    await expect(getCurrentUserId(request)).resolves.toBe("zoon-user-1");
    expect(mockedCreateClient).toHaveBeenCalledWith(
      "https://zoon-project.supabase.co",
      "zoon-anon-key",
      expect.any(Object)
    );
    expect(mockGetUser).toHaveBeenCalledWith("valid-zoon-access-token");
  });

  it("rejects invalid Zoon tokens", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "invalid token" },
    });
    const request = makeRequest({
      authorization: "Bearer invalid-access-token",
    });

    await expect(getCurrentUserId(request)).resolves.toBeNull();
  });

  it("does not fall back to a cookie when an explicit Authorization header is malformed", async () => {
    const request = makeRequest({
      authorization: "Basic malformed-header",
      cookie: "sb-zoon-project-auth-token=valid-cookie-token",
    });

    await expect(getCurrentUserId(request)).resolves.toBeNull();
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("accepts only the cookie namespace of the configured Zoon project", async () => {
    const zoonRequest = makeRequest({
      cookie: "sb-zoon-project-auth-token=zoon-cookie-token",
    });
    await expect(getCurrentUserId(zoonRequest)).resolves.toBe("zoon-user-1");
    expect(mockGetUser).toHaveBeenCalledWith("zoon-cookie-token");

    jest.clearAllMocks();
    const otherProjectRequest = makeRequest({
      cookie: "sb-remony-project-auth-token=remony-cookie-token",
    });
    await expect(getCurrentUserId(otherProjectRequest)).resolves.toBeNull();
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("reassembles numbered Zoon session-cookie chunks", async () => {
    const encoded = `base64-${btoa(
      JSON.stringify({ access_token: "chunked-zoon-token" })
    )}`;
    const splitAt = Math.floor(encoded.length / 2);
    const request = makeRequest({
      cookie: [
        `sb-zoon-project-auth-token.0=${encoded.slice(0, splitAt)}`,
        `sb-zoon-project-auth-token.1=${encoded.slice(splitAt)}`,
      ].join("; "),
    });

    await expect(getCurrentUserId(request)).resolves.toBe("zoon-user-1");
    expect(mockGetUser).toHaveBeenCalledWith("chunked-zoon-token");
  });

  it("rejects incomplete numbered Zoon session-cookie chunks", async () => {
    const request = makeRequest({
      cookie: [
        "sb-zoon-project-auth-token.0=first-half",
        "sb-zoon-project-auth-token.2=third-half",
      ].join("; "),
    });

    await expect(getCurrentUserId(request)).resolves.toBeNull();
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("decodes URL-encoded numbered Zoon session-cookie chunks individually before joining", async () => {
    const encoded = `base64-${btoa(
      JSON.stringify({ access_token: "url-encoded-chunk-token" })
    )}`;
    const chunk0 = encodeURIComponent(encoded.slice(0, 20));
    const chunk1 = encodeURIComponent(encoded.slice(20));
    const request = makeRequest({
      cookie: [
        `sb-zoon-project-auth-token.0=${chunk0}`,
        `sb-zoon-project-auth-token.1=${chunk1}`,
      ].join("; "),
    });

    await expect(getCurrentUserId(request)).resolves.toBe("zoon-user-1");
    expect(mockGetUser).toHaveBeenCalledWith("url-encoded-chunk-token");
  });

  it("resolves admin records through the Zoon server-only admin client", async () => {
    const request = makeRequest({
      authorization: "Bearer valid-zoon-access-token",
    });

    await expect(getCurrentAdminId(request)).resolves.toBe("zoon-admin-1");
    expect(mockGetSupabaseAdmin).toHaveBeenCalledTimes(1);
    expect(mockMaybeSingle).toHaveBeenCalledTimes(1);
  });

  it("does not authorize missing or inactive Zoon admin records", async () => {
    mockMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
    const request = makeRequest({
      authorization: "Bearer valid-zoon-access-token",
    });

    await expect(getCurrentAdminId(request)).resolves.toBeNull();
  });

  it("reuses one verified Zoon identity for user and admin resolution in the same request", async () => {
    const request = makeRequest({
      authorization: "Bearer valid-zoon-access-token",
    });

    await expect(getCurrentUserId(request)).resolves.toBe("zoon-user-1");
    await expect(getCurrentAdminId(request)).resolves.toBe("zoon-admin-1");

    expect(mockedCreateClient).toHaveBeenCalledTimes(1);
    expect(mockGetUser).toHaveBeenCalledTimes(1);
  });
});
