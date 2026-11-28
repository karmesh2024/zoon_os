// ═══════════════════════════════════════════════════════════════════
// ZOON OS — Role → Tool Allowlist Matrix (مصدر الحقيقة الوحيد)
// ═══════════════════════════════════════════════════════════════════
//
// 📁 الملف: src/core/swarm/role-tool-matrix.ts
// 🎯 الغرض: تحديد السقف المطلق للأدوات المسموحة لكل دور وظيفي
// 📅 الإصدار: v1.0 | 2026-08-17
//
// ⚠️  هذا الملف هو مصدر الحقيقة الوحيد للصلاحيات
//     لا يُعدَّل إلا بمراجعة كود صريحة ومتعمدة
// ═══════════════════════════════════════════════════════════════════

import type { AgentRole } from './universal-agent-roles';
export type { AgentRole };

// ── الأدوات الفعلية المعرّفة في النظام (من registry + library) ────
// هذه الأسماء مطابقة تماماً للـ IDs في:
//   src/core/functions/registry/*.ts
//   src/core/functions/library.ts
export const SYSTEM_TOOLS = {
  // ── أدوات القراءة من DB ─────────────────────────────────────
  READ_DB:       'get_real_data',                       // جلب بيانات من Supabase
  FINANCIAL:     'financial-calc-earnings',             // حساب مستحقات المناديب
  SETTLEMENTS:   'financial-list-pending-settlements',  // قائمة الطلبات غير المسواة
  AGENT_PROFIT:  'financial-calc-agent-profit',         // صافي ربح الوكيل

  // ── أدوات البحث الخارجي ────────────────────────────────────
  WEB_SEARCH:    'web-search',                          // بحث إنترنت عام
  WEB_FETCH:     'web-fetch',                           // جلب محتوى صفحة
  DEEP_RESEARCH: 'deep-research',                       // بحث عميق متعدد المصادر
  IMAGE_OCR:     'image-ocr',                           // استخراج نص من صورة
  EXTRACT_DATA:  'extract-data',                        // استخراج بيانات مهيكلة

  // ── أدوات التصدير والتقارير ───────────────────────────────
  EXPORT_PDF:    'export-pdf',                          // تصدير PDF
  EXPORT_EXCEL:  'export-excel',                        // تصدير Excel
  EXPORT_WORD:   'export-word',                         // تصدير Word
  CHART:         'native_chart',                        // رسم بياني مدمج
  TEXT_REPORT:   'text_report',                         // تقرير نصي

  // ── أدوات الملفات ─────────────────────────────────────────
  FILE_READ:     'file-read',                           // قراءة ملف
  FILE_WRITE:    'file-write',                          // كتابة ملف
  FILE_LIST:     'file-list',                           // قائمة الملفات
  FILE_STORAGE:  'file-to-storage',                     // رفع لـ Supabase Storage

  // ── أدوات التنسيق بين الوكلاء ────────────────────────────
  LIST_AGENTS:   'list_agents',                         // استعراض الوكلاء المتاحين
} as const;

// ── النوع المشتق من ثوابت الأدوات ────────────────────────────────
export type SystemTool = typeof SYSTEM_TOOLS[keyof typeof SYSTEM_TOOLS];

// ── حدود الدور الوظيفي ───────────────────────────────────────────
export interface RoleBoundary {
  /** السقف المطلق — الـ AI والمستخدم لا يمكنهما تجاوزه */
  toolAllowlist: SystemTool[];
  /** هل أي إخراج من هذا الوكيل يستلزم موافقة بشرية قبل التنفيذ؟ */
  requiresApproval: boolean;
  /** أقل routing_threshold مسموح — يمنع التوجيه الخاطئ للمهام الحساسة */
  minRoutingThreshold: number;
  /** وصف موجز للدور الوظيفي يظهر في الـ UI */
  label: string;
  /** أيقونة الدور */
  icon: string;
}

