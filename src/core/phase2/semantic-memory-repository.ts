/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Phase 2 Semantic Memory Repository (Minimal Runtime)
 * 📁 src/core/phase2/semantic-memory-repository.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * 🔒 In-Memory Store for WS-01 Scope:
 * يدعم الحالات الأربع للـ Walking Skeleton:
 *   PROPOSED | ACTIVE | REJECTED | STALE
 *
 * INVARIANT:
 * كل دالة من مغلفة بـ withTenantGuard للتحقق الصارم من وجود TenantContext
 * وعزل البيانات 100% بين المؤسسات (Tenant Scope Isolation).
 */

import { TenantContext } from './tenant-contracts';
import { assertTenantOwnership, withTenantGuard } from './tenant-guard';
import {
  isValidSemanticTransition,
  SemanticMemoryEntry,
  SemanticMemoryStatus,
} from './semantic-memory-contracts';

// In-Memory Repository Store لـ WS-01 Scope (Singleton على مستوى Node Process)
const globalStore =
  (globalThis as unknown as Record<string, Map<string, SemanticMemoryEntry>>)
    .__ZOON_SEMANTIC_MEMORY_STORE__ || new Map<string, SemanticMemoryEntry>();
(
  globalThis as unknown as Record<string, Map<string, SemanticMemoryEntry>>
).__ZOON_SEMANTIC_MEMORY_STORE__ = globalStore;
const MEMORY_STORE: Map<string, SemanticMemoryEntry> = globalStore;

/**
 * إضافة مفهوم جديد لحالة PROPOSED.
 */
export const proposeConcept = withTenantGuard(
  async (
    ctx: TenantContext,
    params: {
      concept: string;
      definition: string;
      source: string;
      evidence?: string[];
    }
  ): Promise<SemanticMemoryEntry> => {
    const id = `sm-${ctx.tenant_id}-${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 6)}`;

    const entry: SemanticMemoryEntry = {
      id,
      tenant_id: ctx.tenant_id,
      company_id: ctx.company_id,
      domain_id: ctx.domain_id ?? 'hr',
      concept: params.concept,
      definition: params.definition,
      source: params.source,
      authority: ctx.actor_role,
      evidence: params.evidence ?? [],
      version: 1,
      status: 'PROPOSED',
      effective_date: new Date().toISOString(),
      owner_id: ctx.actor_id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    MEMORY_STORE.set(id, entry);
    return entry;
  }
);

/**
 * تحديث حالة مفهوم (انتقال حالة معتمد).
 */
export const transitionConceptStatus = withTenantGuard(
  async (
    ctx: TenantContext,
    params: { id: string; targetStatus: SemanticMemoryStatus }
  ): Promise<SemanticMemoryEntry> => {
    const entry = MEMORY_STORE.get(params.id);

    if (!entry) {
      throw new Error(`NOT_FOUND: المفهوم [${params.id}] غير موجود.`);
    }

    // التحقق من الملكية المؤسسية (Tenant Ownership Assertion)
    assertTenantOwnership(entry.tenant_id, ctx);

    // التحقق من صحة انتقال الحالة وفق State Transition Table
    if (!isValidSemanticTransition(entry.status, params.targetStatus)) {
      throw new Error(
        `INVALID_STATE_TRANSITION: لا يجوز الانتقال من الحالة [${entry.status}] إلى [${params.targetStatus}].`
      );
    }

    entry.status = params.targetStatus;
    entry.updated_at = new Date().toISOString();

    MEMORY_STORE.set(entry.id, entry);
    return entry;
  }
);

/**
 * جلب المفاهيم النشطة (ACTIVE) الخاصة بـ Tenant معين حصراً.
 */
export const getActiveConcepts = withTenantGuard(
  async (
    ctx: TenantContext,
    params: { domainId?: string }
  ): Promise<SemanticMemoryEntry[]> => {
    const results: SemanticMemoryEntry[] = [];

    for (const entry of MEMORY_STORE.values()) {
      if (
        entry.tenant_id === ctx.tenant_id &&
        entry.status === 'ACTIVE' &&
        (!params.domainId || entry.domain_id === params.domainId)
      ) {
        results.push(entry);
      }
    }

    return results;
  }
);
