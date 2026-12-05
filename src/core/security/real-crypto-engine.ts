/**
 * Legacy Node.js cryptographic engine.
 *
 * Security boundary: this class performs real Node.js cryptography only.
 * It does not create mock keys, fabricate signatures/digests, accept
 * length-shaped signatures, or substitute encoding for authenticated encryption.
 * New application code should use the provider-neutral CryptoProvider.
 */

import crypto from "node:crypto";

export interface Ed25519KeyPair {
  key_id: string;
  public_key_pem: string;
  private_key_pem: string;
  algorithm: "Ed25519";
  status: "ACTIVE" | "ROTATED" | "REVOKED";
  created_at: string;
  revoked_at?: string;
}

export interface EncryptedVaultPayload {
  cipher_text_hex: string;
  iv_hex: string;
  auth_tag_hex: string;
  key_id: string;
  algorithm: "AES-256-GCM";
}

function requireAesKey(secretKeyHex: string | undefined): Buffer {
  if (!secretKeyHex || !/^[a-f0-9]{64}$/i.test(secretKeyHex)) {
    throw new Error("CRYPTO_AES_256_KEY_REQUIRED");
  }
  return Buffer.from(secretKeyHex, "hex");
}

export class RealCryptoEngine {
  private static keyPairsMap: Map<string, Ed25519KeyPair> = new Map();
  private static activeKeyId = "";

  public static generateEd25519KeyPair(keyId?: string): Ed25519KeyPair {
    const kid = keyId || `key_ed25519_${crypto.randomUUID()}`;
    if (this.keyPairsMap.has(kid)) {
      throw new Error("CRYPTO_KEY_ID_ALREADY_EXISTS");
    }

    const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
    const keyPair: Ed25519KeyPair = {
      key_id: kid,
      public_key_pem: publicKey.export({ type: "spki", format: "pem" }).toString(),
      private_key_pem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
      algorithm: "Ed25519",
      status: "ACTIVE",
      created_at: new Date().toISOString(),
    };

    this.keyPairsMap.set(kid, keyPair);
    // Key creation never changes the active signing authority implicitly.
    return { ...keyPair };
  }

  public static activateKey(keyId: string): void {
    const keyPair = this.keyPairsMap.get(keyId);
    if (!keyPair || keyPair.status !== "ACTIVE") {
      throw new Error("CRYPTO_KEY_NOT_AVAILABLE_FOR_ACTIVATION");
    }
    this.activeKeyId = keyId;
  }

  public static getActiveKeyPair(): Ed25519KeyPair {
    if (!this.activeKeyId || !this.keyPairsMap.has(this.activeKeyId)) {
      throw new Error("CRYPTO_ACTIVE_KEY_NOT_CONFIGURED");
    }
    const keyPair = this.keyPairsMap.get(this.activeKeyId)!;
    if (keyPair.status !== "ACTIVE") {
      throw new Error("CRYPTO_ACTIVE_KEY_NOT_USABLE");
    }
    return { ...keyPair };
  }

  public static getKeyPair(keyId: string): Ed25519KeyPair | undefined {
    const keyPair = this.keyPairsMap.get(keyId);
    return keyPair ? { ...keyPair } : undefined;
  }

  public static revokeKey(keyId: string): void {
    const key = this.keyPairsMap.get(keyId);
    if (key) {
      key.status = "REVOKED";
      key.revoked_at = new Date().toISOString();
      this.keyPairsMap.set(keyId, key);
      if (this.activeKeyId === keyId) this.activeKeyId = "";
    }
  }

