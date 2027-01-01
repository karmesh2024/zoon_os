import "server-only";

import type { Pool, QueryResultRow } from "pg";
import type {
  ArtifactTrustAnchorResolver,
  PinnedArtifactTrustAnchor,
} from "@/core/mother-core/artifact-certification-v1-contract";
import type {
  CryptoEnvironment,
  CryptoKeyDescriptor,
} from "@/core/security/crypto-provider-contract";
import { withComponentReaderClient } from "./pg-component-registry-client";

/**
 * PostgreSQL-backed read-only implementation of `ArtifactTrustAnchorResolver` (P3-3).
 *
 * Reads ONLY public trust anchor metadata from `platform.signing_trust_anchors`
 * through the dedicated read-only `zoon_component_reader` principal and a
 * server-verified Zoon Auth subject UUID. Never exposes private keys and does
 * not add or mutate trust anchor lifecycle states.
 */

interface TrustAnchorRow extends QueryResultRow {
  id: string;
  issuer: "ZOON_CERTIFICATION_AUTHORITY";
  key_ref_id: string;
  key_version: number;
  algorithm: "ED25519_BASE64";
  purpose: "artifact-signing";
  environment: CryptoEnvironment;
  allowed_provider_id: string;
  public_key_pem: string;
  public_key_fingerprint: string;
  status: "ACTIVE" | "DEPRECATED" | "REVOKED";
}

const SELECT_TRUST_ANCHOR_SQL = `
  select
    id::text as id,
    issuer,
    key_ref_id,
    key_version,
    algorithm,
    purpose,
    environment,
    allowed_provider_id,
    public_key_pem,
    public_key_fingerprint,
    status
  from platform.signing_trust_anchors
  where key_ref_id = $1
    and key_version = $2::integer
    and environment = $3
  limit 1
`;

export interface ResolvedTrustAnchorWithId {
  readonly trustAnchorId: string;
  readonly allowedProviderId: string;
  readonly anchor: PinnedArtifactTrustAnchor;
}

function mapTrustAnchorRow(row: TrustAnchorRow): ResolvedTrustAnchorWithId {
  return {
    trustAnchorId: row.id,
    allowedProviderId: row.allowed_provider_id,
    anchor: {
      issuer: row.issuer,
      keyRefId: row.key_ref_id,
      keyVersion: Number(row.key_version),
      algorithm: row.algorithm,
      purpose: row.purpose,
      status: row.status,
      environment: row.environment,
      publicKeyPem: row.public_key_pem,
      publicKeyFingerprint: row.public_key_fingerprint,
    },
  };
}

export class PgTrustAnchorResolver implements ArtifactTrustAnchorResolver {
  constructor(
    private readonly environment: CryptoEnvironment,
    private readonly verifiedAuthUserId: string,
    private readonly readerPool?: Pool
  ) {}

  public async resolveWithId(
    keyRefId: string,
    keyVersion: number,
    environmentOverride?: CryptoEnvironment
  ): Promise<ResolvedTrustAnchorWithId | null> {
    if (
      typeof keyRefId !== "string" ||
      keyRefId.trim().length < 2 ||
      !Number.isSafeInteger(keyVersion) ||
      keyVersion < 1
    ) {
      return null;
    }

    const targetEnv = environmentOverride ?? this.environment;

    return withComponentReaderClient(
      this.verifiedAuthUserId,
      async (client) => {
        const res = await client.query<TrustAnchorRow>(
          SELECT_TRUST_ANCHOR_SQL,
          [keyRefId, keyVersion, targetEnv]
        );
        const row = res.rows[0];
        if (!row) {
          return null;
        }
        if (row.public_key_pem.toUpperCase().includes("PRIVATE KEY")) {
          throw new Error("TRUST_ANCHOR_CONTAINS_FORBIDDEN_PRIVATE_KEY");
        }
        return mapTrustAnchorRow(row);
      },
      this.readerPool
    );
  }

  public async resolve(
    keyRefId: string,
    keyVersion: number
  ): Promise<PinnedArtifactTrustAnchor | null> {
    const resolved = await this.resolveWithId(keyRefId, keyVersion, this.environment);
    return resolved ? resolved.anchor : null;
  }

  public async assertSigningKeyAuthorized(
    descriptor: CryptoKeyDescriptor
  ): Promise<PinnedArtifactTrustAnchor> {
    if (
      descriptor.status !== "ACTIVE" ||
      descriptor.purpose !== "artifact-signing" ||
      descriptor.algorithm !== "ED25519_BASE64" ||
      descriptor.environment !== this.environment ||
      !descriptor.publicKeyPem ||
      !descriptor.publicKeyFingerprint
    ) {
      throw new Error("TRUST_ANCHOR_SIGNING_KEY_DESCRIPTOR_INVALID");
    }

    const resolved = await this.resolveWithId(
      descriptor.keyRefId,
      descriptor.keyVersion,
      descriptor.environment
    );
    if (!resolved) {
      throw new Error("TRUST_ANCHOR_NOT_FOUND");
    }

    const { anchor, allowedProviderId } = resolved;
    if (
      anchor.status !== "ACTIVE" ||
      anchor.issuer !== "ZOON_CERTIFICATION_AUTHORITY" ||
      anchor.algorithm !== descriptor.algorithm ||
      anchor.purpose !== descriptor.purpose ||
      anchor.environment !== descriptor.environment ||
      anchor.publicKeyPem !== descriptor.publicKeyPem ||
      anchor.publicKeyFingerprint !== descriptor.publicKeyFingerprint ||
      allowedProviderId !== descriptor.providerId
    ) {
      throw new Error("TRUST_ANCHOR_AUTHORIZATION_MISMATCH");
    }

    return anchor;
  }
}
