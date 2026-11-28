// ⚠️ C2.0 Closure 0-B: تم إزالة @ts-nocheck — الملف الآن خاضع لفحص TypeScript الكامل.
/**
 * Zoon OS Swarm State Definitions v2.1
 * تعديلات: تتبع الحصة، حالة Sandbox، Tier فعلي، إصلاح التكرار
 */

export type AgentKey =
  | "orchestrator"
  | "accounting"
  | "inventory"
  | "reports"
  | "notifications"
  | "researcher"
  | "smith"
  | "general"
  | "direct_calculator"
  | "task_decomposer"
  | "qa_reflector"
  | "conflict_resolver"
  | "parallel_executor";

/** إشارات التحكم في الـ graph — ليست وكلاء حقيقيين */
export type SwarmSignal = "__swarm_completed__" | "__swarm_failed__";

/** النوع الموحد للنية — وكيل حقيقي أو إشارة تحكم */
export type IntentValue = AgentKey | SwarmSignal;

/** backward compatibility — استخدم AgentKey في الكود الجديد */
export type AgentType = AgentKey;

/** إشارة التوجيه من orchestrator — مرشّح فقط، لا قرار نهائي */
export interface RoutingSignal {
  suggestedAgent: AgentKey;
  confidence: number;
  source: 'semantic' | 'keyword' | 'fallback';
  semanticScore: number;
  keywordHit: boolean;
}

// ════════════════════════════════════════════════
//  [P0-Fix] تتبع الحصة والـ Tier
// ════════════════════════════════════════════════
export type ModelTier = 'ultra' | 'smart' | 'fast' | 'cheap';

export interface TierUsage {
  tier: ModelTier;
  modelName: string;
  requested: boolean;      // هل هذا هو المطلوب؟
  actual: boolean;         // هل هذا هو المُستخدم فعلياً؟
  quotaRemaining: number;  // كم طلب متبقي؟
  quotaTotal: number;
  quotaResetAt: string;    // ISO timestamp
  wasFallback: boolean;    // هل حدث Fallback؟
  fallbackReason?: string; // لماذا؟ (quota | unhealthy | timeout)
}

// ════════════════════════════════════════════════
//  [P0-Fix] حالة Sandbox
// ════════════════════════════════════════════════
export type SandboxStatus =
  | 'cold'        // لم يُنشأ بعد
  | 'warming'     // جاري التهيئة
  | 'ready'       // جاهز
  | 'busy'        // مشغول بتنفيذ كود
  | 'error'       // خطأ
  | 'timeout';    // انتهت المهلة

export interface SandboxInfo {
  sessionId: string;
  templateId: string;
  status: SandboxStatus;
  lastUsedAt?: string;
  libraries: string[];     // المكتبات المُثبتة
  memoryMB: number;
  cpuCores: number;
}

// ════════════════════════════════════════════════
//  [P0-Fix] نتيجة أداة مُفصّلة
// ════════════════════════════════════════════════
export interface ToolResultDetail {
  toolName: string;
  args: Record<string, any>;
  output?: any;
  error?: string;
  executionTimeMs: number;
  sandboxExecution?: boolean; // هل نُفذ في Sandbox؟
  imagesGenerated?: string[];  // مسارات الصور المُنتجة
}

// ════════════════════════════════════════════════
//  AgentOutput المُحسّن
// ════════════════════════════════════════════════
export interface AgentOutput {
  agentId: AgentType;

  // [P0-Fix] النتيجة المُكتوبة بدقة
  result: {
    text?: string;
    data?: any;           // بيانات منظمة (JSON)
    images?: string[];    // مسارات الصور
    files?: string[];     // مسارات الملفات (PDF, Excel)
    error?: string;       // خطأ واضح للمستخدم
  };

  // [P0-Fix] نتائج الأدوات مُفصّلة
  toolResults?: ToolResultDetail[];

  // [P0-Fix] معلومات الـ Tier
  tierUsed?: TierUsage;

