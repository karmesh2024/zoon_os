/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — MTS-01 Frozen Intents
 * 📁 src/core/mts/intents.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * 🛑 Frozen Intents for MTS-01 HR Attendance.
 * No fourth intent can be added prior to full MTS approval.
 */

import { MTS01Intent } from './contracts';

export const FROZEN_MTS01_INTENTS: readonly MTS01Intent[] = [
  'late_employees_by_period',
  'employee_lateness_count',
  'employees_violating_policy'
] as const;

export interface IntentMetadata {
  intent: MTS01Intent;
  title_ar: string;
  description_ar: string;
  example_queries: string[];
}

export const INTENT_METADATA_MAP: Record<MTS01Intent, IntentMetadata> = {
  late_employees_by_period: {
    intent: 'late_employees_by_period',
    title_ar: 'الموظفون المتأخرون خلال فترة محددة',
    description_ar: 'قائمة بالموظفين الذين سُجل لهم تأخير في الحضور خلال فترة زمنية معينة',
    example_queries: [
      'هات الموظفين اللي اتأخروا في الفترة من 1 أغسطس لـ 15 أغسطس',
      'مين اتأخر الشهر ده؟',
      'عرض المتأخرين الأسبوع الماضي'
    ]
  },
  employee_lateness_count: {
    intent: 'employee_lateness_count',
    title_ar: 'عدد مرات تأخر موظف أو قسم خلال فترة',
    description_ar: 'حساب إجمالي وتكرار حالات التأخير لموظف معين أو لجميع موظفي قسم معين',
    example_queries: [
      'كم مرة اتأخر أحمد علي خلال الشهر؟',
      'إجمالي مرات تأخير قسم التقنية الشهر الماضي',
      'عدد مرات تأخير موظفي الحسابات'
    ]
  },
  employees_violating_policy: {
    intent: 'employees_violating_policy',
    title_ar: 'الموظفون الذين تجاوزوا سياسة التأخير المعتمدة',
    description_ar: 'استخراج قائمة بالموظفين الذين تجاوزوا العتبة المسموحة للتأخير المحددة في سياسة الشركة',
    example_queries: [
      'مين تجاوز سياسة التأخير المعتمدة؟',
      'الموظفون المخالفون لسياسة الحضور وانصراف الشهر الحالي',
      'استخراج تجاوزات الحضور المسموح بها'
    ]
  }
};

export function isMTS01Intent(intentStr: string): intentStr is MTS01Intent {
  return FROZEN_MTS01_INTENTS.includes(intentStr as MTS01Intent);
}
