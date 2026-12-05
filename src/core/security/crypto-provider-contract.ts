/**
 * Provider-neutral cryptographic contract for Zoon server-side trust services.
 *
 * This contract exposes opaque key references, never private key bytes.
 * Trust-anchor selection and authorization remain responsibilities of domain services.
 */
export type CryptoKeyPurpose =
  | "artifact-signing"
  | "entitlement-signing"
  | "revocation-signing"
  | "audit-signing"
  | "key-encryption";

export type CryptoEnvironment = "development" | "test" | "staging" | "production";

export type CryptoAlgorithm =
  | "ECDSA_P256_SHA256_DER_BASE64"
  | "AES_256_GCM";

export interface CryptoKeyDescriptor {
  keyRefId: string;
  providerId: string;
  environment: CryptoEnvironment;
  purpose: CryptoKeyPurpose;
  algorithm: CryptoAlgorithm;
  keyVersion: number;
  publicKeyPem?: string;
  publicKeyFingerprint?: string;
  status: "ACTIVE" | "DEPRECATED" | "REVOKED";
  createdAt: string;
}

export interface CryptoSignatureEnvelope {
  algorithm: "ECDSA_P256_SHA256_DER_BASE64";
  keyRefId: string;
  signatureBase64: string;
  signedAt: string;
}

export interface AuthenticatedCiphertextEnvelope {
  version: 1;
  algorithm: "AES_256_GCM";
  keyRefId: string;
  nonceBase64: string;
  ciphertextBase64: string;
  authTagBase64: string;
  context: string;
}

export interface CryptoProvider {
  readonly providerId: string;
  readonly environment: CryptoEnvironment;

  createSigningKey(purpose: Exclude<CryptoKeyPurpose, "key-encryption">): Promise<CryptoKeyDescriptor>;
  createEncryptionKey(): Promise<CryptoKeyDescriptor>;
  getKeyDescriptor(keyRefId: string): Promise<CryptoKeyDescriptor>;
  sign(keyRefId: string, purpose: Exclude<CryptoKeyPurpose, "key-encryption">, data: Uint8Array): Promise<CryptoSignatureEnvelope>;
  verify(signature: CryptoSignatureEnvelope, trustedPublicKeyPem: string, data: Uint8Array): Promise<boolean>;
  sha256(data: Uint8Array): Promise<string>;
  encrypt(keyRefId: string, plaintext: Uint8Array, context: string): Promise<AuthenticatedCiphertextEnvelope>;
  decrypt(envelope: AuthenticatedCiphertextEnvelope, context: string): Promise<Uint8Array>;
}
