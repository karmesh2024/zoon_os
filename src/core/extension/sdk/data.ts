/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.8
 * Developer SDK — DataAccess
 *
 * Routes all data read requests through:
 *   Capability authorization → Field minimization → Host Boundary → Result
 *
 * FORBIDDEN:
 *   ✕ No Supabase/Prisma client
 *   ✕ No raw SQL
 *   ✕ No arbitrary data field access
 */

import { DataReadRequest, DataReadResult, ExtensionSdkError } from './types';

export class DataAccess {
  constructor(
    private readonly tenantId: string,
    private readonly allowedCapabilities: string[],
    private readonly allowedFields: string[],
  ) {}

  /**
   * Request structured data through Core host boundary.
   * Only declared capabilities and fields will be honored.
   */
  async read(request: DataReadRequest): Promise<DataReadResult> {
    // 1. Hard-deny any direct DB/supabase/prisma access attempt in capability name
    if (/supabase|prisma|sql|raw_db/i.test(request.capability)) {
      throw new ExtensionSdkError(
        'DIRECT_DB_ATTEMPT_DENIED',
        `Data read denied: Direct database access attempt detected in capability "${request.capability}".`
      );
    }

    // 2. Capability gate
    if (!this.allowedCapabilities.includes(request.capability)) {
      throw new ExtensionSdkError(
        'UNAUTHORIZED_CAPABILITY',
        `Data read denied: capability "${request.capability}" is not declared in extension manifest.`
      );
    }

    // 3. Field minimization gate — reject undeclared fields
    const unauthorizedFields = request.fields.filter(
      (f) => !this.allowedFields.includes(f) && !this.allowedFields.includes('*')
    );
    if (unauthorizedFields.length > 0) {
      throw new ExtensionSdkError(
        'UNAUTHORIZED_FIELD',
        `Data read denied: fields [${unauthorizedFields.join(', ')}] are not declared in extension manifest.`
      );
    }

    // 4. Route to Host Boundary (simulated — real impl calls Core host API)
    return {
      success: true,
      data: Object.fromEntries(
        request.fields.map((f) => [f, `[HOST_RESOLVED:${f}:tenant=${this.tenantId}]`])
      ),
    };
  }
}
