import {
  EntitlementTokenPayload,
  SignedEntitlementTokenService,
} from "./signed-entitlement-token-service";

describe("SignedEntitlementTokenService — pinned trust requirement", () => {
  const payload: EntitlementTokenPayload = {
    token_id: "550e8400-e29b-41d4-a716-446655440000",
    schema_version: "3.2",
    developer_id: "developer_test",
    company_id: "550e8400-e29b-41d4-a716-446655440001",
    tenant_id: "tenant_test",
    product_id: "product_test",
    artifact_id: "550e8400-e29b-41d4-a716-446655440002",
    capabilities: ["agent.run"],
    commercial_state: "ACTIVE",
    security_state: "CLEAR",
    offline_policy: {
      tier: "PROFESSIONAL",
      offline_grace_hours: 72,
      allow_offline_execution: true,
    },
    issued_at: "2026-12-05T00:00:00.000Z",
    expires_at: "2027-12-05T00:00:00.000Z",
    last_online_sync: "2026-12-05T00:00:00.000Z",
  };

  it("does not expose a process-local implicit signing key", () => {
    expect(() => SignedEntitlementTokenService.getSigningKeyPair())
      .toThrow("PINNED_MOTHER_CORE_TRUST_PROVIDER_REQUIRED");
  });

  it("does not issue entitlement tokens before an independent trust provider is configured", () => {
    expect(() => SignedEntitlementTokenService.issueSignedToken(payload))
      .toThrow("PINNED_MOTHER_CORE_TRUST_PROVIDER_REQUIRED");
  });

  it("rejects otherwise valid tokens when their only trust anchor is embedded in the token", () => {
    const result = SignedEntitlementTokenService.verifySignedTokenLocally({
      payload,
      ed25519_signature: "a".repeat(128),
      mother_core_public_key_pem: "-----BEGIN PUBLIC KEY-----\\ncaller supplied\\n-----END PUBLIC KEY-----",
      key_id: "caller-controlled-key",
    });

    expect(result.valid).toBe(false);
    expect(result.code).toBe("TRUST_ANCHOR_REQUIRED");
  });
});
