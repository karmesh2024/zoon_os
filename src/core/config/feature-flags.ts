// @ts-nocheck
/**
 * Feature Flags — تفعيل/تعطيل كل مرحلة على حدة
 * ✅ DEFAULTS أولاً ثم ENV (لا العكس)
 * ✅ Caching لتجنب قراءة ENV في كل استدعاء
 */

export interface ZoonFeatureFlags {
  contextCompaction:     boolean; // FF_COMPACTION
  progressiveDisclosure: boolean; // FF_PROGRESSIVE
  subAgentIsolation:     boolean; // FF_ISOLATION
  outputGuardrails:      boolean; // FF_GUARDRAILS
  knowledgeGraph:        boolean; // FF_KG
  memoryTrustScore:      boolean; // FF_TRUST
  multiTenancyRLS:       boolean; // FF_MULTITENANT
}

const DEFAULTS: ZoonFeatureFlags = {
  contextCompaction:     false,
  progressiveDisclosure: false,
  subAgentIsolation:     false,
  outputGuardrails:      false,
  knowledgeGraph:        true,  // ✅ مفعل افتراضياً للمكونات من جهة العميل
  memoryTrustScore:      false,
  multiTenancyRLS:       false,
};

// ✅ Cache per cold start — لا قراءة ENV في كل استدعاء
let _cache: ZoonFeatureFlags | null = null;

function readFromEnv(): Partial<ZoonFeatureFlags> {
  // نعيد فقط القيم المعرفة حقاً، لكي لا نمسح الـ DEFAULTS بـ false في المتصفح
  const env: Partial<ZoonFeatureFlags> = {};
  if (process.env.FF_COMPACTION !== undefined) env.contextCompaction = process.env.FF_COMPACTION === 'true';
  if (process.env.FF_PROGRESSIVE !== undefined) env.progressiveDisclosure = process.env.FF_PROGRESSIVE === 'true';
  if (process.env.FF_ISOLATION !== undefined) env.subAgentIsolation = process.env.FF_ISOLATION === 'true';
  if (process.env.FF_GUARDRAILS !== undefined) env.outputGuardrails = process.env.FF_GUARDRAILS === 'true';
  if (process.env.FF_KG !== undefined) env.knowledgeGraph = process.env.FF_KG === 'true';
  if (process.env.FF_TRUST !== undefined) env.memoryTrustScore = process.env.FF_TRUST === 'true';
  if (process.env.FF_MULTITENANT !== undefined) env.multiTenancyRLS = process.env.FF_MULTITENANT === 'true';
  return env;
}

export function getFeatureFlags(): ZoonFeatureFlags {
  // ✅ DEFAULTS أولاً، ENV تُلغيها فقط إن كانت موجودة
  return _cache ??= { ...DEFAULTS, ...readFromEnv() };
}

export function refreshFlags(): void {
  _cache = null; // للـ tests فقط
}

export function isEnabled(flag: keyof ZoonFeatureFlags): boolean {
  return getFeatureFlags()[flag];
}
