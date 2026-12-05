import { createHash } from "node:crypto";
import { RealCryptoEngine } from "./real-crypto-engine";

describe("RealCryptoEngine legacy fail-closed cryptography", () => {
  beforeEach(() => RealCryptoEngine.resetForTests());

  afterEach(() => RealCryptoEngine.resetForTests());

  it("does not create an implicit active key", () => {
    expect(() => RealCryptoEngine.getActiveKeyPair()).toThrow(
      "CRYPTO_ACTIVE_KEY_NOT_CONFIGURED"
    );
    expect(() => RealCryptoEngine.signEd25519("payload")).toThrow(
      "CRYPTO_ACTIVE_KEY_NOT_CONFIGURED"
    );
  });

  it("uses a real Ed25519 key and rejects modified data or malformed signatures", () => {
    const key = RealCryptoEngine.generateEd25519KeyPair("test-ed25519-key");
    const signed = RealCryptoEngine.signEd25519("canonical statement");

    expect(signed.signatureHex).toMatch(/^[a-f0-9]{128}$/);
    expect(
      RealCryptoEngine.verifyEd25519(
        "canonical statement",
        signed.signatureHex,
        key.public_key_pem,
        key.key_id
      )
    ).toBe(true);
    expect(
      RealCryptoEngine.verifyEd25519(
        "tampered statement",
        signed.signatureHex,
        key.public_key_pem,
        key.key_id
      )
    ).toBe(false);
    expect(
      RealCryptoEngine.verifyEd25519(
        "canonical statement",
        "a".repeat(128),
        key.public_key_pem
      )
    ).toBe(false);
    expect(
      RealCryptoEngine.verifyEd25519(
        "canonical statement",
        "a".repeat(64),
        key.public_key_pem
      )
    ).toBe(false);
  });

  it("rejects unknown, revoked, and mismatched signing keys", () => {
    const key = RealCryptoEngine.generateEd25519KeyPair("test-key-one");
    const other = RealCryptoEngine.generateEd25519KeyPair("test-key-two");

    expect(() =>
      RealCryptoEngine.signEd25519("payload", key.private_key_pem)
    ).toThrow("CRYPTO_SIGNING_KEY_DOES_NOT_MATCH_ACTIVE_KEY");

    const signedByOther = RealCryptoEngine.signEd25519("payload");
    expect(
      RealCryptoEngine.verifyEd25519(
        "payload",
        signedByOther.signatureHex,
        other.public_key_pem,
        "unknown-key"
      )
    ).toBe(false);

    RealCryptoEngine.revokeKey(other.key_id);
    expect(
      RealCryptoEngine.verifyEd25519(
        "payload",
        signedByOther.signatureHex,
        other.public_key_pem,
        other.key_id
      )
    ).toBe(false);
  });

  it("computes standard SHA-256 and does not substitute a custom digest", () => {
    const expected = createHash("sha256").update("zoon", "utf8").digest("hex");
    expect(RealCryptoEngine.hashSha256("zoon")).toBe(expected);
  });

  it("requires a real AES-256 key and authenticates encrypted data", () => {
    const key = "ab".repeat(32);
    expect(() => RealCryptoEngine.encryptAes256Gcm("secret")).toThrow(
      "CRYPTO_AES_256_KEY_REQUIRED"
    );

    const encrypted = RealCryptoEngine.encryptAes256Gcm("secret", key);
    expect(encrypted.iv_hex).toHaveLength(24);
    expect(encrypted.auth_tag_hex).toHaveLength(32);
    expect(RealCryptoEngine.decryptAes256Gcm(encrypted, key)).toBe("secret");

    const tampered = {
      ...encrypted,
      cipher_text_hex: (encrypted.cipher_text_hex[0] === "0" ? "1" : "0") + encrypted.cipher_text_hex.slice(1),
    };
    expect(() => RealCryptoEngine.decryptAes256Gcm(tampered, key)).toThrow();
  });
});
