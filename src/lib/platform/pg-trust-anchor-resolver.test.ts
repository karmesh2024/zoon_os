jest.mock("server-only", () => ({}));

import type { Pool, PoolClient } from "pg";
import { PgTrustAnchorResolver } from "./pg-trust-anchor-resolver";

const AUTH_UID = "4c47968d-8a55-4a75-81db-6e460da724d4";
const ANCHOR_ID = "70000000-0000-4000-8000-000000000001";
const FINGERPRINT = "a".repeat(64);
const PUBLIC_PEM = "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAtest\n-----END PUBLIC KEY-----";

function makeMockPool(rows: unknown[]) {
  const queries: Array<{ text: string; params?: unknown[] }> = [];
  const release = jest.fn();
  const client = {
    query: jest.fn(async (text: string, params?: unknown[]) => {
      queries.push({ text, params });
      if (text.includes("from platform.signing_trust_anchors")) {
        return { rows };
      }
      return { rows: [] };
    }),
    release,
  } as unknown as PoolClient;

  const pool = {
    connect: jest.fn(async () => client),
  } as unknown as Pool;

  return { pool, queries, release };
}

function makeRow(overrides?: Record<string, unknown>) {
  return {
    id: ANCHOR_ID,
    issuer: "ZOON_CERTIFICATION_AUTHORITY",
    key_ref_id: "zoon-key-1",
    key_version: 1,
    algorithm: "ED25519_BASE64",
    purpose: "artifact-signing",
    environment: "test",
    allowed_provider_id: "local-development",
    public_key_pem: PUBLIC_PEM,
    public_key_fingerprint: FINGERPRINT,
    status: "ACTIVE",
    ...overrides,
  };
}

describe("PgTrustAnchorResolver (P3-3)", () => {
  it("resolves active public trust anchor inside a READ ONLY transaction scoped by auth subject and environment", async () => {
    const { pool, queries, release } = makeMockPool([makeRow()]);
    const resolver = new PgTrustAnchorResolver("test", AUTH_UID, pool);

    const anchor = await resolver.resolve("zoon-key-1", 1);
    expect(anchor).toEqual({
      issuer: "ZOON_CERTIFICATION_AUTHORITY",
      keyRefId: "zoon-key-1",
      keyVersion: 1,
      algorithm: "ED25519_BASE64",
      purpose: "artifact-signing",
      status: "ACTIVE",
      environment: "test",
      publicKeyPem: PUBLIC_PEM,
      publicKeyFingerprint: FINGERPRINT,
    });
    expect(queries[0].text).toBe("BEGIN READ ONLY");
    expect(queries[1].params).toEqual([AUTH_UID]);
    expect(queries[2].params).toEqual(["zoon-key-1", 1, "test"]);
    expect(queries[3].text).toBe("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("returns null on invalid lookup parameters or missing row without leaking errors", async () => {
    const { pool } = makeMockPool([]);
    const resolver = new PgTrustAnchorResolver("test", AUTH_UID, pool);

    await expect(resolver.resolve("x", 1)).resolves.toBeNull();
    await expect(resolver.resolve("zoon-key-1", 0)).resolves.toBeNull();
    await expect(resolver.resolve("zoon-key-missing", 1)).resolves.toBeNull();
  });

  it("rejects rows containing forbidden PRIVATE KEY material", async () => {
    const { pool, queries } = makeMockPool([
      makeRow({ public_key_pem: "-----BEGIN PRIVATE KEY-----\nbad" }),
    ]);
    const resolver = new PgTrustAnchorResolver("test", AUTH_UID, pool);

    await expect(resolver.resolve("zoon-key-1", 1)).rejects.toThrow(
      "TRUST_ANCHOR_CONTAINS_FORBIDDEN_PRIVATE_KEY"
    );
    expect(queries[queries.length - 1].text).toBe("ROLLBACK");
  });

  it("authorizes matching ACTIVE descriptor and rejects provider, status, environment, or fingerprint mismatch", async () => {
    const baseDescriptor = {
      keyRefId: "zoon-key-1",
      providerId: "local-development",
      environment: "test" as const,
      purpose: "artifact-signing" as const,
      algorithm: "ED25519_BASE64" as const,
      keyVersion: 1,
      publicKeyPem: PUBLIC_PEM,
      publicKeyFingerprint: FINGERPRINT,
      status: "ACTIVE" as const,
      createdAt: "2027-01-01T00:00:00.000Z",
    };

    const okPool = makeMockPool([makeRow()]);
    await expect(
      new PgTrustAnchorResolver("test", AUTH_UID, okPool.pool).assertSigningKeyAuthorized(
        baseDescriptor
      )
    ).resolves.toMatchObject({ keyRefId: "zoon-key-1", status: "ACTIVE" });

    const wrongProvider = makeMockPool([makeRow({ allowed_provider_id: "other-provider" })]);
    await expect(
      new PgTrustAnchorResolver("test", AUTH_UID, wrongProvider.pool).assertSigningKeyAuthorized(
        baseDescriptor
      )
    ).rejects.toThrow("TRUST_ANCHOR_AUTHORIZATION_MISMATCH");

    const revokedAnchor = makeMockPool([makeRow({ status: "REVOKED" })]);
    await expect(
      new PgTrustAnchorResolver("test", AUTH_UID, revokedAnchor.pool).assertSigningKeyAuthorized(
        baseDescriptor
      )
    ).rejects.toThrow("TRUST_ANCHOR_AUTHORIZATION_MISMATCH");

    const wrongFingerprint = makeMockPool([makeRow({ public_key_fingerprint: "b".repeat(64) })]);
    await expect(
      new PgTrustAnchorResolver("test", AUTH_UID, wrongFingerprint.pool).assertSigningKeyAuthorized(
        baseDescriptor
      )
    ).rejects.toThrow("TRUST_ANCHOR_AUTHORIZATION_MISMATCH");

    await expect(
      new PgTrustAnchorResolver("production", AUTH_UID, okPool.pool).assertSigningKeyAuthorized(
        baseDescriptor
      )
    ).rejects.toThrow("TRUST_ANCHOR_SIGNING_KEY_DESCRIPTOR_INVALID");
  });
});
