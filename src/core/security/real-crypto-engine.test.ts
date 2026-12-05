import { RealCryptoEngine } from "./real-crypto-engine";

describe("RealCryptoEngine — fail-closed cryptographic primitives", () => {
  beforeEach(() => RealCryptoEngine.resetForTests());

  it("does not create or activate a signing key implicitly", () => {
    expect(() => RealCryptoEngine.getActiveKeyPair()).toThrow("CRYPTO_ACTIVE_KEY_NOT_CONFIGURED");
    expect(() => RealCryptoEngine.signEd25519("message")).toThrow("CRYPTO_ACTIVE_KEY_NOT_CONFIGURED");
  });

  it("requires explicit activation and signs/verifies real Ed25519 signatures", () => {
    const key = RealCryptoEngine.generateEd25519KeyPair("artifact-key-1");
    expect(() => RealCryptoEngine.getActiveKeyPair()).toThrow("CRYPTO_ACTIVE_KEY_NOT_CONFIGURED");
    RealCryptoEngine.activateKey(key.key_id);
    const signed = RealCryptoEngine.signEd25519("artifact statement");
    expect(signed.signatureHex).toMatch(/^[a-f0-9]{128}$/);
    expect(RealCryptoEngine.verifyEd25519("artifact statement", signed.signatureHex, key.public_key_pem, key.key_id)).toBe(true);
    expect(RealCryptoEngine.verifyEd25519("tampered statement", signed.signatureHex, key.public_key_pem, key.key_id)).toBe(false);
    expect(RealCryptoEngine.verifyEd25519("artifact statement", "a".repeat(128), key.public_key_pem, key.key_id)).toBe(false);
  });

  it("rejects a caller-supplied private key that does not match the active key", () => {
    const active = RealCryptoEngine.generateEd25519KeyPair("active-key");
    const other = RealCryptoEngine.generateEd25519KeyPair("other-key");
    RealCryptoEngine.activateKey(active.key_id);
    expect(() => RealCryptoEngine.signEd25519("statement", other.private_key_pem))
      .toThrow("CRYPTO_SIGNING_KEY_DOES_NOT_MATCH_ACTIVE_KEY");
  });

  it("does not permit duplicate key IDs or activation of revoked keys", () => {
    const key = RealCryptoEngine.generateEd25519KeyPair("stable-key");
    expect(() => RealCryptoEngine.generateEd25519KeyPair("stable-key")).toThrow("CRYPTO_KEY_ID_ALREADY_EXISTS");
    RealCryptoEngine.revokeKey(key.key_id);
    expect(() => RealCryptoEngine.activateKey(key.key_id)).toThrow("CRYPTO_KEY_NOT_AVAILABLE_FOR_ACTIVATION");
  });

  it("uses authenticated AES-256-GCM and rejects tampering", () => {
    const key = "11".repeat(32);
    const encrypted = RealCryptoEngine.encryptAes256Gcm("secret", key);
    expect(RealCryptoEngine.decryptAes256Gcm(encrypted, key)).toBe("secret");
    expect(() => RealCryptoEngine.decryptAes256Gcm({ ...encrypted, cipher_text_hex: "00".repeat(12) }, key)).toThrow();
    expect(() => RealCryptoEngine.encryptAes256Gcm("secret", "short")).toThrow("CRYPTO_AES_256_KEY_REQUIRED");
  });

  it("returns false for malformed signatures and unknown/revoked key IDs", () => {
    const key = RealCryptoEngine.generateEd25519KeyPair("verify-key");
    RealCryptoEngine.activateKey(key.key_id);
    const signature = RealCryptoEngine.signEd25519("statement").signatureHex;
    expect(RealCryptoEngine.verifyEd25519("statement", "not-a-signature", key.public_key_pem, key.key_id)).toBe(false);
    RealCryptoEngine.revokeKey(key.key_id);
    expect(RealCryptoEngine.verifyEd25519("statement", signature, key.public_key_pem, key.key_id)).toBe(false);
    expect(RealCryptoEngine.verifyEd25519("statement", signature, key.public_key_pem, "unknown-key")).toBe(false);
  });
});
