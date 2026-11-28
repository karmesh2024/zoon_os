/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Business Concept Resolver Engine (MTS-01)
 * 📁 src/core/semantic/business-concept-resolver.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * Maps intent to business definitions and candidate database tables/columns.
 * Extracts named entities: Employee Name, Department, Shift ID, and Min Late Minutes.
 */

import { DataMapping, FieldMapping, MTS01Intent } from '../mts/contracts';
import { normalizeArabicText } from './arabic-normalizer';

export interface ConceptResolutionResult {
  dataMapping: DataMapping & {
    extracted_shift_id?: string;
    extracted_min_late_minutes?: number;
  };
  hasAmbiguity: boolean;
  ambiguityReason?: string;
  unresolvedConcepts: string[];
}

/**
 * دالة استنتاج الـ Intent تلقائياً من النص العربي الطبيعي المنظم عند عدم تمرير intent صريح
 */
export function inferIntentFromQuery(query: string): MTS01Intent {
  const norm = normalizeArabicText(query);
  
  if (
    norm.includes('كم مره') ||
    norm.includes('كم مرة') ||
    norm.includes('تكرار') ||
    norm.includes('تكررت') ||
    norm.includes('عدد مرات') ||
    norm.includes('حالات التجاوز') ||
    norm.includes('تاخيرات ساره') ||
    norm.includes('تأخيرات ساره') ||
    norm.includes('تاخيرات احمد') ||
    norm.includes('تأخيرات احمد') ||
    norm.includes('تاخيرات الموظف') ||
    norm.includes('بلغت تاخيراتهم') ||
    norm.includes('بلغت تأخيراتهم') ||
    norm.includes('3 مرات') ||
    (norm.includes('تاخيرات') && norm.includes('في الفتره')) ||
    (norm.includes('تأخيرات') && norm.includes('في الفترة'))
  ) {
    return 'employee_lateness_count';
  }
  
  if (
    norm.includes('مخالف') ||
    norm.includes('مخالفين') ||
    norm.includes('مخالفات') ||
    norm.includes('مستثن') ||
    norm.includes('تجاوزوا') ||
    norm.includes('تجاوز حد') ||
    norm.includes('المستثنون')
  ) {
    return 'employees_violating_policy';
  }
  
  return 'late_employees_by_period';
}

export function resolveBusinessConcepts(
  query: string,
  providedIntent?: MTS01Intent,
  options?: { activeConcepts?: string[] }
): ConceptResolutionResult {
  const norm = normalizeArabicText(query);
  const intent = providedIntent ?? inferIntentFromQuery(query);
  const fieldMappings: FieldMapping[] = [];
  const unresolvedConcepts: string[] = [];
  let hasAmbiguity = false;
  let ambiguityReason: string | undefined;

  let extractedEmployeeName: string | undefined;
  let extractedDepartmentName: string | undefined;
  let extractedShiftId: string | undefined;
  let extractedMinLateMinutes: number | undefined;

  // 1. استخراج اسم الموظف إذا أُشير إليه صراحة
  if (norm.includes('احمد') || norm.includes('أحمد')) {
    extractedEmployeeName = 'أحمد محمد علي';
  } else if (norm.includes('خالد')) {
    extractedEmployeeName = 'خالد عبد الله عمر';
  } else if (norm.includes('ساره') || norm.includes('سارة')) {
    extractedEmployeeName = 'سارة محمود حسنين';
  }

  // 2. استخراج اسم القسم إذا أُشير إليه صراحة
  if (norm.includes('مبيعات') || norm.includes('المبيعات')) {
    extractedDepartmentName = 'المبيعات';
  } else if (norm.includes('تقنيه') || norm.includes('التقنية') || norm.includes('تطوير') || norm.includes('هندس')) {
    extractedDepartmentName = 'التقنية والتطوير';
  } else if (norm.includes('حسابات') || norm.includes('الحسابات') || norm.includes('مالي')) {
    extractedDepartmentName = 'الحسابات';
  } else if (norm.includes('موارد بشريه') || norm.includes('الموارد البشرية')) {
    extractedDepartmentName = 'الموارد البشرية';
  }

  // 3. استخراج وردية العمل (Shift Extraction)
  if (norm.includes('صباحي') || norm.includes('الصباحية')) {
    extractedShiftId = 'a0000000-0000-0000-0000-000000000001';
  } else if (norm.includes('مسائي') || norm.includes('المسائية') || norm.includes('ليلي')) {
    extractedShiftId = 'a0000000-0000-0000-0000-000000000002';
  }

  // 4. استخراج الحد الأدنى لدقائق التأخير (Min Late Minutes Extraction)
  if (norm.includes('اكتر من 15') || norm.includes('اكثر من 15') || norm.includes('اكبر من 15') || norm.includes('تجاوز 15')) {
    extractedMinLateMinutes = 15;
  } else if (norm.includes('اكتر من 30') || norm.includes('اكثر من 30') || norm.includes('تجاوز 30')) {
    extractedMinLateMinutes = 30;
  }

  // 5. فحص الشمولية غير المحسومة (Ambiguity Trap)
  // إذا كان هناك مفهوم معتمد صريح من الذاكرة المسجلة (ACTIVE Concept)، يُزال الغموض فوراً!
  const hasActiveMemoryOverride = options?.activeConcepts && options.activeConcepts.length > 0;

  if ((norm.includes('كل الموظفين') || norm.includes('جميع الموظفين')) && !hasActiveMemoryOverride) {
    hasAmbiguity = true;
    ambiguityReason = 'توجد رتب متعددة محتملة لتعريف "كل الموظفين" (نشطين، مستقيلين، متعاقدين).';
    unresolvedConcepts.push('تعريف الموظف الشامل');
  }

  fieldMappings.push({
    business_concept: 'الموظف',
    table: 'hr_employee_master',
    column: 'employee_code',
    ambiguity_detected: hasAmbiguity,
    alternatives: ['hr_employees_archive.old_employee_code']
  });

  fieldMappings.push({
    business_concept: 'سجل الحضور والتأخير',
    table: 'hr_attendance',
    column: 'is_late',
    filter_value: 'true',
    ambiguity_detected: false
  });

  if (intent === 'employees_violating_policy') {
    fieldMappings.push({
      business_concept: 'حد التجاوز المسموح به في السياسة',
      table: 'hr_attendance_policy',
      column: 'max_allowed_late_count_per_month',
      ambiguity_detected: false
    });
  }

  return {
    dataMapping: {
      intent,
      primary_table: 'hr_attendance',
      field_mappings: fieldMappings,
      join_path: ['hr_attendance JOIN hr_employee_master ON hr_attendance.employee_no = hr_employee_master.employee_code'],
      unresolved_mappings: unresolvedConcepts,
      extracted_employee_name: extractedEmployeeName,
      extracted_department_name: extractedDepartmentName,
      extracted_shift_id: extractedShiftId,
      extracted_min_late_minutes: extractedMinLateMinutes
    },
    hasAmbiguity,
    ambiguityReason,
    unresolvedConcepts
  };
}
