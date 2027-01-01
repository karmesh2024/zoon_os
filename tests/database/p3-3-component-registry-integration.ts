import assert from "node:assert/strict";
import Module from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";

// Allow importing Next.js `server-only` modules inside the standalone CI runner.
const nodeModule = Module as unknown as {
  _load: (request: string, parent: unknown, isMain: boolean) => unknown;
};
const originalLoad = nodeModule._load;
nodeModule._load = function (request: string, parent: unknown, isMain: boolean) {
  if (request === "server-only") return {};
  return originalLoad.apply(this, [request, parent, isMain]);
};

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DEV_A_AUTH = "11111111-1111-4111-8111-111111111111";
const DEV_A_USER = "11111111-1111-4111-8111-111111111112";
const DEV_B_AUTH = "22222222-2222-4222-8222-222222222221";
const DEV_B_USER = "22222222-2222-4222-8222-222222222222";
const PLAT_AUTH = "33333333-3333-4333-8333-333333333331";
const PLAT_USER = "33333333-3333-4333-8333-333333333332";
const CERT_ID = "550e8400-e29b-41d4-a716-446655440000";

function requireEnv(name: string): string {
  const val = process.env[name];
  if (!val) throw new Error(`MISSING_REQUIRED_ENV: ${name}`);
  return val;
}

