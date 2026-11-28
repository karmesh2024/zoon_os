/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.8
 * Developer SDK — Public Entry Point
 *
 * Constitutional Rule: The SDK is a safe developer interface to the Runtime Contract.
 * It is NEVER a second authority layer.
 *
 * WHAT IS EXPORTED:
 *   ✅ ExtensionContext      — the only object developer receives at invocation
 *   ✅ ExtensionSdkError     — typed error class
 *   ✅ SDK_VERSION           — version constant
 *   ✅ Public type definitions
 *
 * WHAT IS NEVER EXPORTED:
 *   ✕ Supabase / Prisma / DB clients
 *   ✕ Credential store / raw secrets
 *   ✕ Policy engine / registry mutation APIs
 *   ✕ ThreatGuard / ResourceGuard / HostMediatedCredentialBroker (Core internals)
 *   ✕ Raw network / process access
 */

export { ExtensionContext } from './context';
export type { ExtensionContextOptions } from './context';

export {
  SDK_VERSION,
  ExtensionSdkError,
} from './types';

export type {
  SdkExtensionInfo,
  SdkTenantInfo,
  SdkInvocationInfo,
  DataReadRequest,
  DataReadResult,
  NetworkOperationRequest,
  NetworkOperationResult,
  EvidenceRecord,
  SdkExtensionOutput,
  SdkErrorCode,
} from './types';