  confidence: number;
  tokensUsed: number;
  duration: number;
  error?: string;
  timestamp: string;
}

// ════════════════════════════════════════════════
//  TraceStep المُحسّن
// ════════════════════════════════════════════════
export interface TraceStep {
  timestamp: string;
  agent: AgentType;
  action: string;
  input?: any;
  output?: any;

  // للبحث الدلالي
  similarityScore?: number | null;

  // Waterfall Level (1-4)
  routingLevel?: number;

  // [P0-Fix] معلومات الـ Model الكاملة
  modelUsed?: string;
  tierUsed?: ModelTier;
  wasFallback?: boolean;

  // [P0-Fix] حالة Sandbox في هذه الخطوة
  sandboxStatus?: SandboxStatus;

  metadata?: Record<string, any>;
}

// ════════════════════════════════════════════════
//  UsageRecord المُحسّن
// ════════════════════════════════════════════════
export interface UsageRecord {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUSD: number;
  modelName: string;

  // [P0-Fix] تتبع الحصة
  tierQuotaBefore: Record<ModelTier, number>;
  tierQuotaAfter: Record<ModelTier, number>;

  // [P0-Fix] أخطاء Rate Limit
  rateLimitHits?: Array<{
    tier: ModelTier;
    timestamp: string;
    retryAfterMs: number;
  }>;
}

// ════════════════════════════════════════════════
//  [P0-Fix] سجل خطأ مُفصّل
// ════════════════════════════════════════════════
export interface ErrorRecord {
  message: string;
  code: string;           // QUOTA_EXHAUSTED | SANDBOX_TIMEOUT | TOOL_EXECUTION_FAILED | ...
  tier?: ModelTier;
  agent?: AgentType;
  toolName?: string;
  isRecoverable: boolean; // هل يمكن إعادة المحاولة؟
  recoverySuggestion: string; // نص للمستخدم
  timestamp: string;
}

// ════════════════════════════════════════════════
//  [P0-Fix] نتيجة SMITH محددة
// ════════════════════════════════════════════════
export interface SMITHResult {
  executionPath: 'single-path' | 'multi-path';
  stepsCount: number;
  sandboxUsed: boolean;
  imagesGenerated: string[];
  filesGenerated: string[];
  complexityScore: number;
  complexityBreakdown: string[];
}

// ════════════════════════════════════════════════
//  Pending Action & Conflict Record
// ════════════════════════════════════════════════
export interface PendingAction {
  type: string;
  critique?: string;
  originalOutput?: any;
  options: string[];
}

export interface ConflictRecord {
  agents: string[];
  field: string;
  values: any[];
  severity: 'warning' | 'critical';
  resolvedBy?: 'auto' | 'human';
  resolution?: string;
}

// ════════════════════════════════════════════════
//  [V4.0 Spec] مخزن السياق الموحد وسجل المصداقية
// ════════════════════════════════════════════════
export interface ReportProvenance {
  executionMode: 'llm_structured' | 'llm_tiered_retry' | 'deterministic_fallback';
  modelUsed?: string;
  bufferHits: string[];
  verificationPassed: boolean;
  generatedAt: string;
}

export interface SharedContextBuffer {
  /** المفاتيح المركبة المتطابقة مع: domain:metric:dateFrom:dateTo */
  entries: Record<string, {
    data: any;
    writtenBy: AgentKey;
    writtenAt: string;
    isFrozen: boolean;
  }>;
}

// ════════════════════════════════════════════════
//  [HMA Integration] MasterConfig & StrategicHints
// ════════════════════════════════════════════════
export interface MasterConfig {
  routingEngine: 'hybrid' | 'llm' | 'keywords';
  performanceTier: 'smart' | 'pro' | 'ultra';
  securityLevel: 'strict' | 'standard';
  maxIterations: number;
  timeoutMs: number;
  activePersonaId?: string;
}

export interface StrategicHints {
  preferredApproach?: 'thorough' | 'fast';
  riskTolerance?: 'high' | 'low';
  domainFocus?: string[];
}

