/**
 * Legacy in-memory Secret Vault facade.
 *
 * Disabled because the former implementation stored each AES key beside its
 * ciphertext in the same process-local record. Use the provider-neutral,
 * server-only secret provider and durable secret_ref storage instead.
 */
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
  payload: never;
  key_hex: never;
}

export class SecretVaultEngine {
  public static storeSecret(_params: {
    secretId: string;
    ownerType: 'CUSTOMER_CONNECTION' | 'DEVELOPER_BYOK';
    ownerId: string;
    tenantId: string;
    secretLabel: string;
    rawSecret: string;
  }): SecretMetadata {
    throw new Error("LEGACY_SECRET_VAULT_DISABLED_USE_SECRET_PROVIDER");
  }

  public static getSecretMetadata(_secretId: string): SecretMetadata | undefined {
    return undefined;
  }

  public static transientDecryptSecret(_secretId: string): string {
    throw new Error("LEGACY_SECRET_VAULT_DISABLED_USE_SECRET_PROVIDER");
  }

  public static hasSecret(_secretId: string): boolean {
    return false;
  }

  public static clearVaultForTesting(): void {
    // No process-local secret state exists in the disabled legacy facade.
  }
}
