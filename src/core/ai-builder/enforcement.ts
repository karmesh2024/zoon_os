// ═══════════════════════════════════════════════════════════════════
// ZOON OS — Agent Generation Enforcement Layer
// ═══════════════════════════════════════════════════════════════════
//
// 📁 الملف: src/core/ai-builder/enforcement.ts
// 🎯 الغرض: فرض حدود الـ ROLE_TOOL_MATRIX على ما يولده الـ AI والمستخدم
// 📅 الإصدار: v1.0 | 2026-08-17
//
// المنطق: user_request ∩ ai_suggestion ∩ role_allowlist
// ═══════════════════════════════════════════════════════════════════

import type { AgentRole } from '@/core/swarm/universal-agent-roles';
import {
  ROLE_TOOL_MATRIX,
  getAllowedToolsForRole,
  isToolAllowedForRole,
  normalizeToolName,
  getMinThreshold,
  requiresApprovalForRole,
} from '@/core/swarm/role-tool-matrix';

// ── أنواع البيانات ─────────────────────────────────────────────────

/** إدخال المستخدم من الفورم المهيكل */
export interface AgentCreationForm {
  role: AgentRole;
  requestedTools: string[];        // الأدوات التي اختارها المستخدم (من allowlist الـ role فقط)
  description: string;             // الوصف الحر اللي يذهب للـ AI — بعد تحديد الحدود
  preferredTier?: 'fast' | 'smart' | 'ultra';
  // حقول الهوية الإضافية من الويزرد
  displayName?: string;
  agentKey?: string;
  avatarEmoji?: string;
  avatarUrl?: string;
  agentColor?: string;
  category?: string;
  defaultModel?: string;
  sop?: string;
}

/** ما ولده الـ AI من الـ agent-builder */
export interface AIGeneratedAgentConfig {
  agent_key: string;
  display_name: string;
  description: string;
  role: AgentRole;
  maturity_level: number;
  status: string;
  avatar_emoji: string;
  agent_color: string;
  category: string;
  routing_keywords: string[];
  routing_threshold: number;
  allowed_tools: string[];
  forbidden_tools: string[];
  default_model: string;
  max_steps: number;
  show_in_store: boolean;
  sop?: string;
}

/** الإعداد النهائي بعد التطبيق الإجباري */
export interface EnforcedAgentConfig extends AIGeneratedAgentConfig {
  requires_approval: boolean;
  enforcement_log: EnforcementLog;
}

/** سجل التغييرات التي أجراها الـ Enforcement */
export interface EnforcementLog {
  toolsRemovedByRole: string[];      // أدوات اقترحها الـ AI لكن حذفها الـ role boundary
  toolsRemovedByUser: string[];      // أدوات في الـ allowlist لكن لم يطلبها المستخدم
  thresholdAdjusted: boolean;        // هل تم رفع threshold لتطابق الحد الأدنى؟
  originalThreshold: number;
  enforcedThreshold: number;
  approvalEnforced: boolean;
}

// ── الدالة الرئيسية ────────────────────────────────────────────────

/**
 * enforceAgentGeneration
 *
 * تطبق حدود الـ ROLE_TOOL_MATRIX على ما ولده الـ AI وما طلبه المستخدم.
 * المنطق: تقاطع ثلاثي = ai_tools ∩ user_requested ∩ role_allowlist
 *
 * @param form     — إدخال المستخدم من الفورم المهيكل
 * @param aiConfig — ما ولده الـ AI من agent-builder
 * @returns        — الإعداد النهائي بعد التطبيق الإجباري
 */
