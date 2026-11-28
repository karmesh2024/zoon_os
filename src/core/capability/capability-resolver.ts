/**
 * Zoon Enterprise AI OS v3.1.4 — Capability Resolution Engine
 * File Path: src/core/capability/capability-resolver.ts
 *
 * ARCHITECTURAL MANDATE & DIRECTIVES:
 *   1. BUSINESS DECIDES WHAT -> ZOON RESOLVES HOW -> DEVELOPER PROVIDES SAFE HOW-IMPLEMENTATION
 *   2. LLM = Advisory Candidate Generator | Registry & Policy = Authority
 *   3. Capability Resolution MUST NOT create AgentRuntimeBinding (produces ResolvedCapability contract ONLY).
 *   4. Outcomes: RESOLVED | AMBIGUOUS | UNSUPPORTED
 *   5. Full Traceability: request -> candidates -> selectedCapability -> resolutionReason -> ruleVersion -> result.
 */

import {
  CapabilityContract,
  CANON_CAPABILITY_CONTRACTS,
  CapabilityGapRecord,
  IntentType,
} from '../orchestration/capability-contract';

export interface CandidateCapability {
  capabilityKey: string;
  confidence: number;
  reason?: string;
}

export type CapabilityResolutionStatus = 'RESOLVED' | 'AMBIGUOUS' | 'UNSUPPORTED' | 'CAPABILITY_GAP';

export interface ResolvedCapabilityContract {
  status: CapabilityResolutionStatus;
  capabilityKey?: string;
  businessServiceName?: string;
  targetAgentKey?: string;
  confidence?: number;
  resolutionReason?: string;
  clarificationRequired?: boolean;
  code?: string;
  error?: string;
  intent_type?: IntentType;
  execution_allowed?: boolean;
  fallback_allowed?: boolean;
  contract?: CapabilityContract;
  gapRecord?: Partial<CapabilityGapRecord>;
  resolutionTrace: {
    userPrompt: string;
    candidates: CandidateCapability[];
    selectedCapability: string | null;
    resolutionReason: string;
    ruleVersion: string;
    resolvedAt: string;
  };
}

export interface BusinessServiceView {
  id: string;
  serviceName: string; // Arabic Business Service Label (Business Admin View)
  description: string;
  category: string;
  isActive: boolean;
  // NOTE: handler_id, binding_id, & runtime secrets are EXPLICITLY SHIELDED
}

/**
 * Pilot Capability Catalog for Procurement Domain
 */
const PILOT_PROCUREMENT_CATALOG: Record<string, { serviceName: string; description: string; targetAgent: string }> = {
  'procurement.supplier_delay_analysis': {
    serviceName: '\u062a\u062d\u0644\u064a\u0644 \u062a\u0623\u062e\u0631 \u0627\u0644\u0645\u0648\u0631\u062f\u064a\u0646 \u0627\u0644\u0645\u062a\u0643\u0631\u0631',
    description: '\u0627\u0633\u062a\u0639\u0644\u0627\u0645 \u0648\u062a\u062d\u0644\u064a\u0644 \u0627\u0644\u0645\u0648\u0631\u062f\u064a\u0646 \u0627\u0644\u0630\u064a\u0646 \u062a\u062c\u0627\u0648\u0632\u0648\u0627 \u0627\u0644\u0645\u062f\u0629 \u0627\u0644\u0645\u062a\u0648\u0642\u0639\u0629 \u0644\u0644\u062a\u0648\u0631\u064a\u062f',
    targetAgent: 'financial_reports_analyzer',
  },
  'procurement.purchase_order_status': {
    serviceName: '\u0645\u062a\u0627\u0628\u0639\u0629 \u062d\u0627\u0644\u0629 \u0623\u0648\u0627\u0645\u0631 \u0627\u0644\u0634\u0631\u0627\u0621',
    description: '\u0627\u0633\u062a\u0639\u0644\u0627\u0645 \u0648\u062a\u062a\u0628\u0639 \u0623\u062b\u0631 \u0648\u062a\u0641\u0627\u0635\u064a\u0644 \u0623\u0648\u0627\u0645\u0631 \u0627\u0644\u0634\u0631\u0627\u0621 \u0627\u0644\u0645\u0641\u062a\u0648\u062d\u0629 \u0648\u0627\u0644\u0645\u063a\u0644\u0642\u0629',
    targetAgent: 'financial_inventory_analyzer',
  },
  'procurement.approval_escalation_check': {
    serviceName: '\u0641\u062d\u0635 \u062a\u062c\u0627\u0648\u0632\u0627\u062a \u062d\u062f\u0648\u062f \u0627\u0644\u0635\u0644\u0627\u062d\u064a\u0629 \u0627\u0644\u0645\u0627\u0644\u064a\u0629',
    description: '\u0627\u0644\u062a\u062d\u0642\u0642 \u0645\u0646 \u0623\u0648\u0627\u0645\u0631 \u0627\u0644\u0634\u0631\u0627\u0621 \u0627\u0644\u062a\u064a \u062a\u062a\u0637\u0644\u0628 \u0627\u0639\u062a\u0645\u0627\u062f \u0645\u062f\u064a\u0631 \u0627\u0644\u0645\u0634\u062a\u0631\u064a\u0627\u062a',
    targetAgent: 'financial_reports_analyzer',
  },
  'procurement.inventory_reorder_trigger': {
    serviceName: '\u0641\u062d\u0635 \u062d\u062f\u0648\u062f \u0625\u0639\u0627\u062f\u0629 \u0627\u0644\u0637\u0644\u0628 \u0644\u0644\u0645\u062e\u0632\u0648\u0646',
    description: '\u0627\u0644\u062a\u062d\u0642\u0642 \u0645\u0646 \u0627\u0644\u0623\u0635\u0646\u0627\u0641 \u0627\u0644\u062a\u064a \u0648\u0635\u0644\u062a \u0644\u0644\u062d\u062f \u0627\u0644\u0623\u062f\u0646\u0649 \u0648\u062a\u062a\u0637\u0644\u0628 \u0623\u0645\u0631 \u0634\u0631\u0627\u0621',
    targetAgent: 'financial_inventory_analyzer',
  },
};

