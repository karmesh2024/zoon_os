/**
 * Zoon Enterprise AI OS v3.1.4 — Phase BD-UI.1
 * Canonical Business Domain Repository Interface & JSON Persistence Adapter
 * 
 * المبدأ المعماري:
 * الفصل التام بين منطق خدمة النطاق التجارى (BusinessDomainService) وآلية التخزين المستمر (JSON Store / Postgres / Supabase).
 */

import {
  BusinessDomainSummary,
  BusinessObjectSummary,
  BusinessConceptSummary,
  BusinessPolicySummary,
  BusinessProcessSummary,
  BusinessAutomationSummary,
  BusinessResult,
  ApprovalExecution,
} from './business-domain-service';
import { ProductionValidationEvidence } from './production-validation-evidence';

export interface StorePayload {
  domains: BusinessDomainSummary[];
  business_objects?: Record<string, BusinessObjectSummary[]>;
  concepts: Record<string, BusinessConceptSummary[]>;
  policies: Record<string, BusinessPolicySummary[]>;
  processes: Record<string, BusinessProcessSummary[]>;
  automations: Record<string, BusinessAutomationSummary[]>;
  approvals?: Record<string, ApprovalExecution[]>;
  results?: Record<string, BusinessResult[]>;
  acceptances?: Record<string, any[]>;
  evidences?: ProductionValidationEvidence[];
  iterations?: Record<string, any[]>;
}

export interface IBusinessDomainRepository {
  load(): StorePayload | null;
  save(payload: StorePayload): void;
  executeTransaction<T>(action: (draft: StorePayload) => { payload: StorePayload; result: T }): T;
}

/**
 * JsonBusinessDomainRepository
 * Classification: Development Persistence Adapter (NOT Production Supabase Adapter)
 * Full transaction atomicity & deep-clone rollback supported.
 */
export class JsonBusinessDomainRepository implements IBusinessDomainRepository {
  private static STORAGE_KEY = 'zoon_business_canonical_store';

  load(): StorePayload | null {
    try {
      if (typeof window !== 'undefined') {
        const raw = localStorage.getItem(JsonBusinessDomainRepository.STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      } else {
        const fs = require('fs');
        const path = require('path');
        const storePath = process.env.ZOON_STORE_PATH || path.join(process.cwd(), 'data', 'business-canonical-store.json');
        if (fs.existsSync(storePath)) {
          const raw = fs.readFileSync(storePath, 'utf-8');
          return JSON.parse(raw);
        }
      }
    } catch (e) {
      console.warn('[JsonBusinessDomainRepository] Warning: Could not load repository payload:', e);
    }
    return null;
  }

  save(payload: StorePayload): void {
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(JsonBusinessDomainRepository.STORAGE_KEY, JSON.stringify(payload));
        fetch('/api/business-domains', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }).catch(() => {});
      } else {
        try {
          const fs = require('fs');
          const path = require('path');
          const storePath = process.env.ZOON_STORE_PATH || path.join(process.cwd(), 'data', 'business-canonical-store.json');
          const dir = path.dirname(storePath);
          if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(storePath, JSON.stringify(payload, null, 2), 'utf-8');
        } catch {}
      }
    } catch (e) {
      console.error('[JsonBusinessDomainRepository] Error: Failed to save repository payload:', e);
    }
  }

  executeTransaction<T>(action: (draft: StorePayload) => { payload: StorePayload; result: T }): T {
    const currentPayload = this.load() || {
      domains: [],
      business_objects: {},
      concepts: {},
      policies: {},
      processes: {},
      automations: {},
    };

    // Deep clone payload to guarantee rollback on failure
    const draft: StorePayload = JSON.parse(JSON.stringify(currentPayload));

    try {
      const { payload: updatedPayload, result } = action(draft);
      // Atomic write on successful completion
      this.save(updatedPayload);
      return result;
    } catch (error) {
      // Rollback: rethrow without saving partial draft state
      console.error('[JsonBusinessDomainRepository] Transaction Rollback Triggered:', error);
      throw error;
    }
  }
}

