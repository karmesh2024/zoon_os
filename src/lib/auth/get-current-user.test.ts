import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

const mockGetUser = jest.fn();
const mockMaybeSingle = jest.fn();

jest.mock("@supabase/supabase-js", () => ({
  createClient: jest.fn(),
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
  const query: {
    select: jest.Mock;
    eq: jest.Mock;
    maybeSingle: jest.Mock;
  } = {
    select: jest.fn(),
    eq: jest.fn(),
    maybeSingle: mockMaybeSingle,
  };

  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);

  return query;
}

describe("get-current-user request identity contract", () => {
  const originalEnv = {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test-project.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-test-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-test-key";

    mockGetUser.mockResolvedValue({
      data: { user: { id: "verified-user-1" } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: { id: "active-admin-1" },
      error: null,
    });

    mockedCreateClient.mockImplementation((_url: string, key: string) => {
      if (key === "service-role-test-key") {
        const query = makeAdminQuery();
        return {
          from: jest.fn(() => ({
            select: query.select,
          })),
        };
      }

      return {
        auth: {
          getUser: mockGetUser,
        },
      };
    });
  });

  afterAll(() => {
    if (originalEnv.supabaseUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalEnv.supabaseUrl;
    }

    if (originalEnv.anonKey === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalEnv.anonKey;
    }

    if (originalEnv.serviceRoleKey === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalEnv.serviceRoleKey;
    }
  });

  it("fails closed when no verified token exists, regardless of spoofed identity headers", async () => {
    const request = makeRequest({
      "x-user-id": "attacker-selected-user",
      "x-admin-id": "attacker-selected-admin",
    });

    await expect(getCurrentUserId(request)).resolves.toBeNull();
    await expect(getCurrentAdminId(request)).resolves.toBeNull();
    expect(mockedCreateClient).not.toHaveBeenCalled();
  });

  it("returns the Supabase-verified user and ignores client-supplied identity headers", async () => {
    const request = makeRequest({
      authorization: "Bearer valid-access-token",
      "x-user-id": "attacker-selected-user",
    });

    await expect(getCurrentUserId(request)).resolves.toBe("verified-user-1");
    expect(mockGetUser).toHaveBeenCalledTimes(1);
    expect(mockGetUser).toHaveBeenCalledWith("valid-access-token");
  });

  it("rejects an invalid Bearer token returned as unverified by Supabase", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "invalid token" },
    });
    const request = makeRequest({
      authorization: "Bearer invalid-access-token",
    });

    await expect(getCurrentUserId(request)).resolves.toBeNull();
    expect(mockGetUser).toHaveBeenCalledWith("invalid-access-token");
  });

  it("rejects a stale Bearer token instead of switching to a valid cookie identity", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: "expired token" },
    });
    const cookie = encodeURIComponent(
      JSON.stringify({ access_token: "valid-cookie-token" })
    );
    const request = makeRequest({
      authorization: "Bearer stale-access-token",
      cookie: `sb-test-project-auth-token=${cookie}`,
    });

    await expect(getCurrentUserId(request)).resolves.toBeNull();
    expect(mockGetUser).toHaveBeenCalledTimes(1);
    expect(mockGetUser).toHaveBeenCalledWith("stale-access-token");
  });

  it("does not fall back to a valid cookie when an Authorization header is malformed", async () => {
    const cookie = encodeURIComponent(
      JSON.stringify({ access_token: "cookie-access-token" })
    );
    const request = makeRequest({
      authorization: "Basic malformed-header",
      cookie: `sb-test-project-auth-token=${cookie}`,
    });

    await expect(getCurrentUserId(request)).resolves.toBeNull();
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("verifies a standard Supabase session cookie", async () => {
    const cookie = encodeURIComponent(
      JSON.stringify({ access_token: "cookie-access-token" })
    );
    const request = makeRequest({
      cookie: `sb-test-project-auth-token=${cookie}`,
    });

    await expect(getCurrentUserId(request)).resolves.toBe("verified-user-1");
    expect(mockGetUser).toHaveBeenCalledWith("cookie-access-token");
  });

  it("reassembles numbered base64 session-cookie chunks before verification", async () => {
    const encoded = `base64-${btoa(
      JSON.stringify({ access_token: "chunked-cookie-token" })
    )}`;
    const splitAt = Math.floor(encoded.length / 2);
    const request = makeRequest({
      cookie: [
        `sb-test-project-auth-token.0=${encoded.slice(0, splitAt)}`,
        `sb-test-project-auth-token.1=${encoded.slice(splitAt)}`,
      ].join("; "),
    });

    await expect(getCurrentUserId(request)).resolves.toBe("verified-user-1");
    expect(mockGetUser).toHaveBeenCalledWith("chunked-cookie-token");
  });

  it("reuses one verified identity when user and admin identity are requested for the same request", async () => {
    const request = makeRequest({
      authorization: "Bearer valid-access-token",
    });

    await expect(getCurrentUserId(request)).resolves.toBe("verified-user-1");
    await expect(getCurrentAdminId(request)).resolves.toBe("active-admin-1");

    expect(mockGetUser).toHaveBeenCalledTimes(1);
    expect(mockMaybeSingle).toHaveBeenCalledTimes(1);
  });

  it("returns the admin record ID for a verified user with an active admin record", async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: { id: "active-admin-1" },
      error: null,
    });
    const request = makeRequest({
      authorization: "Bearer valid-access-token",
    });

    await expect(getCurrentAdminId(request)).resolves.toBe("active-admin-1");
    expect(mockGetUser).toHaveBeenCalledTimes(1);
    expect(mockGetUser).toHaveBeenCalledWith("valid-access-token");
    expect(mockMaybeSingle).toHaveBeenCalledTimes(1);
  });

  it("does not authorize an inactive or missing admin record", async () => {
    mockMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
    const request = makeRequest({
      authorization: "Bearer valid-access-token",
    });

    await expect(getCurrentAdminId(request)).resolves.toBeNull();
  });

  it("fails closed when the anon-key admin lookup is blocked by RLS", async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    mockMaybeSingle.mockResolvedValueOnce({
      data: null,
      error: { message: "row-level security denied" },
    });

    const request = makeRequest({
      authorization: "Bearer valid-access-token",
    });

    await expect(getCurrentAdminId(request)).resolves.toBeNull();

    expect(mockedCreateClient).toHaveBeenLastCalledWith(
      "https://test-project.supabase.co",
      "anon-test-key",
      expect.objectContaining({
        global: {
          headers: {
            Authorization: "Bearer valid-access-token",
          },
        },
      })
    );
  });
});