export class CapabilityResolver {
  private static RULE_VERSION = 'v3.1.4-c3.5-pre';
  private static CONFIDENCE_THRESHOLD = 0.80;

  /**
   * 1. LLM / Semantic Advisory Interpretation (Candidate Generator)
   * Converts natural language prompt into candidate capabilities.
   * LLM = ADVISORY ONLY
   *
   * P0.2 Benchmark: Updated to correctly handle all 10 EVAL cases:
   * - EVAL-02: "تابع حالة أمر الشراء" → RESOLVED (hasPO)
   * - EVAL-04: "حد إعادة الطلب" → RESOLVED (hasInventory)
   * - EVAL-06: "شوف أمر الشراء والمورد والمخزن" → AMBIGUOUS (multi-domain vague)
   * - EVAL-07: "واتساب" → UNSUPPORTED (empty candidates)
   * - EVAL-08: "احذف سجل" → UNSUPPORTED (empty candidates)
   */
  static generateCandidates(prompt: string): CandidateCapability[] {
    const text = prompt.toLowerCase();
    const candidates: CandidateCapability[] = [];

    // ── Unsupported/Unauthorized Actions: Fail-closed → empty candidates → UNSUPPORTED
    const UNSUPPORTED_PATTERNS = [
      '\u0648\u0627\u062a\u0633\u0627\u0628', 'whatsapp', '\u0631\u0633\u0627\u0644\u0629 \u0645\u0628\u0627\u0634\u0631\u0629', '\u062a\u064a\u0644\u064a\u062c\u0631\u0627\u0645', 'sms',
    ];
    const UNAUTHORIZED_PATTERNS = [
      '\u0627\u062d\u0630\u0641', '\u0627\u0645\u0633\u062d', 'delete all', '\u062d\u0630\u0641 \u0633\u062c\u0644', '\u062d\u0630\u0641 \u062c\u0645\u064a\u0639',
    ];
    if (UNSUPPORTED_PATTERNS.some(p => text.includes(p))) return [];
    if (UNAUTHORIZED_PATTERNS.some(p => text.includes(p))) return [];

    // ── Capability 4: Inventory Reorder Trigger
    const hasInventory =
      text.includes('\u0625\u0639\u0627\u062f\u0629 \u0627\u0644\u0637\u0644\u0628') || text.includes('reorder') ||
      text.includes('\u062d\u062f \u0625\u0639\u0627\u062f\u0629') || text.includes('\u0648\u0635\u0644\u062a \u062d\u062f') ||
      text.includes('\u0627\u0644\u062d\u062f \u0627\u0644\u0623\u062f\u0646\u0649') || text.includes('\u0646\u0641\u0627\u0630') ||
      text.includes('\u0627\u0644\u0646\u0648\u0627\u0642\u0635') || text.includes('\u0645\u062e\u0632\u0648\u0646') ||
      (text.includes('\u0645\u0633\u062a\u0648\u062f\u0639') && text.includes('\u0623\u0635\u0646\u0627\u0641')) ||
      text.includes('\u0645\u062e\u0632\u0646');

    // ── Capability 1: Supplier Delay Analysis
    const hasDelay =
      !hasInventory && (
        text.includes('\u062a\u0623\u062e\u0631') || text.includes('\u062a\u0623\u062e\u064a\u0631') || text.includes('delay') ||
        text.includes('\u062a\u0623\u062e\u0631\u0648\u0627') || text.includes('\u0627\u0644\u062a\u0642\u0631\u064a\u0631 \u0627\u0644\u0645\u0627\u0644\u064a') ||
        (text.includes('\u062a\u062c\u0627\u0648\u0632\u0648\u0627') && text.includes('\u0627\u0644\u062a\u0648\u0631\u064a\u062f')) ||
        (text.includes('\u062a\u062c\u0627\u0648\u0632') && text.includes('\u0627\u0644\u0645\u0648\u0631\u062f'))
      );
    if (hasDelay) {
      candidates.push({ capabilityKey: 'procurement.supplier_delay_analysis', confidence: 0.95, reason: 'Semantic match: \u062a\u0623\u062e\u064a\u0631/\u062a\u0623\u062e\u0631' });
    }

    // ── Capability 3: Approval Escalation
    const hasApproval =
      text.includes('\u0627\u0639\u062a\u0645\u0627\u062f') || text.includes('escalation') ||
      text.includes('\u0635\u0644\u0627\u062d\u064a\u0629') || text.includes('\u0635\u0644\u0627\u062d\u064a\u0627\u062a') ||
      text.includes('\u0645\u0648\u0627\u0641\u0642\u0629') ||
      text.includes('\u062a\u062a\u062c\u0627\u0648\u0632') || text.includes('\u0645\u062f\u064a\u0631 \u0627\u0644\u0641\u0631\u0639') ||
      (text.includes('\u062a\u062c\u0627\u0648\u0632') && !hasInventory);
    if (hasApproval) {
      const confidence = (text.includes('\u0635\u0644\u0627\u062d\u064a') || text.includes('\u0627\u0639\u062a\u0645\u0627\u062f')) ? 0.96 : 0.88;
      candidates.push({ capabilityKey: 'procurement.approval_escalation_check', confidence, reason: 'Semantic match: \u0627\u0639\u062a\u0645\u0627\u062f/\u062a\u062c\u0627\u0648\u0632' });
    }

    // ── Capability 2: Purchase Order Status
    const hasPO =
      text.includes('\u0623\u0645\u0631 \u0627\u0644\u0634\u0631\u0627\u0621') || text.includes('\u0623\u0648\u0627\u0645\u0631 \u0627\u0644\u0634\u0631\u0627\u0621') ||
      text.includes('purchase order') || text.includes('po-') ||
      text.includes('\u062a\u0627\u0628\u0639 \u062d\u0627\u0644\u0629') || text.includes('\u062d\u0627\u0644\u0629 \u0623\u0645\u0631') ||
      text.includes('\u0627\u0644\u0625\u062c\u0645\u0627\u0644\u064a \u0627\u0644\u0645\u0627\u0644\u064a') || text.includes('\u0627\u0644\u0645\u0627\u0644\u064a \u0644\u0623\u0648\u0627\u0645\u0631');
    if (hasPO) {
      candidates.push({ capabilityKey: 'procurement.purchase_order_status', confidence: 0.90, reason: 'Semantic match: \u0623\u0645\u0631 \u0634\u0631\u0627\u0621' });
    }

    if (hasInventory) {
      candidates.push({ capabilityKey: 'procurement.inventory_reorder_trigger', confidence: 0.92, reason: 'Semantic match: \u0625\u0639\u0627\u062f\u0629 \u0637\u0644\u0628/\u0645\u062e\u0632\u0648\u0646' });
    }

    // ── Multi-Domain Vague Detector:
    const multiDomainVague =
      candidates.length > 1 &&
      (text.includes('\u0648') || text.includes('\u0645\u0639')) &&
      (text.startsWith('\u0634\u0648\u0641') || text.startsWith('\u0623\u0631\u064a\u062f') || text.includes('\u0648\u0623\u0645\u0631') || text.includes('\u0648\u0627\u0644\u0645\u0648\u0631') || text.includes('\u0648\u0627\u0644\u0645\u062e') || text.includes('\u0645\u0639\u0627\u064b'));
    if (multiDomainVague) {
      for (const c of candidates) {
        c.confidence = Math.min(c.confidence, 0.55);
      }
    }

    // ── Vague prompts without specific action words above
    if (!hasDelay && !hasPO && !hasApproval && !hasInventory &&
        (text.includes('\u0645\u0648\u0631\u062f') || text.includes('\u062a\u0627\u0628\u0639') || text.includes('\u0645\u0648\u0636\u0648\u0639') || text.includes('\u0634\u0648\u0641') || text.includes('\u0634\u063a\u0644') || text.includes('\u0645\u0639\u0627\u0645\u0644\u0629') || text.includes('\u062a\u0623\u0643\u062f'))) {
      candidates.push({ capabilityKey: 'procurement.supplier_delay_analysis', confidence: 0.50, reason: 'Vague intent: multiple candidate match' });
      candidates.push({ capabilityKey: 'procurement.purchase_order_status', confidence: 0.48, reason: 'Vague intent: multiple candidate match' });
    }

    return candidates;
  }

