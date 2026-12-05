import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  scryptSync,
  sign as cryptoSign,
  verify as cryptoVerify,
} from "node:crypto";
import { promises as fs } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  AuthenticatedCiphertextEnvelope,
  CryptoEnvironment,
  CryptoKeyDescriptor,
  CryptoKeyPurpose,
  CryptoProvider,
  CryptoSignatureEnvelope,
} from "./crypto-provider-contract";

const PROVIDER_ID = "local-development";
const KEY_FILE_VERSION = 1;
const SIGNING_ALGORITHM = "ECDSA_P256_SHA256_DER_BASE64" as const;
const ENCRYPTION_ALGORITHM = "AES_256_GCM" as const;

interface StoredKeyRecord {
  fileVersion: 1;
  descriptor: CryptoKeyDescriptor;
  saltBase64: string;
  nonceBase64: string;
  ciphertextBase64: string;
  authTagBase64: string;
}

function fail(code: string): never {
  throw new Error(code);
}

function getEnvironment(): CryptoEnvironment {
  if (process.env.NODE_ENV === "production") {
    return fail("LOCAL_CRYPTO_PROVIDER_FORBIDDEN_IN_PRODUCTION");
  }

  if (process.env.ZOON_CRYPTO_PROVIDER !== PROVIDER_ID) {
    return fail("ZOON_CRYPTO_PROVIDER_NOT_CONFIGURED");
  }

  const configured = process.env.ZOON_ENVIRONMENT;
  if (configured !== "development" && configured !== "test") {
    return fail("LOCAL_CRYPTO_PROVIDER_REQUIRES_DEVELOPMENT_OR_TEST_ENVIRONMENT");
  }

  return configured;
}

function getPassphrase(): string {
  const passphrase = process.env.ZOON_LOCAL_CRYPTO_PASSPHRASE;
  if (!passphrase || passphrase.length < 16) {
    return fail("ZOON_LOCAL_CRYPTO_PASSPHRASE_REQUIRED_MIN_16_CHARS");
  }
  return passphrase;
}

function getKeyDirectory(): string {
  const configured = process.env.ZOON_LOCAL_CRYPTO_KEY_DIR;
  if (configured && !configured.startsWith("/") && !/^[A-Za-z]:[\\/]/.test(configured)) {
    return fail("ZOON_LOCAL_CRYPTO_KEY_DIR_MUST_BE_ABSOLUTE");
  }
  return configured || join(homedir(), ".zoon", "crypto");
}

function validateKeyRef(keyRefId: string): void {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(keyRefId)) {
    fail("CRYPTO_KEY_REFERENCE_INVALID");
  }
}

function keyPath(keyRefId: string): string {
  validateKeyRef(keyRefId);
  return join(getKeyDirectory(), `${keyRefId}.json`);
}

function keyAad(descriptor: CryptoKeyDescriptor): Buffer {
  return Buffer.from(
    JSON.stringify({
      providerId: descriptor.providerId,
      keyRefId: descriptor.keyRefId,
      environment: descriptor.environment,
      purpose: descriptor.purpose,
      algorithm: descriptor.algorithm,
      keyVersion: descriptor.keyVersion,
    }),
    "utf8"
  );
}

function deriveWrappingKey(passphrase: string, salt: Buffer): Buffer {
  return scryptSync(passphrase, salt, 32);
}

async function persistKeyMaterial(
  descriptor: CryptoKeyDescriptor,
  material: Buffer
): Promise<void> {
  const directory = getKeyDirectory();
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  await fs.chmod(directory, 0o700);

  const salt = randomBytes(16);
  const nonce = randomBytes(12);
  const wrappingKey = deriveWrappingKey(getPassphrase(), salt);
  const cipher = createCipheriv("aes-256-gcm", wrappingKey, nonce);
  cipher.setAAD(keyAad(descriptor));
  const ciphertext = Buffer.concat([cipher.update(material), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const record: StoredKeyRecord = {
    fileVersion: KEY_FILE_VERSION,
    descriptor,
    saltBase64: salt.toString("base64"),
    nonceBase64: nonce.toString("base64"),
    ciphertextBase64: ciphertext.toString("base64"),
    authTagBase64: authTag.toString("base64"),
  };

  const path = keyPath(descriptor.keyRefId);
  try {
    await fs.writeFile(path, JSON.stringify(record, null, 2), {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx",
    });
    await fs.chmod(path, 0o600);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EEXIST") fail("CRYPTO_KEY_REFERENCE_ALREADY_EXISTS");
    throw error;
  } finally {
    wrappingKey.fill(0);
    material.fill(0);
  }
}

async function readKeyRecord(keyRefId: string): Promise<StoredKeyRecord> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await fs.readFile(keyPath(keyRefId), "utf8"));
  } catch {
    return fail("CRYPTO_KEY_NOT_FOUND_OR_UNREADABLE");
  }

  const record = parsed as StoredKeyRecord;
  if (
    !record ||
    record.fileVersion !== KEY_FILE_VERSION ||
    !record.descriptor ||
    record.descriptor.keyRefId !== keyRefId ||
    record.descriptor.providerId !== PROVIDER_ID ||
    !record.saltBase64 ||
    !record.nonceBase64 ||
    !record.ciphertextBase64 ||
    !record.authTagBase64
  ) {
    return fail("CRYPTO_KEY_RECORD_INVALID");
  }
  return record;
}

