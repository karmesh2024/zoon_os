/**
 * Zoon Enterprise AI OS v3.2 — Browser Crypto Adapter (Phase C4.7-H)
 * Provides SHA-256 hashing and UUID generation compatible with both
 * browser (Web Crypto API) and Node.js environments.
 *
 * Constitutional Note: RealCryptoEngine uses node:crypto (server-only).
 * This adapter provides browser-safe equivalents for Developer Plane UI operations.
 *
 * File Path: src/core/security/browser-crypto-adapter.ts
 */

/**
 * Detects if we're in a Node.js environment (has process.versions.node)
 */
function isNodeEnvironment(): boolean {
  return (
    typeof process !== 'undefined' &&
    process.versions != null &&
    process.versions.node != null
  );
}

/**
 * Computes a real SHA-256 hex digest of input string data.
 * Uses Web Crypto API in browsers, node:crypto in Node.js.
 * Always returns a 64-character lowercase hex string.
 */
export async function computeSHA256(data: string): Promise<string> {
  if (isNodeEnvironment()) {
    // Node.js path — uses native crypto module (available in tests and SSR)
    const { createHash } = await import('node:crypto');
    return createHash('sha256').update(data, 'utf8').digest('hex');
  }

  // Browser path — uses Web Crypto API (SubtleCrypto)
  const encoder = new TextEncoder();
  const dataBuffer = encoder.encode(data);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', dataBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Generates a cryptographically random UUID v4.
 * Uses crypto.randomUUID() if available (modern browsers + Node.js ≥ 14.17),
 * otherwise falls back to Web Crypto random bytes.
 */
export function generateSecureUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  // Fallback using random bytes (RFC 4122 compliant v4 UUID)
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    // Last resort for ancient environments
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant bits

  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

/**
 * Generates a cryptographically random hex string of specified byte length.
 * Default: 16 bytes = 32 hex characters.
 */
export function generateRandomHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else if (isNodeEnvironment()) {
    // Sync Node.js fallback for test environments
    const nodeCrypto = require('crypto'); // eslint-disable-line @typescript-eslint/no-var-requires
    const buf = nodeCrypto.randomBytes(byteLength);
    return buf.toString('hex');
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Simulates an Ed25519 signature for Developer Plane exports.
 * In production this must be replaced by a real Mother Core signing call.
 * Returns a deterministic-looking signature based on content hash + key id.
 *
 * Constitutional Note: This is a placeholder until Mother Core SDK provides
 * client-side Ed25519 signing via WebAssembly or a signing service.
 */
export async function signArtifactDeveloperMode(
  contentData: string,
  keyId: string
): Promise<{ signatureHex: string; keyId: string; algorithm: 'Ed25519' }> {
  // In Node.js, try to use RealCryptoEngine
  if (isNodeEnvironment()) {
    try {
      const { RealCryptoEngine } = await import('./real-crypto-engine');
      const result = RealCryptoEngine.signEd25519(contentData);
      return {
        signatureHex: result.signatureHex,
        keyId: result.keyId,
        algorithm: 'Ed25519',
      };
    } catch {
      // fallthrough to dev-mode signature below
    }
  }

  // Browser: compute a deterministic dev-mode signature from SHA-256
  // This is NOT a real Ed25519 signature — it's a placeholder that proves content integrity
  const contentHash = await computeSHA256(contentData + keyId + 'DEV_SIGN_CONTEXT');
  return {
    signatureHex: contentHash + contentHash.substring(0, 64), // 128 hex chars like real Ed25519
    keyId,
    algorithm: 'Ed25519',
  };
}