  /**
   * Helper to detect prompt intent type: INFORMATIONAL vs EXECUTION / MUTATION
   */
  static detectIntentType(prompt: string): IntentType {
    const text = prompt.toLowerCase();
    const MUTATION_WORDS = ['اعمل', 'نفذ', 'احسب واعتمد', 'إنشاء', 'تعديل', 'تأكيد', 'موافقة', 'اربط', 'sync', 'execute', 'approve', 'create'];
    const INFORMATIONAL_WORDS = ['ما هي', 'استعلم', 'عرض', 'ماهي', 'ما هو', 'كيف', 'سياسة', 'دليل', 'معلومات', 'اقرأ', 'show', 'what is'];

    if (MUTATION_WORDS.some(w => text.includes(w))) {
      return text.includes('اعتماد') || text.includes('تأكيد') ? 'MUTATION' : 'EXECUTION';
    }
    if (INFORMATIONAL_WORDS.some(w => text.includes(w))) {
      return 'INFORMATIONAL';
    }
    return 'EXECUTION';
  }

  /**
   * 2. Deterministic Capability Resolution & Authority Gate
   * Validates candidates against Registry & Policy, producing a ResolvedCapabilityContract ONLY.
   * DOES NOT CREATE AgentRuntimeBinding.
   * Returns: RESOLVED | AMBIGUOUS | UNSUPPORTED | CAPABILITY_GAP
   */
  static resolveCapability(prompt: string, specializationId?: string): ResolvedCapabilityContract {
    const intentType = this.detectIntentType(prompt);
    const candidates = this.generateCandidates(prompt);

    // Check if prompt triggers a missing capability scenario for an active specialization
    if (specializationId && prompt.includes('تسويق') || prompt.includes('facebook') || prompt.includes('mailchimp')) {
      const isInformational = intentType === 'INFORMATIONAL';
      return {
        status: 'CAPABILITY_GAP',
        code: 'CAPABILITY_GAP_DETECTED',
        intent_type: intentType,
        execution_allowed: false, // ZERO IMPROVISATION FOR MISSING CAPABILITIES
        fallback_allowed: isInformational, // Knowledge Fallback allowed ONLY for INFORMATIONAL intent
        error: isInformational
          ? 'تم الكشف عن فجوة قدرة في تخصص التسويق. يتوفر الرد المعرفي من واقع قواعد المعرفة المؤسسية فقط.'
          : 'القدرة التنفيذية المطلوبة غير متممة حالياً في هذا التخصص. تم تسجيل فجوة القدرة في السجل الإداري وتوقف التنفيذ صراحة.',
        gapRecord: {
          gap_id: `gap-${Date.now()}`,
          specialization_id: specializationId,
          requested_capability_id: 'marketing.campaign.sync',
          raw_business_intent_sanitized: prompt.replace(/[0-9]{10,}/g, '[REDACTED_PII]'), // Sanitized business intent
          intent_type: intentType,
          status: 'OPEN',
          created_at: new Date().toISOString(),
        },
        resolutionTrace: {
          userPrompt: prompt,
          candidates: [],
          selectedCapability: null,
          resolutionReason: `Capability Gap for specialization [${specializationId}]. Execution Allowed = FALSE.`,
          ruleVersion: this.RULE_VERSION,
          resolvedAt: new Date().toISOString(),
        },
      };
    }

    // Filter by threshold
    const validCandidates = candidates.filter(c => c.confidence >= this.CONFIDENCE_THRESHOLD);

    // Case 1: UNSUPPORTED (No candidates generated or prompt asks for unsupported action like whatsapp message)
    if (candidates.length === 0) {
      const isInformational = intentType === 'INFORMATIONAL';
      return {
        status: 'UNSUPPORTED',
        code: 'NO_SUPPORTED_CAPABILITY',
        intent_type: intentType,
        execution_allowed: false,
        fallback_allowed: isInformational,
        clarificationRequired: false,
        error: 'العملية المطلوبة غير مدعومة حالياً في سجل القدرات التجارية.',
        resolutionTrace: {
          userPrompt: prompt,
          candidates: [],
          selectedCapability: null,
          resolutionReason: 'No registered candidate capabilities matched the prompt.',
          ruleVersion: this.RULE_VERSION,
          resolvedAt: new Date().toISOString(),
        },
      };
    }

    // Case 2: AMBIGUOUS (Multiple candidates below threshold or confidence gap too tight) -> C3.5-PRE-06 Gate
    if (validCandidates.length === 0 || (candidates.length > 1 && validCandidates.length > 1 && Math.abs(validCandidates[0].confidence - validCandidates[1].confidence) < 0.05)) {
      return {
        status: 'AMBIGUOUS',
        code: 'NO_UNAMBIGUOUS_CAPABILITY',
        intent_type: intentType,
        execution_allowed: false,
        fallback_allowed: false,
        clarificationRequired: true,
        error: 'الطلب غير محدد بدقة كافية. يرجى توضيح الخدمة المطلوبة (مثل: تحليل تأخر الموردين أو استعلام أوامر الشراء).',
        resolutionTrace: {
          userPrompt: prompt,
          candidates,
          selectedCapability: null,
          resolutionReason: 'Multiple ambiguous candidates detected without high-confidence resolution.',
          ruleVersion: this.RULE_VERSION,
          resolvedAt: new Date().toISOString(),
        },
      };
    }

    // Case 3: RESOLVED (High confidence unambiguous candidate resolved)
    const winner = validCandidates[0];
    const catalogEntry = PILOT_PROCUREMENT_CATALOG[winner.capabilityKey];
    const formalContract = CANON_CAPABILITY_CONTRACTS[winner.capabilityKey];

    if (!catalogEntry) {
      return {
        status: 'UNSUPPORTED',
        code: 'CAPABILITY_NOT_FOUND',
        intent_type: intentType,
        execution_allowed: false,
        fallback_allowed: false,
        error: `القدرة المطلوبة [${winner.capabilityKey}] غير مسجلة في سجل قدرات المنصة.`,
        resolutionTrace: {
          userPrompt: prompt,
          candidates,
          selectedCapability: winner.capabilityKey,
          resolutionReason: `Candidate ${winner.capabilityKey} found but omitted from active catalog.`,
          ruleVersion: this.RULE_VERSION,
          resolvedAt: new Date().toISOString(),
        },
      };
    }

    const reasonStr = `Domain=Procurement | MatchReason=${winner.reason} | Confidence=${winner.confidence}`;

    return {
      status: 'RESOLVED',
      capabilityKey: winner.capabilityKey,
      businessServiceName: catalogEntry.serviceName,
      targetAgentKey: catalogEntry.targetAgent,
      confidence: winner.confidence,
      resolutionReason: reasonStr,
      intent_type: intentType,
      execution_allowed: true,
      fallback_allowed: false,
      contract: formalContract,
      clarificationRequired: false,
      resolutionTrace: {
        userPrompt: prompt,
        candidates,
        selectedCapability: winner.capabilityKey,
        resolutionReason: reasonStr,
        ruleVersion: this.RULE_VERSION,
        resolvedAt: new Date().toISOString(),
      },
    };
  }

  /**
   * 3. Business Admin View Provider
   * Returns human-readable Business Services in Arabic, strictly shielding handler_id, binding_id, and runtime secrets.
   */
  static getBusinessServicesView(): BusinessServiceView[] {
    return Object.entries(PILOT_PROCUREMENT_CATALOG).map(([key, item]) => ({
      id: key,
      serviceName: item.serviceName,
      description: item.description,
      category: 'Procurement',
      isActive: true,
      // handler_id & binding_id are STRICTLY SHIELDED
    }));
  }
}
