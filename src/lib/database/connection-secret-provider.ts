import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/zoon-admin";

const PROVIDER_ID = "local-development";
const KEY_VERSION = "local-dev-v1";
const AAD_PREFIX = "zoon-database-connection-secret:v1:";

export interface ConnectionSecretProvider {
  readonly providerId: string;
  storeSecret(secret: string): Promise<string>;
  retrieveSecret(secretRef: string): Promise<string>;
  deleteSecret(secretRef: string): Promise<void>;
}

function getLocalKey(): Buffer {
  if (process.env.NODE_ENV === "production") {
    throw new Error("LOCAL_SECRET_PROVIDER_FORBIDDEN_IN_PRODUCTION");
  }
  if (process.env.ZOON_SECRET_PROVIDER !== PROVIDER_ID) {
    throw new Error("ZOON_SECRET_PROVIDER_NOT_CONFIGURED");
  }

  const encoded = process.env.ZOON_LOCAL_SECRET_ENCRYPTION_KEY;
  if (!encoded) throw new Error("ZOON_LOCAL_SECRET_ENCRYPTION_KEY_REQUIRED");

  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) {
    throw new Error("ZOON_LOCAL_SECRET_ENCRYPTION_KEY_MUST_BE_32_BYTES_BASE64");
  }
  return key;
}

/**
 * Development-only AES-256-GCM provider.
 * The encryption key stays outside Postgres in the developer environment.
 * Production must use a future KMS/HSM/Vault adapter; this provider fails closed there.
 */
export class LocalDevelopmentConnectionSecretProvider
  implements ConnectionSecretProvider {
  readonly providerId = PROVIDER_ID;

  async storeSecret(secret: string): Promise<string> {
    if (!secret || typeof secret !== "string") {
      throw new Error("CONNECTION_SECRET_REQUIRED");
    }

    const secretRef = randomUUID();
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", getLocalKey(), nonce);
    cipher.setAAD(Buffer.from(AAD_PREFIX + secretRef, "utf8"));
    const ciphertext = Buffer.concat([
      cipher.update(secret, "utf8"),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    const { error } = await getSupabaseAdmin()
      .from("zoon_connection_secrets")
      .insert({
        secret_ref: secretRef,
        provider: PROVIDER_ID,
        key_version: KEY_VERSION,
        nonce: nonce.toString("base64"),
        ciphertext: ciphertext.toString("base64"),
        auth_tag: authTag.toString("base64"),
      });

    if (error) throw new Error("CONNECTION_SECRET_STORE_FAILED");
    return secretRef;
  }

  async retrieveSecret(secretRef: string): Promise<string> {
    getLocalKey(); // Validate provider and key before reading ciphertext.
    const { data, error } = await getSupabaseAdmin()
      .from("zoon_connection_secrets")
      .select("provider, key_version, nonce, ciphertext, auth_tag")
      .eq("secret_ref", secretRef)
      .maybeSingle();

    if (error || !data) throw new Error("CONNECTION_SECRET_NOT_FOUND");
    if (data.provider !== PROVIDER_ID || data.key_version !== KEY_VERSION) {
      throw new Error("CONNECTION_SECRET_PROVIDER_OR_KEY_VERSION_UNSUPPORTED");
    }

    try {
      const decipher = createDecipheriv(
        "aes-256-gcm",
        getLocalKey(),
        Buffer.from(data.nonce, "base64")
      );
      decipher.setAAD(Buffer.from(AAD_PREFIX + secretRef, "utf8"));
      decipher.setAuthTag(Buffer.from(data.auth_tag, "base64"));
      return Buffer.concat([
        decipher.update(Buffer.from(data.ciphertext, "base64")),
        decipher.final(),
      ]).toString("utf8");
    } catch {
      throw new Error("CONNECTION_SECRET_DECRYPTION_FAILED");
    }
  }

  async deleteSecret(secretRef: string): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from("zoon_connection_secrets")
      .delete()
      .eq("secret_ref", secretRef);
    if (error) throw new Error("CONNECTION_SECRET_DELETE_FAILED");
  }
}

export function getConnectionSecretProvider(): ConnectionSecretProvider {
  return new LocalDevelopmentConnectionSecretProvider();
}

export function isConnectionSecretProviderConfigured(): boolean {
  try {
    getLocalKey();
    return true;
  } catch {
    return false;
  }
}
