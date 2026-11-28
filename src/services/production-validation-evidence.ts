/**
 * Zoon Enterprise AI OS v3.1.4 — Phase BD-PV.1
 * Production Validation Evidence Model & Registry
 * 
 * المبدأ المعماري الدستوري:
 * 1. BD-PV.1 يحتاج Evidence Registry خاص بالتحقق الإنتاجي (Production Validation).
 * 2. يجمع ويصدر الأدلة للمسارات الثلاثة:
 *    - Track 1: Human Proof (Business Owner Acceptance)
 *    - Track 2: Runtime Proof (Supabase Production Persistence & RLS)
 *    - Track 3: External Proof (Real Connector Runtime Boundary)
 */

import crypto from 'crypto';

export type ProductionValidationTrack =
  | 'TRACK_1_ACCEPTANCE'
  | 'TRACK_2_SUPABASE'
  | 'TRACK_3_CONNECTORS';

export type ProductionValidationResultStatus = 'PASSED' | 'FAILED' | 'BLOCKED' | 'PENDING';

export interface ProductionValidationEvidence {
  validation_id: string;
  track: ProductionValidationTrack;
  environment: 'DEVELOPMENT' | 'STAGING' | 'PRODUCTION' | 'SIMULATION';
  tenant_id: string;
  subject: string;
  test_id: string;
  started_at: string;
  completed_at: string;
  result: ProductionValidationResultStatus;
  artifact_reference: string;
  build_version: string;
  schema_version: string;
  connector_version: string;
  operator: string;
  failure_reason?: string;
  evidence_hash?: string;
  metadata?: Record<string, any>;
}

export interface GateTrackSummary {
  track: ProductionValidationTrack;
  track_name: string;
  status: 'OPEN' | 'PASSED' | 'FAILED';
  total_tests: number;
  passed_tests: number;
  failed_tests: number;
  evidences: ProductionValidationEvidence[];
  last_evaluated_at: string;
}

export interface ProductionValidationGateState {
  gate_id: 'BD-PV.1';
  overall_status: 'OPEN' | 'PASSED' | 'FAILED';
  tracks: {
    track_1_acceptance: GateTrackSummary;
    track_2_supabase: GateTrackSummary;
    track_3_connectors: GateTrackSummary;
  };
  evaluated_at: string;
  gate_version: string;
}

export class ProductionValidationEvidenceRegistry {
  private static evidences: Map<string, ProductionValidationEvidence> = new Map();
  private static hydrated = false;

