/**
 * Zoon Enterprise AI OS v3.1.4 — Phase C4.8
 * Developer SDK — EvidenceWriter
 *
 * Allows extensions to emit structured evidence through Zoon Core Host Boundary.
 * Evidence is routed via: SDK → Host Boundary → Evidence Validation → Zoon Evidence Store.
 *
 * FORBIDDEN:
 *   ✕ Direct DB write
 *   ✕ Writing to arbitrary file/store
 *   ✕ Bypassing evidence schema validation
 */

import { EvidenceRecord, ExtensionSdkError } from './types';

export class EvidenceWriter {
  private readonly emitted: EvidenceRecord[] = [];

  constructor(
    private readonly extensionId: string,
    private readonly invocationId: string,
  ) {}

  /**
   * Emit a structured evidence record through Zoon Core host boundary.
   * Developer cannot write directly to any persistent store.
   */
  emit(record: EvidenceRecord): void {
    // Hard-deny any direct persistence attempt signaled by type prefix
    if (/^db:|^sql:|^supabase:|^prisma:/i.test(record.type)) {
      throw new ExtensionSdkError(
        'EVIDENCE_DIRECT_PERSISTENCE_DENIED',
        `Evidence emission denied: type "${record.type}" indicates direct DB persistence attempt. ` +
          `Evidence must be emitted through Zoon Core host boundary only.`
      );
    }

    // Sanitize: ensure no raw secrets leak into evidence data
    const dataStr = JSON.stringify(record.data);
    if (
      /bearer\s+[a-z0-9_\-\.]+/i.test(dataStr) ||
      /password|secret_value|api[_-]?key/i.test(dataStr)
    ) {
      throw new ExtensionSdkError(
        'SECRET_SANITIZED',
        `Evidence emission denied: raw credential pattern detected in evidence data for type "${record.type}".`
      );
    }

    // Stage evidence (Host Boundary dispatch happens at invocation close)
    this.emitted.push({
      type: record.type,
      data: {
        ...record.data,
        _extension_id: this.extensionId,
        _invocation_id: this.invocationId,
        _emitted_at: new Date().toISOString(),
      },
    });
  }

  /**
   * Returns all staged evidence records (read by Host Boundary at invocation close).
   */
  getEmitted(): ReadonlyArray<EvidenceRecord> {
    return [...this.emitted];
  }
}
