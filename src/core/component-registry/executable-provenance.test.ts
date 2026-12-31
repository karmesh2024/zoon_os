import { validateExecutableMaterial } from "./executable-provenance";

const ORG_ID = "bb5764cc-3dc1-428b-9bf1-efb0b7623a41";
const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const HASH_C = "c".repeat(64);
const HASH_D = "d".repeat(64);

function validExecutableFixture() {
  return {
    mode: "EXECUTABLE" as const,
    sourceDigest: HASH_A,
    artifactDigest: HASH_B,
    builderIdentity: {
      builderId: "zoon-ci-builder-01",
      builderType: "CI_RUNNER" as const,
      trustDomain: "zoon.build.eu",
    },
    toolchainIdentity: {
      name: "typescript-compiler",
      version: "5.9.0",
      digest: HASH_C,
    },
    buildDependencyReferences: [
      {
        referenceKind: "COMPONENT_RELEASE" as const,
        identifier: "zoon.tools.helper",
        version: "1.0.0",
        digest: HASH_D,
        componentRef: {
          organizationId: ORG_ID,
          componentType: "Tool" as const,
          componentKey: "zoon.tools.helper",
          version: "1.0.0",
          digest: HASH_D,
        },
      },
      {
        referenceKind: "TOOLCHAIN_PACKAGE" as const,
        identifier: "zod",
        version: "4.4.3",
        digest: HASH_C,
      },
    ],
    provenanceAttestation: {
      format: "SLSA_V1" as const,
      issuer: "zoon.attestation.authority",
      subjectDigest: HASH_B,
      issuedAt: "2026-12-31T12:00:00.000Z",
      attestationDigest: HASH_A,
      statementRef: "attestation/stmt-001",
    },
  };
}

describe("Component Registry v1.2 — P2 ExecutableMaterial & Provenance", () => {
  it("accepts declarative NOT_APPLICABLE material with explicit justification", () => {
    const result = validateExecutableMaterial({
      mode: "NOT_APPLICABLE",
      componentNature: "DECLARATIVE",
      justification: "Pure declarative prompt and policy definition with no compiled binary.",
    });
    expect(result.ok).toBe(true);
  });

  it("rejects NOT_APPLICABLE without justification or with executable fields mixed in", () => {
    expect(
      validateExecutableMaterial({
        mode: "NOT_APPLICABLE",
        componentNature: "DECLARATIVE",
        justification: "short",
      }).ok
    ).toBe(false);

    expect(
      validateExecutableMaterial({
        mode: "NOT_APPLICABLE",
        componentNature: "DECLARATIVE",
        justification: "Declarative component with unexpected artifact digest.",
        artifactDigest: HASH_B,
      }).ok
    ).toBe(false);
  });

  it("accepts complete EXECUTABLE material with consistent digests and references", () => {
    const result = validateExecutableMaterial(validExecutableFixture());
    expect(result.ok).toBe(true);
  });

  it("rejects inconsistent subjectDigest, mismatched dependency digest, missing componentRef, and duplicate dependencies", () => {
    const badSubject = validExecutableFixture();
    badSubject.provenanceAttestation.subjectDigest = HASH_C;
    expect(validateExecutableMaterial(badSubject).ok).toBe(false);

    const badDepDigest = validExecutableFixture();
    badDepDigest.buildDependencyReferences[0].digest = HASH_A;
    expect(validateExecutableMaterial(badDepDigest).ok).toBe(false);

    const missingRef = validExecutableFixture();
    delete (missingRef.buildDependencyReferences[0] as { componentRef?: unknown }).componentRef;
    expect(validateExecutableMaterial(missingRef).ok).toBe(false);

    const duplicateDep = validExecutableFixture();
    duplicateDep.buildDependencyReferences.push({
      ...duplicateDep.buildDependencyReferences[1],
    });
    expect(validateExecutableMaterial(duplicateDep).ok).toBe(false);
  });

  it("rejects incomplete executable provenance missing required v1.2 fields", () => {
    const missingToolchain = validExecutableFixture();
    delete (missingToolchain as { toolchainIdentity?: unknown }).toolchainIdentity;
    expect(validateExecutableMaterial(missingToolchain).ok).toBe(false);
  });
});