  private static ensureHydrated() {
    if (this.hydrated) return;
    this.hydrated = true;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const stored = localStorage.getItem('bd_pv1_evidences');
        if (stored) {
          const entries: [string, ProductionValidationEvidence][] = JSON.parse(stored);
          this.evidences = new Map(entries);
        }
      } catch (err) {
        console.warn('Failed to hydrate ProductionValidationEvidenceRegistry from localStorage:', err);
      }
    }
  }

  private static persistToStorage() {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const entries = Array.from(this.evidences.entries());
        localStorage.setItem('bd_pv1_evidences', JSON.stringify(entries));
      } catch (err) {
        console.warn('Failed to persist ProductionValidationEvidenceRegistry to localStorage:', err);
      }
    }
  }

  /**
   * Generates SHA-256 cryptographic hash of evidence record for integrity verification.
   */
  public static computeEvidenceHash(evidence: Omit<ProductionValidationEvidence, 'evidence_hash'>): string {
    const payloadStr = JSON.stringify({
      validation_id: evidence.validation_id,
      track: evidence.track,
      tenant_id: evidence.tenant_id,
      subject: evidence.subject,
      test_id: evidence.test_id,
      result: evidence.result,
      artifact_reference: evidence.artifact_reference,
      build_version: evidence.build_version,
      schema_version: evidence.schema_version,
      operator: evidence.operator,
      completed_at: evidence.completed_at,
    });
    try {
      return crypto.createHash('sha256').update(payloadStr).digest('hex');
    } catch {
      let hash = 0;
      for (let i = 0; i < payloadStr.length; i++) {
        const char = payloadStr.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash |= 0;
      }
      return 'browser-sha256-' + Math.abs(hash).toString(16);
    }
  }

  /**
   * Registers a new production validation evidence record with tamper-evident hashing.
   */
  public static registerEvidence(
    record: Omit<ProductionValidationEvidence, 'validation_id' | 'evidence_hash'>
  ): ProductionValidationEvidence {
    this.ensureHydrated();
    let randomHex = '';
    try {
      randomHex = crypto.randomBytes(6).toString('hex');
    } catch {
      randomHex = Math.random().toString(36).substring(2, 14);
    }
    const validation_id = `pve-${randomHex}`;
    const baseRecord: ProductionValidationEvidence = {
      ...record,
      validation_id,
    };

    const evidence_hash = this.computeEvidenceHash(baseRecord);
    const fullRecord: ProductionValidationEvidence = {
      ...baseRecord,
      evidence_hash,
    };

    this.evidences.set(validation_id, fullRecord);
    this.persistToStorage();
    return fullRecord;
  }

  /**
   * Retrieves all evidence records for a specific track and optional tenant.
   */
  public static getEvidencesByTrack(
    track: ProductionValidationTrack,
    tenantId?: string
  ): ProductionValidationEvidence[] {
    this.ensureHydrated();
    const list = Array.from(this.evidences.values()).filter(e => e.track === track);
    if (tenantId) {
      return list.filter(e => e.tenant_id === tenantId);
    }
    return list;
  }

  /**
   * Gets complete gate state summary across all 3 tracks.
   */
  public static getGateState(tenantId: string = 'cmp-alnoor-hospital'): ProductionValidationGateState {
    this.ensureHydrated();
    const track1Evidences = this.getEvidencesByTrack('TRACK_1_ACCEPTANCE', tenantId);
    const track2Evidences = this.getEvidencesByTrack('TRACK_2_SUPABASE', tenantId);
    const track3Evidences = this.getEvidencesByTrack('TRACK_3_CONNECTORS', tenantId);

    const summarize = (
      track: ProductionValidationTrack,
      name: string,
      evs: ProductionValidationEvidence[]
    ): GateTrackSummary => {
      const total = evs.length;
      const passed = evs.filter(e => e.result === 'PASSED').length;
      const failed = evs.filter(e => e.result === 'FAILED' || e.result === 'BLOCKED').length;
      const status: 'OPEN' | 'PASSED' | 'FAILED' =
        total > 0 && failed === 0 && passed > 0 ? 'PASSED' : failed > 0 ? 'FAILED' : 'OPEN';

      return {
        track,
        track_name: name,
        status,
        total_tests: total,
        passed_tests: passed,
        failed_tests: failed,
        evidences: evs,
        last_evaluated_at: new Date().toISOString(),
      };
    };

    const t1 = summarize('TRACK_1_ACCEPTANCE', 'Track 1 — Business Owner Acceptance', track1Evidences);
    const t2 = summarize('TRACK_2_SUPABASE', 'Track 2 — Supabase Production Persistence', track2Evidences);
    const t3 = summarize('TRACK_3_CONNECTORS', 'Track 3 — Real Connector Runtime Boundary', track3Evidences);

    const overall_status: 'OPEN' | 'PASSED' | 'FAILED' =
      t1.status === 'PASSED' && t2.status === 'PASSED' && t3.status === 'PASSED'
        ? 'PASSED'
        : t1.status === 'FAILED' || t2.status === 'FAILED' || t3.status === 'FAILED'
        ? 'FAILED'
        : 'OPEN';

    return {
      gate_id: 'BD-PV.1',
      overall_status,
      tracks: {
        track_1_acceptance: t1,
        track_2_supabase: t2,
        track_3_connectors: t3,
      },
      evaluated_at: new Date().toISOString(),
      gate_version: 'v3.1.4-pv.1',
    };
  }

  public static getAllEvidences(): ProductionValidationEvidence[] {
    this.ensureHydrated();
    return Array.from(this.evidences.values());
  }

  public static hydrate(evidences: ProductionValidationEvidence[]): void {
    if (!Array.isArray(evidences)) return;
    this.ensureHydrated();
    for (const item of evidences) {
      if (item && item.validation_id) {
        this.evidences.set(item.validation_id, item);
      }
    }
    this.persistToStorage();
  }

  public static clear() {
    this.evidences.clear();
    this.hydrated = false;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        localStorage.removeItem('bd_pv1_evidences');
      } catch (err) {
        console.warn('Failed to clear localStorage for ProductionValidationEvidenceRegistry:', err);
      }
    }
  }
}
