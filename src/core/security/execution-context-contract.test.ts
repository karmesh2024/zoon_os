import { ExecutionAuthorityError } from "./execution-context-contract";
import type { ExecutionContext } from "./execution-context-contract";

// This assignment must remain impossible outside the module that owns the
// private unique-symbol brand. TypeScript validates the expected error.
// @ts-expect-error A caller cannot structurally construct a trusted context.
const forgedContext: ExecutionContext = {
  version: 1,
  contextId: "client-controlled",
  principal: {
    kind: "human",
    subject: "client-user",
    authProjectRef: "client-project",
  },
  scope: {
    kind: "tenant",
    organizationId: "org-a",
    projectId: "project-a",
    tenantId: "tenant-a",
    resourceOwnerId: "tenant-a",
  },
  membership: {
    organizationMembershipId: "membership-a",
    organizationMembershipVersion: 1,
  },
  roleKeys: ["OWNER"],
  permissionKeys: ["*"],
  entitlements: [],
  capability: "admin",
  policyVersion: "client-policy",
  audience: "business-domain-api",
  correlationId: "client-correlation",
  issuedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
};

describe("ExecutionContext type contract", () => {
  it("uses stable authority error codes", () => {
    const error = new ExecutionAuthorityError("CANONICAL_IDENTITY_UNAVAILABLE");
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("CANONICAL_IDENTITY_UNAVAILABLE");
    expect(error.message).toBe("CANONICAL_IDENTITY_UNAVAILABLE");
  });

  it("does not expose a public context constructor", () => {
    expect(typeof ExecutionAuthorityError).toBe("function");
    // The forged object is intentionally never used as an authority value.
    expect(forgedContext.contextId).toBe("client-controlled");
  });
});
