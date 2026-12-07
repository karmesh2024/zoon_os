import { POST } from "./route";

describe("legacy MTS demo containment", () => {
  it("fails closed without resolving caller-supplied identity or tenant context", async () => {
    const response = await POST();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toMatchObject({
      success: false,
      error: "ZOON_CANONICAL_AUTHORITY_REQUIRED",
    });
  });
});
