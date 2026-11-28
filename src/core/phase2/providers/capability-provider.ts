/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS — Capability Provider Abstraction Layer
 * 📁 src/core/phase2/providers/capability-provider.ts
 * ═══════════════════════════════════════════════════════════════════
 *
 * يفصل CapabilityBinder عن تفاصيل التنفيذ المباشرة لـ MTS-01.
 *
 * ⚠️  C2.0 Closure — 0-A:
 * تم حذف الـ Mock Branch الداخلي نهائياً. لا Mock هنا.
 * الـ Fixtures المستخدمة في الاختبارات تعيش في ملفات Test فقط
 * عبر `jest.spyOn(PostgresAdapter.prototype, 'executeReadOnly')`.
 */

import { CapabilityBindingResult } from '../capability-contracts';
import { QueryResult, ExecutionPlanIR } from '../../mts/contracts';
import { executeExecutionPlanIR } from '../../ir/ir-executor';

export interface CapabilityProviderExecutionParams {
  bindingResult: CapabilityBindingResult;
  dbDsn?: string;
  executionPlan: ExecutionPlanIR;
}

export interface CapabilityProvider {
  providerId: string;
  execute(params: CapabilityProviderExecutionParams): Promise<QueryResult>;
}

/**
 * منفّذ MTS-01 IR القياسي.
 * يشترط `dbDsn` دائماً — لا mock، لا fallback صامت.
 * في الاختبارات: استخدم `jest.spyOn(PostgresAdapter.prototype, 'executeReadOnly')`.
 */
export class MTSIRCapabilityProvider implements CapabilityProvider {
  public readonly providerId = 'mts-01-ir-provider';

  public async execute(params: CapabilityProviderExecutionParams): Promise<QueryResult> {
    const { dbDsn, executionPlan } = params;

    // 0-A: حظر صريح بلا dsn — لا mock، لا fallback
    if (!dbDsn) {
      throw new Error(
        'PROVIDER_NO_DSN: MTSIRCapabilityProvider requires a real database connection (dbDsn). ' +
        'In unit tests, use jest.spyOn(PostgresAdapter.prototype, "executeReadOnly") as a fixture. ' +
        'Never pass a mock result directly through the Provider.'
      );
    }

    return await executeExecutionPlanIR(executionPlan, { dbDsn });
  }
}

export class CapabilityProviderRegistry {
  private providers = new Map<string, CapabilityProvider>();

  constructor() {
    const mtsProvider = new MTSIRCapabilityProvider();
    this.register(mtsProvider);
    // تسجيل hr_core_service كـ Alias رسمي لمنفذ IR لخدمات HR
    this.providers.set('hr_core_service', mtsProvider);
  }

  public register(provider: CapabilityProvider): void {
    this.providers.set(provider.providerId, provider);
  }

  public resolve(providerId?: string): CapabilityProvider {
    if (!providerId) {
      throw new Error('PROVIDER_ID_REQUIRED: Capability execution requires an explicit providerId.');
    }
    if (!this.providers.has(providerId)) {
      throw new Error(`PROVIDER_NOT_FOUND: Capability provider '${providerId}' is not registered in CapabilityProviderRegistry.`);
    }
    return this.providers.get(providerId)!;
  }
}

export const globalCapabilityProviderRegistry = new CapabilityProviderRegistry();
