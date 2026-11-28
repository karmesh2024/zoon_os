/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.8
 * Developer SDK — ExtensionContext
 *
 * The ONLY object the developer receives at invocation time.
 * It routes all requests through Zoon Core host boundaries.
 *
 * FORBIDDEN surface (never exposed here):
 *   ✕ supabase / prisma / db client
 *   ✕ credential store / raw secrets
 *   ✕ policy engine / registry mutation
 *   ✕ arbitrary fetch / raw network socket
 *   ✕ Core process / Core memory
 *   ✕ tenant administration
 */

import {
  DataReadRequest,
  DataReadResult,
  NetworkOperationRequest,
  NetworkOperationResult,
  EvidenceRecord,
  SdkExtensionInfo,
  SdkTenantInfo,
  SdkInvocationInfo,
  ExtensionSdkError,
  SDK_VERSION,
} from './types';
import { DataAccess } from './data';
import { NetworkAccess } from './network';
import { EvidenceWriter } from './evidence';

export interface ExtensionContextOptions {
  extension: SdkExtensionInfo;
  tenant: SdkTenantInfo;
  invocation: SdkInvocationInfo;
  allowedCapabilities: string[];
  allowedFields: string[];
  allowedConnectors: string[];
  sdkVersion?: string;
}

export class ExtensionContext {
  readonly extension: Readonly<SdkExtensionInfo>;
  readonly tenant: Readonly<SdkTenantInfo>;
  readonly invocation: Readonly<SdkInvocationInfo>;
  readonly data: DataAccess;
  readonly network: NetworkAccess;
  readonly evidence: EvidenceWriter;

  private readonly allowedCapabilities: ReadonlySet<string>;
  private readonly _sdkVersion: string;

  constructor(opts: ExtensionContextOptions) {
    // SDK version gate — reject mismatched versions
    const requestedVersion = opts.sdkVersion ?? SDK_VERSION;
    if (requestedVersion !== SDK_VERSION) {
      throw new ExtensionSdkError(
        'SDK_VERSION_MISMATCH',
        `SDK version mismatch: context built with ${SDK_VERSION}, extension requested ${requestedVersion}`
      );
    }

    this.extension = Object.freeze({ ...opts.extension });
    this.tenant = Object.freeze({ ...opts.tenant });
    this.invocation = Object.freeze({ ...opts.invocation });
    this.allowedCapabilities = new Set(opts.allowedCapabilities);
    this._sdkVersion = SDK_VERSION;

    this.data = new DataAccess(opts.tenant.id, opts.allowedCapabilities, opts.allowedFields);
    this.network = new NetworkAccess(opts.extension.id, opts.tenant.id, opts.allowedConnectors);
    this.evidence = new EvidenceWriter(opts.extension.id, opts.invocation.id);
  }

  /**
   * Asserts an operation is authorized under an allowed capability.
   * Developer CANNOT grant themselves capabilities — only declared ones are valid.
   */
  assertCapabilityAllowed(capability: string): void {
    if (!this.allowedCapabilities.has(capability)) {
      throw new ExtensionSdkError(
        'UNAUTHORIZED_CAPABILITY',
        `Extension attempted to use capability "${capability}" which is not declared in its manifest.`
      );
    }
  }

  get sdkVersion(): string {
    return this._sdkVersion;
  }
}
