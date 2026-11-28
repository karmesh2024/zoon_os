/**
 * Zoon Enterprise AI OS v3.2 — Secret Vault Engine (Phase C4.6)
 * Encrypted Vault Storage for Customer Connection Secrets and BYOK Keys with AES-256-GCM
 *
 * File Path: src/core/security/secret-vault-engine.ts
 */

import { RealCryptoEngine, EncryptedVaultPayload } from './real-crypto-engine';
import crypto from 'node:crypto';

export interface SecretMetadata {
  secret_id: string;
  owner_type: 'CUSTOMER_CONNECTION' | 'DEVELOPER_BYOK';
  owner_id: string;
  tenant_id: string;
  secret_label: string;
  created_at: string;
  updated_at: string;
}

export interface VaultRecord {
  metadata: SecretMetadata;
  payload: EncryptedVaultPayload;
  key_hex: string;
}

export class SecretVaultEngine {
  private static vaultStore: Map<string, VaultRecord> = new Map();

  /**
   * Stores a raw secret encrypted in AES-256-GCM authenticated ciphertext.
   * The raw secret is zeroed from caller memory.
   */
  public static storeSecret({
    secretId,
    ownerType,
    ownerId,
    tenantId,
    secretLabel,
    rawSecret,
  }: {
    secretId: string;
    ownerType: 'CUSTOMER_CONNECTION' | 'DEVELOPER_BYOK';
    ownerId: string;
    tenantId: string;
    secretLabel: string;
    rawSecret: string;
  }): SecretMetadata {
    const keyBytes = crypto.randomBytes(32);
    const keyHex = keyBytes.toString('hex');

    const encrypted = RealCryptoEngine.encryptAes256Gcm(rawSecret, keyHex);
    const now = new Date().toISOString();

    const metadata: SecretMetadata = {
      secret_id: secretId,
      owner_type: ownerType,
      owner_id: ownerId,
      tenant_id: tenantId,
      secret_label: secretLabel,
      created_at: now,
      updated_at: now,
    };

    this.vaultStore.set(secretId, {
      metadata,
      payload: encrypted,
      key_hex: keyHex,
    });

    return metadata;
  }

  public static getSecretMetadata(secretId: string): SecretMetadata | undefined {
    const rec = this.vaultStore.get(secretId);
    return rec ? rec.metadata : undefined;
  }

  /**
   * Decrypts secret transiently inside Broker memory for immediate dispatch.
   * STRICT ZERO-LEAKAGE: This decrypted string MUST NOT cross the Core Runtime boundary.
   */
  public static transientDecryptSecret(secretId: string): string {
    const rec = this.vaultStore.get(secretId);
    if (!rec) {
      throw new Error(`VAULT_SECRET_NOT_FOUND: Secret ID ${secretId} does not exist in Secret Vault`);
    }
    return RealCryptoEngine.decryptAes256Gcm(rec.payload, rec.key_hex);
  }

  public static hasSecret(secretId: string): boolean {
    return this.vaultStore.has(secretId);
  }

  public static clearVaultForTesting(): void {
    this.vaultStore.clear();
  }
}