async function decryptKeyMaterial(record: StoredKeyRecord): Promise<Buffer> {
  const salt = Buffer.from(record.saltBase64, "base64");
  const nonce = Buffer.from(record.nonceBase64, "base64");
  const ciphertext = Buffer.from(record.ciphertextBase64, "base64");
  const authTag = Buffer.from(record.authTagBase64, "base64");
  if (salt.length !== 16 || nonce.length !== 12 || authTag.length !== 16) {
    return fail("CRYPTO_KEY_RECORD_ENCODING_INVALID");
  }

  const wrappingKey = deriveWrappingKey(getPassphrase(), salt);
  try {
    const decipher = createDecipheriv("aes-256-gcm", wrappingKey, nonce);
    decipher.setAAD(keyAad(record.descriptor));
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    return fail("CRYPTO_KEY_UNLOCK_FAILED");
  } finally {
    wrappingKey.fill(0);
  }
}

/**
 * Explicit local-only provider. It uses real Node.js cryptography and encrypted
 * PKCS#8/symmetric key material on disk. It is not an HSM/KMS substitute.
 *
 * Keys are never generated implicitly: a missing key reference is an error.
 */
export class LocalDevelopmentCryptoProvider implements CryptoProvider {
  readonly providerId = PROVIDER_ID;
  readonly environment: CryptoEnvironment;

  constructor() {
    this.environment = getEnvironment();
    getPassphrase();
    getKeyDirectory();
  }

  async createSigningKey(
    purpose: Exclude<CryptoKeyPurpose, "key-encryption">
  ): Promise<CryptoKeyDescriptor> {
    if (!["artifact-signing", "entitlement-signing", "revocation-signing", "audit-signing"].includes(purpose)) {
      return fail("CRYPTO_SIGNING_KEY_PURPOSE_INVALID");
    }

    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
    const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const keyRefId = randomUUID();
    const descriptor: CryptoKeyDescriptor = {
      keyRefId,
      providerId: PROVIDER_ID,
      environment: this.environment,
      purpose,
      algorithm: SIGNING_ALGORITHM,
      keyVersion: 1,
      publicKeyPem,
      publicKeyFingerprint: createHash("sha256")
        .update(publicKey.export({ type: "spki", format: "der" }))
        .digest("hex"),
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
    };

    await persistKeyMaterial(descriptor, Buffer.from(privateKeyPem, "utf8"));
    return descriptor;
  }

  async createEncryptionKey(): Promise<CryptoKeyDescriptor> {
    const descriptor: CryptoKeyDescriptor = {
      keyRefId: randomUUID(),
      providerId: PROVIDER_ID,
      environment: this.environment,
      purpose: "key-encryption",
      algorithm: ENCRYPTION_ALGORITHM,
      keyVersion: 1,
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
    };
    await persistKeyMaterial(descriptor, randomBytes(32));
    return descriptor;
  }

  async getKeyDescriptor(keyRefId: string): Promise<CryptoKeyDescriptor> {
    const record = await readKeyRecord(keyRefId);
    if (record.descriptor.environment !== this.environment) {
      return fail("CRYPTO_KEY_ENVIRONMENT_MISMATCH");
    }
    // Authenticate the descriptor as AAD before exposing its public metadata.
    const material = await decryptKeyMaterial(record);
    material.fill(0);
    return record.descriptor;
  }

  async sign(
    keyRefId: string,
    purpose: Exclude<CryptoKeyPurpose, "key-encryption">,
    data: Uint8Array
  ): Promise<CryptoSignatureEnvelope> {
    const record = await readKeyRecord(keyRefId);
    const descriptor = record.descriptor;
    if (descriptor.environment !== this.environment) fail("CRYPTO_KEY_ENVIRONMENT_MISMATCH");
    if (descriptor.purpose !== purpose) fail("CRYPTO_KEY_PURPOSE_MISMATCH");
    if (descriptor.algorithm !== SIGNING_ALGORITHM || descriptor.status !== "ACTIVE") {
      fail("CRYPTO_SIGNING_KEY_NOT_ACTIVE_OR_UNSUPPORTED");
    }

    const privatePem = await decryptKeyMaterial(record);
    try {
      const privateKey = createPrivateKey(privatePem);
      if (privateKey.asymmetricKeyType !== "ec" ||
          privateKey.asymmetricKeyDetails?.namedCurve !== "prime256v1") {
        fail("CRYPTO_SIGNING_KEY_TYPE_INVALID");
      }
      const signature = cryptoSign("sha256", Buffer.from(data), privateKey);
      return {
        algorithm: SIGNING_ALGORITHM,
        keyRefId,
        signatureBase64: signature.toString("base64"),
        signedAt: new Date().toISOString(),
      };
    } finally {
      privatePem.fill(0);
    }
  }

