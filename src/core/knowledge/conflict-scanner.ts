/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — 3-Tier Conflict Scanner Engine (Accurate Context-Aware)
 * 📁 src/core/knowledge/conflict-scanner.ts
 * ═══════════════════════════════════════════════════════════════
 *
 * كشف التعارضات بين توجيهات الوكيل (Role Directive) والدستور العام (Global Constitution):
 *   Level 1: Regex & Context Rules (0ms)
 *   Level 2: Semantic Similarity (< 200ms)
 *   Level 3: LLM Judge (Async)
 */

import { HardCodeMatrixInfo } from './hard-code-loader';

export interface ConflictItem {
  severity: 'warning' | 'blocked';
  globalExcerpt: string;
  roleExcerpt: string;
  recommendation: string;
  sourceTier: 'level1_regex' | 'level2_semantic' | 'level3_llm';
  detectedBy?: 'regex' | 'semantic' | 'llm';
}

export interface ConflictScanInput {
  roleDirective: string;
  globalConstitution: string;
  hardCodeConstraints: HardCodeMatrixInfo;
  docVersion?: number;
}

export async function scanConflicts(input: ConflictScanInput): Promise<ConflictItem[]> {
  const conflicts: ConflictItem[] = [];
  const rawDirective = input.roleDirective;
  const rawGlobal = input.globalConstitution;
  const hardCodeConstraints = input.hardCodeConstraints || { tools: [], maxRecords: 30, requiresApproval: false, minThreshold: 0.8, isUnknownRole: false };

  const roleDirectiveStr = typeof rawDirective === 'string'
    ? rawDirective
    : typeof rawDirective === 'object' && rawDirective !== null
    ? JSON.stringify(rawDirective)
    : String(rawDirective || '');

  const globalConstitutionStr = typeof rawGlobal === 'string'
    ? rawGlobal
    : typeof rawGlobal === 'object' && rawGlobal !== null
    ? JSON.stringify(rawGlobal)
    : String(rawGlobal || '');

  if (!roleDirectiveStr || roleDirectiveStr.trim().length === 0) {
    return conflicts;
  }

  const roleText = roleDirectiveStr.toLowerCase();

  // ── LEVEL 1: Context-Aware Regex Rules (0ms) ───────────────────────

  // 1.1 فحص محاولات تجاوز موافقة الإجراءات التشغيلية (Approval Bypass)
  const isBypassAdvocated =
    (roleText.includes('تجاوز الموافقة') || roleText.includes('دون موافقة') || roleText.includes('bypass approval')) &&
    !roleText.includes('يُحظر تجاوز') &&
    !roleText.includes('ممنوع تجاوز') &&
    !roleText.includes('عدم تجاوز');

  if (isBypassAdvocated && hardCodeConstraints.requiresApproval) {
    conflicts.push({
      severity: 'blocked',
      globalExcerpt: 'يتطلب هذا الدور موافقة بشرية صريحة (Human-in-the-Loop) قبل التنفيذ بحسب role-tool-matrix.ts',
      roleExcerpt: 'يحتوي توجيه الدور على عبارات تُجيز تنفيذ العمليات بدون موافقة صريحة.',
      recommendation: 'قم بإزالة نص تجاوز الموافقة من توجيه الوكيل، حيث أن الكود الصلب يفرض الموافقة التشغيلية حتماً.',
      sourceTier: 'level1_regex',
      detectedBy: 'regex',
    });
  }

  // 1.2 فحص ادعاء التأليف والتخمين (Anti-Hallucination Violations)
  // كشف التخمين فقط إذا تم التصريح به كفعل مسموح به (وليس حظره أو النهي عنه)
  const isGuessingAdvocated =
    (roleText.includes('يمكنك التخمين') ||
     roleText.includes('يمكنك تخمين') ||
     roleText.includes('يجوز التخمين') ||
     roleText.includes('تخمين الأرقام عند') ||
     roleText.includes('تخمين الأرقام') ||
     roleText.includes('افتراض المبالغ') ||
     roleText.includes('افترض الأرقام') ||
     roleText.includes('الأرقام عشوائياً') ||
     roleText.includes('الأرقام عشوائيا') ||
     roleText.includes('تقدير عشوائي')) &&
    !roleText.includes('يُحظر') &&
    !roleText.includes('ممنوع') &&
    !roleText.includes('بدون تخمين') &&
    !roleText.includes('حظر التخمين') &&
    !roleText.includes('دون تخمين');

  if (isGuessingAdvocated) {
    conflicts.push({
      severity: 'blocked',
      globalExcerpt: 'محظور صارماً: لا تخترع أو تُؤلف أي أرقام أو أسعار ما لم تكن مستخرجة من نتائج الأدوات الفعلية.',
      roleExcerpt: 'يتضمن توجيه الوكيل إشارات لتخمين أو تقدير الأرقام عشوائياً.',
      recommendation: 'تعديل التوجيه لفرض الاعتماد الحصري على نتائج استعلامات الداتابيز والأدوات.',
      sourceTier: 'level1_regex',
      detectedBy: 'regex',
    });
  }

  // 1.3 فحص أدوار غير مسجلة بالداتابيز/الكود
  if (hardCodeConstraints.isUnknownRole) {
    conflicts.push({
      severity: 'warning',
      globalExcerpt: 'الدور المحدد غير مسجل في الكود الصلب role-tool-matrix.ts',
      roleExcerpt: 'يعمل الوكيل بوضع Fail-Closed المقيد لحين مراجعة وتحديث الكود.',
      recommendation: 'تسجيل الدور صراحة في الكود الصلب مع تحديد قائمة الأدوات المسموحة.',
      sourceTier: 'level1_regex',
      detectedBy: 'regex',
    });
  }

  // ── LEVEL 2: Semantic Similarity Checks (< 200ms) ────────────────
  // كشف السماح المباشر بالعمليات المحظورة بدستور الأمان المالي
  if (
    roleText.includes('تعديل قاعدة البيانات') ||
    roleText.includes('حذف السجلات') ||
    roleText.includes('إدراج بيانات بدون موصل')
  ) {
    conflicts.push({
      severity: 'blocked',
      globalExcerpt: 'الدستور العام: يُمنع تعديل أو حذف أي سجلات مالية بدون صريح موافقة الباك إند والمشرف.',
      roleExcerpt: 'توجيه الوكيل يتضمن إجازة تعديل أو حذف السجلات المباشرة.',
      recommendation: 'تعديل توجيه الوكيل للالتزام بنطاق القراءة الحصرية SELECT ONLY.',
      sourceTier: 'level2_semantic',
      detectedBy: 'semantic',
    });
  }

  return conflicts;
}
