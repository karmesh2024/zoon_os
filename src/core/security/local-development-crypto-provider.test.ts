jest.mock("server-only", () => ({}));

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalDevelopmentCryptoProvider } from "./local-development-crypto-provider";

describe("LocalDevelopmentCryptoProvider", () => {
  const originalEnv = {
    nodeEnv: process.env.NODE_ENV,
    provider: process.env.ZOON_CRYPTO_PROVIDER,
    zoonEnvironment: process.env.ZOON_ENVIRONMENT,
    passphrase: process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE,
    keyDir: process.env.ZOON_LOCAL_CRYPTO_KEY_DIR,
  };
  let keyDirectory: string;

  beforeAll(async () => {
    keyDirectory = await mkdtemp(join(tmpdir(), "zoon-crypto-provider-"));
    process.env.NODE_ENV = "test";
    process.env.ZOON_CRYPTO_PROVIDER = "local-development";
    process.env.ZOON_ENVIRONMENT = "test";
    process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE = "test-only-passphrase-long-enough";
    process.env.ZOON_LOCAL_CRYPTO_KEY_DIR = keyDirectory;
  });

  afterAll(async () => {
    await rm(keyDirectory, { recursive: true, force: true });
    if (originalEnv.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv.nodeEnv;
    if (originalEnv.provider === undefined) delete process.env.ZOON_CRYPTO_PROVIDER;
    else process.env.ZOON_CRYPTO_PROVIDER = originalEnv.provider;
    if (originalEnv.zoonEnvironment === undefined) delete process.env.ZOON_ENVIRONMENT;
    else process.env.ZOON_ENVIRONMENT = originalEnv.zoonEnvironment;
    if (originalEnv.passphrase === undefined) delete process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE;
    else process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE = originalEnv.passphrase;
    if (originalEnv.keyDir === undefined) delete process.env.ZOON_LOCAL_CRYPTO_KEY_DIR;
    else process.env.ZOON_LOCAL_CRYPTO_KEY_DIR = originalEnv.keyDir;
  });

  it("creates a real Ed25519 signing key and verifies signatures across provider instances", async () => {
    const provider = new LocalDevelopmentCryptoProvider();
    const key = await provider.createSigningKey("artifact-signing");
    const message = new TextEncoder().encode("zoon artifact bytes v1");
    const signature = await provider.sign(key.keyRefId, "artifact-signing", message);

    expect(key.publicKeyPem).toContain("BEGIN PUBLIC KEY");
    expect(signature.algorithm).toBe("ED25519_BASE64");
    expect(key.publicKeyFingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect((key as any).privateKeyPem).toBeUndefined();
    await expect(provider.verify(signature, key.publicKeyPem!, message)).resolves.toBe(true);
    await expect(
      provider.verify(signature, key.publicKeyPem!, new TextEncoder().encode("tampered"))
    ).resolves.toBe(false);

    const restartedProvider = new LocalDevelopmentCryptoProvider();
    const reloaded = await restartedProvider.getKeyDescriptor(key.keyRefId);
    expect(reloaded.publicKeyFingerprint).toBe(key.publicKeyFingerprint);
    const secondSignature = await restartedProvider.sign(key.keyRefId, "artifact-signing", message);
    await expect(restartedProvider.verify(secondSignature, reloaded.publicKeyPem!, message))
      .resolves.toBe(true);
  });

  it("rejects signing with the wrong key purpose", async () => {
    const provider = new LocalDevelopmentCryptoProvider();
    const key = await provider.createSigningKey("entitlement-signing");
    await expect(
      provider.sign(key.keyRefId, "artifact-signing", new Uint8Array([1, 2, 3]))
    ).rejects.toThrow("CRYPTO_KEY_PURPOSE_MISMATCH");
  });

  it("hashes exact bytes with SHA-256 known-answer output", async () => {
    const provider = new LocalDevelopmentCryptoProvider();
    const digest = await provider.sha256(new TextEncoder().encode("abc"));
    expect(digest).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("encrypts with AES-256-GCM and rejects tampering or a different context", async () => {
    const provider = new LocalDevelopmentCryptoProvider();
    const key = await provider.createEncryptionKey();
    const plaintext = new TextEncoder().encode("customer connection secret");
    const envelope = await provider.encrypt(key.keyRefId, plaintext, "connection:42");

    expect(envelope.algorithm).toBe("AES_256_GCM");
    expect(envelope.nonceBase64).toBeTruthy();
    expect(envelope.authTagBase64).toBeTruthy();

    const decrypted = await provider.decrypt(envelope, "connection:42");
    expect(Buffer.from(decrypted).toString("utf8")).toBe("customer connection secret");

    await expect(provider.decrypt(envelope, "connection:43"))
      .rejects.toThrow("CRYPTO_CIPHERTEXT_CONTEXT_MISMATCH");

    const tampered = {
      ...envelope,
      ciphertextBase64: Buffer.from("tampered ciphertext").toString("base64"),
    };
    await expect(provider.decrypt(tampered, "connection:42"))
      .rejects.toThrow("CRYPTO_CIPHERTEXT_AUTHENTICATION_FAILED");
  });

  it("does not create a replacement key when a reference is missing", async () => {
    const provider = new LocalDevelopmentCryptoProvider();
    await expect(provider.getKeyDescriptor("11111111-1111-4111-8111-111111111111"))
      .rejects.toThrow("CRYPTO_KEY_NOT_FOUND_OR_UNREADABLE");
  });

  it("refuses local provider configuration in production", () => {
    process.env.NODE_ENV = "production";
    expect(() => new LocalDevelopmentCryptoProvider())
      .toThrow("LOCAL_CRYPTO_PROVIDER_FORBIDDEN_IN_PRODUCTION");
    process.env.NODE_ENV = "test";
  });

  it("stores only encrypted key material on disk", async () => {
    const provider = new LocalDevelopmentCryptoProvider();
    const key = await provider.createSigningKey("revocation-signing");
    const stored = JSON.parse(
      await readFile(join(keyDirectory, `${key.keyRefId}.json`), "utf8")
    );
    expect(stored.ciphertextBase64).toBeTruthy();
    expect(stored.authTagBase64).toBeTruthy();
    expect(JSON.stringify(stored)).not.toContain("BEGIN PRIVATE KEY");
  });
});