// ════════════════════════════════════════════════
//  ZoonState المُحسّن الكامل
// ════════════════════════════════════════════════
export interface ZoonState {
  // ─── HMA Master Policy & Hints ───
  masterConfig?: MasterConfig;
  strategicHints?: StrategicHints;

  // ─── مخزن السياق الموحد وسجل المصداقية ───
  sharedContextBuffer?: SharedContextBuffer;
  reportProvenance?: ReportProvenance;
  // ─── معرّفات السياق ───
  userId: string;
  teamId: string | null;
  sessionId: string;
  userInput: string;
  userFeedback?: string;
  userJwt?: string;
  searchEnginePreference?: string;

  // ─── التوجيه ───
  /** إشارة من orchestrator — مرشّح فقط، لا يُستخدم مباشرة */
  routingSignal?: RoutingSignal;

  /** القرار النهائي من unified_planner */
  intent: IntentValue;
  intentConfidence: number;
  routingLevel?: number;
  activeAgent: AgentKey;

  // ─── مخرجات الوكلاء ───
  agentOutputs: Partial<Record<AgentKey, AgentOutput>>;
  smithResult?: SMITHResult;

  // ─── الملفات والصور ───
  images: string[];
  /** ✅ url بدل base64 لتجنب تخزين بيانات ثقيلة في الحالة */
  files?: { name: string; type: string; url: string }[];

  // ─── HITL ───
  pendingApproval: boolean;
  pendingAction?: PendingAction;
  isApproved?: boolean;

  // ─── الأخطاء والتعارضات ───
  conflicts?: ConflictRecord[];
  errorState?: {
    lastError: ErrorRecord;
    errorCount: number;
    failedAgent?: AgentKey;
    recoveryAttempted: boolean;
    recoverySuccessful?: boolean;
  };

  // ─── الاستهلاك والتكلفة ───
  usage?: UsageRecord;
  /** ميزانية التكلفة لمنع Spawn Storm */
  costBudget?: {
    maxTokens: number;
    consumedTokens: number;
    maxLlmCalls: number;
    consumedLlmCalls: number;
  };

  // ─── Sandbox ───
  sandbox?: SandboxInfo;

  // ─── الأمان والتحكم ───
  iterationCount: number;
  maxIterations: number;

  // ─── التتبع ───
  trace: TraceStep[];

  // ─── التوقيتات ───
  startedAt: string;
  completedAt?: string;

  // ─── Agent Runtime Binding & Delegation (C2.0 Closure P3) ───
  /**
   * الربط الرسمي بين القدرة والوكيل المُختار بواسطة Agent Registry.
   * يُملأ حصراً بواسطة Registry / Binding layer — لا يُعيَّن مباشرة من LLM أو Router.
   */
  agentRuntimeBinding?: import('../phase2/agent-runtime-binding').AgentRuntimeBinding;

  /** المهمة الفرعية الصريحة الناتجة عن التفويض المأمون (تنفصل عن userInput) */
  delegatedTask?: string;

  /** السياق المُهيكل الكامل للتفويض */
  delegationContext?: import('../security/agent-delegation-pipeline').DelegationContext;

  /** عمق التفويض الحالي لمجابهة الحلقات اللانهائية */
  __delegationDepth?: number;

  // ─── التخطيط ───
  plan?: {
    intent: 'calculation' | 'visualization' | 'query' | 'mixed';
    complexity: 'low' | 'medium' | 'high';
    needsSandbox: boolean;
    needsData: boolean;
    canAnswerDirectly: boolean;
    isComplex: boolean;
    agents: AgentKey[];
    strategy: 'single' | 'parallel' | 'sequential';
    targetTables: string[];
    fallbackTables?: string[];
    dataFilters?: Record<string, unknown>;
    estimatedDurationMs: number;
    requiredLibraries?: string[];
    nativeToolKey?: string;
    steps: string[];
  };
}
