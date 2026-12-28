const mockGetSession = jest.fn();
const mockRefreshSession = jest.fn();
const mockGetZoonBrowserClient = jest.fn(() => ({
  auth: {
    getSession: mockGetSession,
    refreshSession: mockRefreshSession,
  },
}));

jest.mock("@/lib/supabase/zoon-browser", () => ({
  getZoonBrowserClient: () => mockGetZoonBrowserClient(),
}));

import {
  fetchWithZoonSession,
  resetZoonSessionRefreshForTests,
} from "@/lib/auth/fetch-with-zoon-session";

describe("fetchWithZoonSession", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    resetZoonSessionRefreshForTests();
    global.fetch = jest.fn();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it("returns local 401 without calling fetch when no Zoon session exists", async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });

    const response = await fetchWithZoonSession("/api/platform/users/directory", {
      method: "GET",
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "AUTH_REQUIRED",
      code: "AUTH_REQUIRED",
    });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockRefreshSession).not.toHaveBeenCalled();
  });

  it("refreshes an expiring session once before calling fetch", async () => {
    const expiredAt = Math.floor(Date.now() / 1000) - 60;
    const futureAt = Math.floor(Date.now() / 1000) + 3600;
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "old-token", expires_at: expiredAt } },
    });
    mockRefreshSession.mockResolvedValue({
      data: { session: { access_token: "new-token", expires_at: futureAt } },
      error: null,
    });
    (global.fetch as jest.Mock).mockResolvedValue(
      new Response(JSON.stringify({ users: [] }), { status: 200 })
    );

    const response = await fetchWithZoonSession("/api/platform/users/directory", {
      method: "GET",
    });

    expect(response.status).toBe(200);
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("does not hit fetch when refreshing an expired session fails", async () => {
    const expiredAt = Math.floor(Date.now() / 1000) - 60;
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "old-token", expires_at: expiredAt } },
    });
    mockRefreshSession.mockResolvedValue({
      data: { session: null },
      error: new Error("refresh failed"),
    });

    const response = await fetchWithZoonSession("/api/platform/users/directory", {
      method: "GET",
    });

    expect(response.status).toBe(401);
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("retries at most once on 401 when refresh returns a new access token", async () => {
    const futureAt = Math.floor(Date.now() / 1000) + 3600;
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "token-1", expires_at: futureAt } },
    });
    mockRefreshSession.mockResolvedValue({
      data: { session: { access_token: "token-2", expires_at: futureAt } },
      error: null,
    });
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const response = await fetchWithZoonSession("/api/platform/users/directory", {
      method: "GET",
    });

    expect(response.status).toBe(200);
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("does not retry on 401 when refresh returns the same token", async () => {
    const futureAt = Math.floor(Date.now() / 1000) + 3600;
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "token-1", expires_at: futureAt } },
    });
    mockRefreshSession.mockResolvedValue({
      data: { session: { access_token: "token-1", expires_at: futureAt } },
      error: null,
    });
    (global.fetch as jest.Mock).mockResolvedValue(new Response(null, { status: 401 }));

    const response = await fetchWithZoonSession("/api/platform/users/directory", {
      method: "GET",
    });

    expect(response.status).toBe(401);
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});