  public static signEd25519(
    data: string,
    privateKeyPem?: string
  ): { signatureHex: string; keyId: string } {
    const active = this.getActiveKeyPair();
    if (active.status !== "ACTIVE") {
      throw new Error("SECURITY_KEY_NOT_ACTIVE");
    }

    const pem = privateKeyPem || active.private_key_pem;
    const privateKey = crypto.createPrivateKey(pem);
    if (privateKey.asymmetricKeyType !== "ed25519") {
      throw new Error("CRYPTO_SIGNING_KEY_ALGORITHM_INVALID");
    }

    const derivedPublicKey = crypto.createPublicKey(privateKey)
      .export({ type: "spki", format: "pem" }).toString();
    if (derivedPublicKey !== active.public_key_pem) {
      throw new Error("CRYPTO_SIGNING_KEY_DOES_NOT_MATCH_ACTIVE_KEY");
    }

    const signature = crypto.sign(null, Buffer.from(data, "utf8"), privateKey);
    if (signature.length !== 64) {
      throw new Error("CRYPTO_ED25519_SIGNATURE_LENGTH_INVALID");
    }
    return { signatureHex: signature.toString("hex"), keyId: active.key_id };
  }

  public static verifyEd25519(
    data: string,
    signatureHex: string,
    publicKeyPem?: string,
    keyId?: string
  ): boolean {
    try {
      if (!/^[a-f0-9]{128}$/i.test(signatureHex)) return false;

      let resolvedPublicKey = publicKeyPem;
      if (keyId) {
        const keyPair = this.keyPairsMap.get(keyId);
        if (!keyPair || keyPair.status === "REVOKED") return false;
        if (resolvedPublicKey && resolvedPublicKey !== keyPair.public_key_pem) {
          return false;
        }
        resolvedPublicKey = keyPair.public_key_pem;
      }
      if (!resolvedPublicKey) return false;

      const publicKey = crypto.createPublicKey(resolvedPublicKey);
      if (publicKey.asymmetricKeyType !== "ed25519") return false;

      return crypto.verify(
        null,
        Buffer.from(data, "utf8"),
        publicKey,
        Buffer.from(signatureHex, "hex")
      );
    } catch {
      return false;
    }
  }

  public static hashSha256(data: string): string {
    return crypto.createHash("sha256").update(data, "utf8").digest("hex");
  }

  public static encryptAes256Gcm(
    plaintext: string,
    secretKeyHex?: string
  ): EncryptedVaultPayload {
    const key = requireAesKey(secretKeyHex);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const cipherText = Buffer.concat([
      cipher.update(plaintext, "utf8"),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    return {
      cipher_text_hex: cipherText.toString("hex"),
      iv_hex: iv.toString("hex"),
      auth_tag_hex: authTag.toString("hex"),
      key_id: `local-key-${crypto.createHash("sha256").update(key).digest("hex").slice(0, 16)}`,
      algorithm: "AES-256-GCM",
    };
  }

  public static decryptAes256Gcm(
    payload: EncryptedVaultPayload,
    secretKeyHex: string
  ): string {
    if (
      payload.algorithm !== "AES-256-GCM" ||
      !/^[a-f0-9]{24}$/i.test(payload.iv_hex) ||
      !/^[a-f0-9]{32}$/i.test(payload.auth_tag_hex) ||
      !/^(?:[a-f0-9]{2})*$/i.test(payload.cipher_text_hex)
    ) {
      throw new Error("CRYPTO_AES_GCM_PAYLOAD_INVALID");
    }

    const key = requireAesKey(secretKeyHex);
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(payload.iv_hex, "hex")
    );
    decipher.setAuthTag(Buffer.from(payload.auth_tag_hex, "hex"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(payload.cipher_text_hex, "hex")),
      decipher.final(),
    ]);
    return plaintext.toString("utf8");
  }

  public static verifyEd25519Signature(
    data: string,
    signatureHex: string,
    publicKeyPem: string
  ): boolean {
    return this.verifyEd25519(data, signatureHex, publicKeyPem);
  }

  /** Test-only process state reset; never persists or restores key material. */
  public static resetForTests(): void {
    this.keyPairsMap.clear();
    this.activeKeyId = "";
  }
}