export function enforceAgentGeneration(
  form: AgentCreationForm,
  aiConfig: AIGeneratedAgentConfig,
): EnforcedAgentConfig {
  const boundary = ROLE_TOOL_MATRIX[form.role];
  const allowlist = getAllowedToolsForRole(form.role);
  const minThreshold = getMinThreshold(form.role);
  const approvalRequired = requiresApprovalForRole(form.role);

  // ── 1. الأدوات: التقاطع الثلاثي ─────────────────────────────
  // يجب أن تكون الأداة:
  //   (أ) مقترحة من الـ AI أو مطلوبة من المستخدم
  //   (ب) مطلوبة من المستخدم صراحةً
  //   (ج) ضمن allowlist الدور
  const toolsRemovedByRole: string[] = [];
  const toolsRemovedByUser: string[] = [];

  // بناء مجموعة الأدوات الموحدة التي طلبها المستخدم (مع مترادفاتها)
  const normalizedUserTools = new Set(
    form.requestedTools.map(t => normalizeToolName(t))
  );

  const enforcedTools = aiConfig.allowed_tools.filter(tool => {
    // حذف ما ليس في allowlist الدور (بدعم المترادفات)
    if (!isToolAllowedForRole(form.role, tool)) {
      toolsRemovedByRole.push(tool);
      return false;
    }
    // حذف ما لم يطلبه المستخدم صراحةً (مع المترادفات)
    const normTool = normalizeToolName(tool);
    const userWanted = normalizedUserTools.has(normTool) ||
      form.requestedTools.some(ut => ut === tool || normalizeToolName(ut) === normTool);
    if (!userWanted) {
      toolsRemovedByUser.push(tool);
      return false;
    }
    return true;
  });

  // إضافة الأدوات التي طلبها المستخدم لكن لم يولّدها الـ AI (لضمان حفظها)
  const aiToolsNorm = new Set(aiConfig.allowed_tools.map(t => normalizeToolName(t)));
  for (const ut of form.requestedTools) {
    const normUt = normalizeToolName(ut);
    if (!aiToolsNorm.has(normUt) && isToolAllowedForRole(form.role, ut)) {
      enforcedTools.push(ut);
    }
  }

  // ── 2. Routing Threshold: لا يقل عن الحد الأدنى للدور ────────
  const originalThreshold = aiConfig.routing_threshold;
  const enforcedThreshold = Math.max(originalThreshold, minThreshold);
  const thresholdAdjusted = enforcedThreshold !== originalThreshold;

  // ── 3. Approval: يُفرض تلقائياً — الـ AI لا يملك رأياً فيه ──
  const approvalEnforced = approvalRequired;

  // ── 4. الدور: يُفرض من الفورم لا من اقتراح الـ AI ────────────
  // الفورم هو المرجع، حتى لو الـ AI اقترح دوراً مختلفاً
  const enforcedRole = form.role;

  // ── 5. تسجيل كل التغييرات ────────────────────────────────────
  const enforcementLog: EnforcementLog = {
    toolsRemovedByRole,
    toolsRemovedByUser,
    thresholdAdjusted,
    originalThreshold,
    enforcedThreshold,
    approvalEnforced,
  };

  if (toolsRemovedByRole.length > 0) {
    console.warn(
      `[Enforcement] 🛡️ Removed ${toolsRemovedByRole.length} tools violating role '${form.role}' boundary:`,
      toolsRemovedByRole
    );
  }
  if (thresholdAdjusted) {
    console.info(
      `[Enforcement] 📏 Threshold adjusted: ${originalThreshold} → ${enforcedThreshold} (min for '${form.role}')`
    );
  }

  return {
    ...aiConfig,
    role: enforcedRole,
    allowed_tools: enforcedTools,
    routing_threshold: enforcedThreshold,
    requires_approval: approvalEnforced,
    status: 'draft',   // يبقى draft حتى يمر على شاشة المراجعة
    enforcement_log: enforcementLog,
  };
}

/**
 * validateFormBeforeGeneration
 *
 * يتحقق من صحة الفورم قبل إرساله للـ AI.
 * يُستخدم في الـ UI والـ API route معاً.
 */
export function validateFormBeforeGeneration(form: AgentCreationForm): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!form.role) {
    errors.push('الدور الوظيفي (Role) مطلوب');
  }

  const desc = form.description || '';
  if (desc.trim().length < 3) {
    errors.push('وصف الوكيل مطلوب (3 أحرف على الأقل)');
  }

  // التحقق من الأدوات المسموحة مع فتح السماحية للأدوات الديناميكية والمخصصة
  if (Array.isArray(form.requestedTools) && form.requestedTools.length > 0) {
    const invalidTools = form.requestedTools.filter(t => !isToolAllowedForRole(form.role, t));
    if (invalidTools.length > 0) {
      console.warn(`[Enforcement] Warning: Custom tools requested for role ${form.role}:`, invalidTools);
    }
  }

  return { valid: errors.length === 0, errors };
}