// ═══════════════════════════════════════════════════════════════════
// ★ الجدول الرئيسي — Role → Tool Allowlist
// ═══════════════════════════════════════════════════════════════════
export const ROLE_TOOL_MATRIX: Record<AgentRole, RoleBoundary> = {

  data_fetcher: {
    label: 'مجلب البيانات (Data Fetcher)',
    icon: '🗄️',
    toolAllowlist: [
      SYSTEM_TOOLS.READ_DB,
      SYSTEM_TOOLS.FINANCIAL,
      SYSTEM_TOOLS.SETTLEMENTS,
      SYSTEM_TOOLS.AGENT_PROFIT,
      SYSTEM_TOOLS.FILE_READ,
      SYSTEM_TOOLS.FILE_LIST,
      SYSTEM_TOOLS.LIST_AGENTS,
    ],
    requiresApproval: false,
    minRoutingThreshold: 0.65,
  },

  synthesizer: {
    label: 'محلل التقارير (Synthesizer)',
    icon: '📊',
    toolAllowlist: [
      SYSTEM_TOOLS.READ_DB,
      SYSTEM_TOOLS.FINANCIAL,
      SYSTEM_TOOLS.SETTLEMENTS,
      SYSTEM_TOOLS.AGENT_PROFIT,
      SYSTEM_TOOLS.CHART,
      SYSTEM_TOOLS.TEXT_REPORT,
      SYSTEM_TOOLS.EXPORT_PDF,
      SYSTEM_TOOLS.EXPORT_EXCEL,
      SYSTEM_TOOLS.EXPORT_WORD,
      SYSTEM_TOOLS.FILE_READ,
    ],
    requiresApproval: false,
    minRoutingThreshold: 0.65,
  },

  researcher: {
    label: 'باحث الإنترنت (Researcher)',
    icon: '🔍',
    toolAllowlist: [
      SYSTEM_TOOLS.WEB_SEARCH,
      SYSTEM_TOOLS.WEB_FETCH,
      SYSTEM_TOOLS.DEEP_RESEARCH,
      SYSTEM_TOOLS.IMAGE_OCR,
      SYSTEM_TOOLS.EXTRACT_DATA,
      SYSTEM_TOOLS.TEXT_REPORT,
    ],
    requiresApproval: false,
    minRoutingThreshold: 0.60,
  },

  executor: {
    label: 'المنفذ التشغيلي (Executor)',
    icon: '⚡',
    toolAllowlist: [
      SYSTEM_TOOLS.READ_DB,
      SYSTEM_TOOLS.FILE_WRITE,
      SYSTEM_TOOLS.FILE_STORAGE,
      SYSTEM_TOOLS.EXPORT_PDF,
      SYSTEM_TOOLS.EXPORT_EXCEL,
      // ⚠️ WRITE_DATABASE — يُضاف هنا صراحةً فقط عند توفره مستقبلاً
    ],
    requiresApproval: true,  // أي executor لازم موافقة بشرية دائماً
    minRoutingThreshold: 0.80,
  },

  guardian: {
    label: 'الحارس والمراقب (Guardian)',
    icon: '🛡️',
    toolAllowlist: [
      SYSTEM_TOOLS.READ_DB,
      SYSTEM_TOOLS.FINANCIAL,
      SYSTEM_TOOLS.LIST_AGENTS,
      SYSTEM_TOOLS.TEXT_REPORT,
    ],
    requiresApproval: false,
    minRoutingThreshold: 0.70,
  },

  system: {
    label: 'وكيل النظام (System)',
    icon: '⚙️',
    toolAllowlist: [
      SYSTEM_TOOLS.LIST_AGENTS,
      SYSTEM_TOOLS.FILE_LIST,
    ],
    requiresApproval: true,
    minRoutingThreshold: 0.85,
  },

  general: {
    label: 'وكيل عام (General)',
    icon: '🤖',
    toolAllowlist: [
      SYSTEM_TOOLS.WEB_SEARCH,
      SYSTEM_TOOLS.TEXT_REPORT,
    ],
    requiresApproval: false,
    minRoutingThreshold: 0.60,
  },

  restricted: {
    label: 'وكيل مقيد — Fail-Closed',
    icon: '🔒',
    toolAllowlist: [],  // fail-closed بطبيعته — أي أداة تحتاج إضافة صريحة
    requiresApproval: true,
    minRoutingThreshold: 0.95,
  },

  smith: {
    label: 'وكيل SMITH الخاص',
    icon: '🧠',
    toolAllowlist: [],  // يُحدد يدوياً لكل حالة — لا يُدار من الـ Builder
    requiresApproval: true,
    minRoutingThreshold: 0.90,
  },
};