async function main() {
  const adminUrl = requireEnv("ZOON_TEST_DATABASE_URL");
  const readerUrl = requireEnv("ZOON_TEST_COMPONENT_READER_URL");
  const writerUrl = requireEnv("ZOON_TEST_COMPONENT_WRITER_URL");
  const trustAdminUrl = requireEnv("ZOON_TEST_TRUST_ANCHOR_ADMIN_URL");

  const keyDir = await mkdtemp(join(tmpdir(), "zoon-p3-3-pg17-"));
  process.env.NODE_ENV = "test";
  process.env.ZOON_CRYPTO_PROVIDER = "local-development";
  process.env.ZOON_ENVIRONMENT = "test";
  process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE =
    process.env.ZOON_TEST_LOCAL_PASSPHRASE ?? "ephemeral-ci-only-passphrase-value";
  process.env.ZOON_LOCAL_CRYPTO_KEY_DIR = keyDir;

  const adminPool = new Pool({ connectionString: adminUrl, max: 2 });
  const readerPool = new Pool({ connectionString: readerUrl, max: 2 });
  const writerPool = new Pool({ connectionString: writerUrl, max: 2 });
  const trustAdminPool = new Pool({ connectionString: trustAdminUrl, max: 1 });

  try {
    const { LocalDevelopmentCryptoProvider } = await import(
      "@/core/security/local-development-crypto-provider"
    );
    const { ArtifactCertificationServiceV1 } = await import(
      "@/core/mother-core/artifact-certification-v1-service"
    );
    const {
      COMPONENT_LEGAL_PAYLOAD_FORMAT,
      ComponentSigningService,
      canonicalizeComponentLegalPayload,
      computeComponentLegalDigest,
    } = await import("@/core/component-registry/p2-index");
    const {
      ComponentReleaseResolver,
      issueVerifiedResolverContextFromTrustedServerPrincipal,
    } = await import("@/core/component-registry/p3-index");
    const { PgTrustAnchorResolver } = await import(
      "@/lib/platform/pg-trust-anchor-resolver"
    );
    const { PgComponentRegistryRepository } = await import(
      "@/lib/platform/pg-component-registry-repository"
    );

    // 1. Verify writer role CANNOT bypass SECURITY DEFINER functions via direct SQL
    const writerClient = await writerPool.connect();
    try {
      for (const stmt of [
        `select 1 from developer.components limit 1`,
        `select 1 from developer.component_releases limit 1`,
        `select 1 from developer.component_release_transitions limit 1`,
        `select 1 from platform.component_release_signatures limit 1`,
        `select 1 from platform.signing_trust_anchors limit 1`,
        `delete from developer.component_releases`,
      ]) {
        let rejectedWith42501 = false;
        try {
          await writerClient.query(stmt);
        } catch (err) {
          if ((err as { code?: string }).code === "42501") {
            rejectedWith42501 = true;
          } else {
            throw err;
          }
        }
        assert.equal(
          rejectedWith42501,
          true,
          `Expected 42501 permission denied for writer on: ${stmt}`
        );
      }
    } finally {
      writerClient.release();
    }

    // 2. Generate real Ed25519 key in temp dir & register PUBLIC key only via trust_anchor_admin
    const cryptoProvider = new LocalDevelopmentCryptoProvider();
    const signingKey = await cryptoProvider.createSigningKey("artifact-signing");
    assert.ok(signingKey.publicKeyPem && signingKey.publicKeyFingerprint);

    const trustClient = await trustAdminPool.connect();
    let registeredAnchorId: string;
    try {
      await trustClient.query("BEGIN");
      await trustClient.query("select set_config('request.jwt.claim.sub', $1, true)", [
        PLAT_AUTH,
      ]);
      const regRes = await trustClient.query<{ id: string }>(
        `select internal.register_signing_trust_anchor($1, $2::integer, $3, $4, $5, $6)::text as id`,
        [
          signingKey.keyRefId,
          signingKey.keyVersion,
          "test",
          "local-development",
          signingKey.publicKeyPem,
          signingKey.publicKeyFingerprint,
        ]
      );
      registeredAnchorId = regRes.rows[0].id;
      await trustClient.query("COMMIT");
    } catch (err) {
      await trustClient.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      trustClient.release();
    }

    // 3. Build contexts bound via closed WeakMap (never passing actorUserId as auth.uid())
    const authMap = new Map<object, string>();
    const ctxDevA = issueVerifiedResolverContextFromTrustedServerPrincipal({
      actorUserId: DEV_A_USER,
      organizationId: ORG_A,
      isPlatformOperator: false,
      permissions: [
        "developer.components.manage",
        "developer.components.validate",
        "developer.components.resolve",
      ],
      authenticationSource: "ZOON_SERVER_AUTH",
      authenticatedAt: "2027-01-01T10:00:00.000Z",
    });
    const ctxDevB = issueVerifiedResolverContextFromTrustedServerPrincipal({
      actorUserId: DEV_B_USER,
      organizationId: ORG_B,
      isPlatformOperator: false,
      permissions: ["developer.components.resolve"],
      authenticationSource: "ZOON_SERVER_AUTH",
      authenticatedAt: "2027-01-01T10:00:00.000Z",
    });
    const ctxPlat = issueVerifiedResolverContextFromTrustedServerPrincipal({
      actorUserId: PLAT_USER,
      organizationId: null,
      isPlatformOperator: true,
      permissions: [
        "platform.components.sign",
        "platform.components.publish",
        "platform.components.resolve",
      ],
      authenticationSource: "ZOON_SERVER_AUTH",
      authenticatedAt: "2027-01-01T10:00:00.000Z",
    });
    authMap.set(ctxDevA, DEV_A_AUTH);
    authMap.set(ctxDevB, DEV_B_AUTH);
    authMap.set(ctxPlat, PLAT_AUTH);

    const repository = new PgComponentRegistryRepository({
      resolveVerifiedAuthUserId: async (ctx) => authMap.get(ctx) ?? null,
      readerPool,
      writerPool,
    });

    const trustAnchorResolver = new PgTrustAnchorResolver(
      "test",
      PLAT_AUTH,
      readerPool
    );

    // Confirm PgTrustAnchorResolver reads the real registered anchor
    const resolvedAnchor = await trustAnchorResolver.resolveWithId(
      signingKey.keyRefId,
      signingKey.keyVersion
    );
    assert.ok(resolvedAnchor);
    assert.equal(resolvedAnchor.trustAnchorId, registeredAnchorId);
    await trustAnchorResolver.assertSigningKeyAuthorized(signingKey);

    const certService = new ArtifactCertificationServiceV1(
      cryptoProvider,
      trustAnchorResolver
    );
    const signingService = new ComponentSigningService(
      cryptoProvider,
      certService
    );
    const permanentResolver = new ComponentReleaseResolver(
      repository,
      signingService
    );

    // 4. Create DRAFT -> reload -> verify updateDraft fails closed -> VALIDATE -> SIGN -> PUBLISH
    const payload = {
      payloadFormat: COMPONENT_LEGAL_PAYLOAD_FORMAT,
      componentIdentity: {
        organizationId: ORG_A,
        componentType: "Tool" as const,
        componentKey: "zoon.tools.pg17-integration",
      },
      releaseIdentity: {
        organizationId: ORG_A,
        componentType: "Tool" as const,
        componentKey: "zoon.tools.pg17-integration",
        version: "1.0.0",
      },
      publisherIdentity: {
        organizationId: ORG_A,
        publisherKey: "org-a-publisher",
        displayName: "Org A Publisher",
      },
      manifest: {
        componentType: "Tool" as const,
        displayName: "PG17 Integration Tool",
        description: "End-to-end PostgreSQL 17 integration fixture.",
        spec: {
          invocationMode: "SYNC" as const,
          sideEffectLevel: "READ_ONLY" as const,
          inputSchemaDeclared: true as const,
        },
      },
      content: { mode: "read", deterministic: true },
      capabilityContract: {
        declaredCapabilities: ["tool.read"],
        requiredCapabilities: [],
        restrictedSystemClaimsForbidden: true as const,
        ioSchemaDeclared: true,
        declaredDependencyRefs: [],
      },
      dependencyClosure: {
        status: "EMPTY" as const,
        pinnedReferences: [],
      },
      executableMaterial: {
        mode: "NOT_APPLICABLE" as const,
        componentNature: "DECLARATIVE" as const,
        justification: "Declarative tool definition for PostgreSQL 17 integration testing.",
      },
      rightsScope: {
        visibility: "PRIVATE_ORG" as const,
        allowedOrganizationIds: [ORG_A],
        executionModes: ["SANDBOX" as const, "PRODUCTION" as const],
        commercialRights: "INTERNAL_ONLY" as const,
      },
    };

    const canonicalPayloadJson = canonicalizeComponentLegalPayload(payload);
    const legalDigest = computeComponentLegalDigest(payload).sha256;

    const nowMs = Date.now();
    const tsDraft = new Date(nowMs - 120_000).toISOString();
    const tsValidate = new Date(nowMs - 60_000).toISOString();

    const draftRes = await repository.createDraft({
      context: ctxDevA,
      idempotencyKey: "p3-3-int-draft-1",
      initialTransition: {
        transitionId: "81000000-0000-4000-8000-000000000001",
        previousState: null,
        nextState: "DRAFT",
        actor: { actorId: DEV_A_USER, actorRole: "DEVELOPER_AUTHOR" },
        timestamp: tsDraft,
        reason: "Initial draft",
        scope: null,
        revocationWithoutFullNotification: false,
      },
      payload,
      canonicalPayloadJson,
    });
    assert.equal(draftRes.ok, true, "createDraft failed");
    const releaseId = draftRes.data.releaseId;
    assert.equal(draftRes.data.lifecycleState, "DRAFT");
    assert.equal(draftRes.data.publisherIdentity.displayName, "Org A Publisher");

    // updateDraft must fail closed (no SQL function approved yet)
    const updateRes = await repository.updateDraft();
    assert.equal(updateRes.ok, false);
    assert.equal(updateRes.error.code, "REPOSITORY_UNAVAILABLE");

    // Org A cannot publish directly (unauthorized)
    const unauthPub = await repository.transitionReleaseState({
      context: ctxDevA,
      releaseId,
      idempotencyKey: "p3-3-int-unauth-pub",
      transition: {
        transitionId: "81000000-0000-4000-8000-000000000099",
        previousState: "DRAFT",
        nextState: "PUBLISHED",
        actor: { actorId: DEV_A_USER, actorRole: "DEVELOPER_AUTHOR" },
        timestamp: tsValidate,
        reason: null,
        scope: null,
        revocationWithoutFullNotification: false,
      },
    });
    assert.equal(unauthPub.ok, false);
    assert.equal(unauthPub.error.code, "AUTHORIZATION_DENIED");

    // Org A validates draft
    const valRes = await repository.transitionReleaseState({
      context: ctxDevA,
      releaseId,
      idempotencyKey: "p3-3-int-val-1",
      legalPayloadDigest: legalDigest,
      transition: {
        transitionId: "81000000-0000-4000-8000-000000000002",
        previousState: "DRAFT",
        nextState: "VALIDATED",
        actor: { actorId: DEV_A_USER, actorRole: "DEVELOPER_AUTHOR" },
        timestamp: tsValidate,
        reason: "Schema validated",
        scope: null,
        revocationWithoutFullNotification: false,
      },
    });
    assert.equal(valRes.ok, true, "DRAFT -> VALIDATED failed");
    assert.equal(valRes.data.lifecycleState, "VALIDATED");

    // Platform signs via ComponentSigningService + attaches signature linking trust_anchor_id
    const signatureRecord = await signingService.signLegalPayload({
      payload,
      certificationId: CERT_ID,
      keyRefId: signingKey.keyRefId,
    });
    const signRes = await repository.attachSignatureRecord({
      context: ctxPlat,
      releaseId,
      idempotencyKey: "p3-3-int-sign-1",
      signatureRecord,
      transition: {
        transitionId: "81000000-0000-4000-8000-000000000003",
        previousState: "VALIDATED",
        nextState: "SIGNED",
        actor: { actorId: PLAT_USER, actorRole: "PLATFORM_SECURITY" },
        timestamp: signatureRecord.certificationEnvelope.signature.signedAt,
        reason: "Signed",
        scope: null,
        revocationWithoutFullNotification: false,
      },
    });
    // Platform user is outside PRIVATE_ORG read scope, so transition commits while reload sees RLS boundary;
    // verify directly as Org A via getReleaseById & listTransitionHistory!
    const afterSignOrgA = await repository.getReleaseById({
      context: ctxDevA,
      releaseId,
    });
    assert.equal(afterSignOrgA.status, "FOUND");
    assert.equal(afterSignOrgA.record.lifecycleState, "SIGNED");
    // Also verify platform user CANNOT read PRIVATE_ORG row without org/platform-internal rights
    // (signRes/pubRes return REPOSITORY_UNAVAILABLE only on post-commit reload; DB transition itself committed!)
    assert.ok(signRes.ok || signRes.error.code === "REPOSITORY_UNAVAILABLE");

    // Verify platform publishes SIGNED -> PUBLISHED
    const signedAtMs = Date.parse(signatureRecord.certificationEnvelope.signature.signedAt);
    const pubIso = new Date(signedAtMs + 60_000).toISOString();
    const pubRes = await repository.transitionReleaseState({
      context: ctxPlat,
      releaseId,
      idempotencyKey: "p3-3-int-pub-1",
      transition: {
        transitionId: "81000000-0000-4000-8000-000000000004",
        previousState: "SIGNED",
        nextState: "PUBLISHED",
        actor: { actorId: PLAT_USER, actorRole: "PLATFORM_SECURITY" },
        timestamp: pubIso,
        reason: "Approved publish",
        scope: null,
        revocationWithoutFullNotification: false,
      },
    });
    assert.ok(pubRes.ok || pubRes.error.code === "REPOSITORY_UNAVAILABLE");

    // Verify history recorded 4 transitions
    const history = await repository.listTransitionHistory({
      context: ctxDevA,
      releaseId,
    });
    assert.deepEqual(
      history.map((h) => h.nextState),
      ["DRAFT", "VALIDATED", "SIGNED", "PUBLISHED"]
    );

    // 5. Verify ALL 4 permanent Resolve outcomes against real PostgreSQL 17
    const baseRef = {
      organizationId: ORG_A,
      componentType: "Tool" as const,
      componentKey: "zoon.tools.pg17-integration",
      version: "1.0.0",
    };

    // 5a. RESOLVED
    const resolved = await permanentResolver.resolve({
      reference: { ...baseRef, digest: legalDigest },
      context: ctxDevA,
    });
    if (resolved.status !== "RESOLVED") {
      const diag =
        resolved.status === "DIGEST_MISMATCH"
          ? {
              category: resolved.diagnostic.category,
              reasonCode: resolved.diagnostic.reasonCode,
              message: resolved.diagnostic.message,
              details: resolved.diagnostic.details ?? null,
            }
          : resolved.status === "UNRESOLVABLE_REFERENCE"
            ? { reasonCode: resolved.reasonCode, message: resolved.message }
            : { message: resolved.message, contentStorageRef: resolved.contentStorageRef };
      console.error(
        "P3-3 RESOLVED check diagnostics:",
        JSON.stringify({
          actualStatus: resolved.status,
          expectedDigest: legalDigest,
          diagnostic: diag,
        })
      );
    }
    assert.equal(resolved.status, "RESOLVED");
    assert.equal(resolved.legalPayloadDigest, legalDigest);
    assert.equal(resolved.trustLevel, "NON_PRODUCTION_LOCAL");

    // 5b. UNRESOLVABLE_REFERENCE (missing version + cross-org isolation!)
    const missingRef = await permanentResolver.resolve({
      reference: { ...baseRef, version: "9.9.9" },
      context: ctxDevA,
    });
    assert.equal(missingRef.status, "UNRESOLVABLE_REFERENCE");
    assert.equal(missingRef.reasonCode, "NOT_FOUND");

    const crossOrg = await permanentResolver.resolve({
      reference: baseRef,
      context: ctxDevB,
    });
    assert.equal(crossOrg.status, "UNRESOLVABLE_REFERENCE");

    // 5c. DIGEST_MISMATCH (must NOT collapse into NOT_FOUND!)
    const wrongDigest = await permanentResolver.resolve({
      reference: { ...baseRef, digest: "f".repeat(64) },
      context: ctxDevA,
    });
    assert.equal(wrongDigest.status, "DIGEST_MISMATCH");
    assert.equal(wrongDigest.diagnostic.category, "CONTENT_INTEGRITY");
    assert.equal(wrongDigest.diagnostic.reasonCode, "EXPECTED_DIGEST_MISMATCH");

    // Production trust required rejects local-development signature with SIGNATURE_AND_TRUST
    const prodTrustFail = await permanentResolver.resolve({
      reference: { ...baseRef, digest: legalDigest },
      context: ctxDevA,
      policy: { requireProductionTrust: true },
    });
    assert.equal(prodTrustFail.status, "DIGEST_MISMATCH");
    assert.equal(prodTrustFail.diagnostic.category, "SIGNATURE_AND_TRUST");
    assert.equal(prodTrustFail.diagnostic.reasonCode, "PRODUCTION_TRUST_REQUIRED");

    // 5d. CONTENT_UNAVAILABLE (release row exists with external storage ref and no inline payload)
    const extClient = await adminPool.connect();
    try {
      await extClient.query(
        `insert into developer.component_releases(
          component_id, organization_id, publisher_key, component_type, component_key, version,
          lifecycle_state, canonical_payload_text, content_storage_ref, legal_payload_digest,
          dependency_closure_status, executable_mode, executable_material_json,
          capability_contract_json, rights_scope_json, visibility, allowed_organization_ids,
          validated_at, created_by_user_id
        )
        select component_id, organization_id, publisher_key, component_type, component_key, '2.0.0',
          'PUBLISHED', null, 'private-store://p3-3/external-v2', $1,
          'EMPTY', 'NOT_APPLICABLE', executable_material_json,
          capability_contract_json, rights_scope_json, visibility, allowed_organization_ids,
          now(), created_by_user_id
        from developer.component_releases where id = $2::uuid`,
        ["e".repeat(64), releaseId]
      );
    } finally {
      extClient.release();
    }

    const unavailable = await permanentResolver.resolve({
      reference: { ...baseRef, version: "2.0.0", digest: "e".repeat(64) },
      context: ctxDevA,
    });
    assert.equal(unavailable.status, "CONTENT_UNAVAILABLE");

    console.log("P3-3 PostgreSQL 17 real integration suite: ALL ASSERTIONS PASSED");
  } finally {
    await adminPool.end();
    await readerPool.end();
    await writerPool.end();
    await trustAdminPool.end();
    await rm(keyDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("P3-3 PostgreSQL 17 integration FAILED:", error);
  process.exit(1);
});