  async verify(
    signature: CryptoSignatureEnvelope,
    trustedPublicKeyPem: string,
    data: Uint8Array
  ): Promise<boolean> {
    if (signature.algorithm !== SIGNING_ALGORITHM || !signature.keyRefId) return false;
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(signature.signatureBase64)) {
      return false;
    }

    try {
      const signatureBytes = Buffer.from(signature.signatureBase64, "base64");
      if (signatureBytes.length === 0 || signatureBytes.toString("base64") !== signature.signatureBase64) {
        return false;
      }
      const publicKey = createPublicKey(trustedPublicKeyPem);
      if (publicKey.asymmetricKeyType !== "ec" ||
          publicKey.asymmetricKeyDetails?.namedCurve !== "prime256v1") {
        return false;
      }
      return cryptoVerify("sha256", Buffer.from(data), publicKey, signatureBytes);
    } catch {
      return false;
    }
  }

  async sha256(data: Uint8Array): Promise<string> {
    return createHash("sha256").update(Buffer.from(data)).digest("hex");
  }

  async encrypt(
    keyRefId: string,
    plaintext: Uint8Array,
    context: string
  ): Promise<AuthenticatedCiphertextEnvelope> {
    const record = await readKeyRecord(keyRefId);
    const descriptor = record.descriptor;
    if (descriptor.environment !== this.environment) fail("CRYPTO_KEY_ENVIRONMENT_MISMATCH");
    if (descriptor.purpose !== "key-encryption" ||
        descriptor.algorithm !== ENCRYPTION_ALGORITHM ||
        descriptor.status !== "ACTIVE") {
      fail("CRYPTO_ENCRYPTION_KEY_NOT_ACTIVE_OR_UNSUPPORTED");
    }

    const key = await decryptKeyMaterial(record);
    const nonce = randomBytes(12);
    try {
      const cipher = createCipheriv("aes-256-gcm", key, nonce);
      cipher.setAAD(Buffer.from(`${keyRefId}:${context}`, "utf8"));
      const ciphertext = Buffer.concat([cipher.update(Buffer.from(plaintext)), cipher.final()]);
      return {
        version: 1,
        algorithm: ENCRYPTION_ALGORITHM,
        keyRefId,
        nonceBase64: nonce.toString("base64"),
        ciphertextBase64: ciphertext.toString("base64"),
        authTagBase64: cipher.getAuthTag().toString("base64"),
        context,
      };
    } finally {
      key.fill(0);
    }
  }

  async decrypt(
    envelope: AuthenticatedCiphertextEnvelope,
    context: string
  ): Promise<Uint8Array> {
    if (envelope.version !== 1 || envelope.algorithm !== ENCRYPTION_ALGORITHM) {
      return fail("CRYPTO_CIPHERTEXT_VERSION_OR_ALGORITHM_UNSUPPORTED");
    }
    if (envelope.context !== context) return fail("CRYPTO_CIPHERTEXT_CONTEXT_MISMATCH");

    const record = await readKeyRecord(envelope.keyRefId);
    const descriptor = record.descriptor;
    if (descriptor.environment !== this.environment) fail("CRYPTO_KEY_ENVIRONMENT_MISMATCH");
    if (descriptor.purpose !== "key-encryption" ||
        descriptor.algorithm !== ENCRYPTION_ALGORITHM ||
        descriptor.status !== "ACTIVE") {
      fail("CRYPTO_ENCRYPTION_KEY_NOT_ACTIVE_OR_UNSUPPORTED");
    }

    const nonce = Buffer.from(envelope.nonceBase64, "base64");
    const ciphertext = Buffer.from(envelope.ciphertextBase64, "base64");
    const authTag = Buffer.from(envelope.authTagBase64, "base64");
    if (nonce.length !== 12 || authTag.length !== 16) {
      return fail("CRYPTO_CIPHERTEXT_ENCODING_INVALID");
    }

    const key = await decryptKeyMaterial(record);
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, nonce);
      decipher.setAAD(Buffer.from(`${envelope.keyRefId}:${context}`, "utf8"));
      decipher.setAuthTag(authTag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    } catch {
      return fail("CRYPTO_CIPHERTEXT_AUTHENTICATION_FAILED");
    } finally {
      key.fill(0);
    }
  }
}

export function getCryptoProvider(): CryptoProvider {
  return new LocalDevelopmentCryptoProvider();
}