// ═══════════════════════════════════════════════════════════════════
// ★ دوال مساعدة (Helper Functions)
// ═══════════════════════════════════════════════════════════════════

/**
 * دالة قياسية لتطوير وتوحيد أسماء الأدوات ومترادفاتها
 */
export function normalizeToolName(name: string): string {
  const clean = name.trim().toLowerCase().replace(/_/g, '-');
  if (clean === 'pdf-generator' || clean === 'pdf-generator3' || clean === 'pdf-report' || clean === 'export-pdf') return 'export-pdf';
  if (clean === 'excel-generator' || clean === 'export-excel') return 'export-excel';
  if (clean === 'word-generator' || clean === 'export-word') return 'export-word';
  if (clean === 'financial-fetcher' || clean === 'financial-calc-earnings') return 'financial-calc-earnings';
  if (clean === 'inventory-fetcher') return 'get_real_data';
  return name.trim();
}

/**
 * جلب الأدوات الأصلية (الكانونية) المسموحة لدور معين — للعرض في الواجهة فقط
 * تُعيد فقط الأدوات المسجلة في toolAllowlist بدون أي توسيع أو مترادفات
 */
export function getCanonicalToolsForRole(role: AgentRole): SystemTool[] {
  return [...(ROLE_TOOL_MATRIX[role]?.toolAllowlist ?? [])];
}

/**
 * جلب الأدوات المسموحة لدور معين مع تضمين جميع المترادفات المسجلة
 * تُستخدم حصراً في التحقق (validation) وليس في العرض (display)
 */
export function getAllowedToolsForRole(role: AgentRole): SystemTool[] {
  const tools = ROLE_TOOL_MATRIX[role]?.toolAllowlist ?? [];
  const expanded = new Set<string>();

  for (const t of tools) {
    expanded.add(t);
    expanded.add(t.replace(/-/g, '_'));
    expanded.add(t.replace(/_/g, '-'));
    if (t === 'export-pdf') {
      expanded.add('pdf_generator');
      expanded.add('pdf_generator3');
      expanded.add('pdf_report');
    }
    if (t === 'export-excel') expanded.add('excel_generator');
    if (t === 'export-word') expanded.add('word_generator');
    if (t === 'financial-calc-earnings') expanded.add('financial_fetcher');
  }

  return Array.from(expanded) as SystemTool[];
}

/**
 * التحقق مما إذا كانت أداة معينة مسموحة لدور معين
 */
export function isToolAllowedForRole(role: AgentRole, toolId: string): boolean {
  if (!role) return false; // Strict default deny if role is undefined
  const allowlist = getAllowedToolsForRole(role);
  const normInput = normalizeToolName(toolId);
  return allowlist.some(t => t === toolId || normalizeToolName(t) === normInput);
}

/**
 * جلب الحد الأدنى لـ routing_threshold لدور معين
 */
export function getMinThreshold(role: AgentRole): number {
  return ROLE_TOOL_MATRIX[role]?.minRoutingThreshold ?? 0.70;
}

/**
 * هل يستلزم الدور موافقة بشرية؟
 */
export function requiresApprovalForRole(role: AgentRole): boolean {
  return ROLE_TOOL_MATRIX[role]?.requiresApproval ?? false;
}

/**
 * جلب كل الأدوار كقائمة للـ UI مع metadata
 */
export function getAllRolesForUI(): { role: AgentRole; label: string; icon: string }[] {
  return (Object.entries(ROLE_TOOL_MATRIX) as [AgentRole, RoleBoundary][]).map(
    ([role, boundary]) => ({
      role,
      label: boundary.label,
      icon: boundary.icon,
    })
  );
}
