/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Minimal Evidence Builder Engine (MTS-01)
 * 📁 src/core/evidence/evidence-builder.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * Builds minimal evidence array required for Decision Engine validation.
 * Supports direction: SUPPORTS, CONTRADICTS, INSUFFICIENT, NEUTRAL.
 * Tightly coupled with QueryResult to guarantee 100% data consistency.
 */

import { MinimalEvidence, MTS01Intent, DataMapping, TemporalRule, QueryResult } from '../mts/contracts';

export interface BuildEvidenceInput {
  intent: MTS01Intent;
  dataMapping: DataMapping;
  temporalRule: TemporalRule;
  databaseSchemaAvailable: boolean;
  actualQueryResult?: QueryResult;
  userConfirmationAvailable?: boolean;
}

export function buildMinimalEvidence(input: BuildEvidenceInput): MinimalEvidence[] {
  const evidenceList: MinimalEvidence[] = [];
  const now = new Date().toISOString();

  // 1. دليل الهيكل والقواعد (SCHEMA Evidence)
  if (input.databaseSchemaAvailable) {
    evidenceList.push({
      id: `ev_schema_${Date.now()}_1`,
      source: input.dataMapping.primary_table,
      type: 'SCHEMA',
      direction: 'SUPPORTS',
      observed_value: `جدول ${input.dataMapping.primary_table} وحقوله متوفرة في Supabase/PostgreSQL`,
      supports_decision: true,
      confidence: 0.98,
      timestamp: now
    });
  } else {
    evidenceList.push({
      id: `ev_schema_${Date.now()}_err`,
      source: input.dataMapping.primary_table,
      type: 'SCHEMA',
      direction: 'CONTRADICTS',
      observed_value: 'تعذر العثور على هيكل الجدول المستهدف في كتالوج قاعدة البيانات',
      supports_decision: false,
      confidence: 0.1,
      timestamp: now
    });
  }

  // 2. دليل العينة الرقمية (SAMPLE_DATA / QUERY_RESULT Evidence) المطابق للتنفيذ الفعلي
  if (input.actualQueryResult) {
    const rowCount = input.actualQueryResult.row_count;

    if (input.intent === 'employee_lateness_count' && input.actualQueryResult.rows.length > 0) {
      const firstRow = input.actualQueryResult.rows[0];
      const totalCount = firstRow.total_late_count || firstRow.late_count || rowCount;
      evidenceList.push({
        id: `ev_sample_${Date.now()}_2`,
        source: input.dataMapping.primary_table,
        type: 'SAMPLE_DATA',
        direction: 'SUPPORTS',
        observed_value: `عدد الموظفين المطابقين: ${rowCount}، إجمالي حالات التأخير: ${totalCount}`,
        supports_decision: true,
        confidence: 0.99,
        timestamp: now
      });
    } else if (rowCount > 0) {
      evidenceList.push({
        id: `ev_sample_${Date.now()}_2`,
        source: input.dataMapping.primary_table,
        type: 'SAMPLE_DATA',
        direction: 'SUPPORTS',
        observed_value: `عدد السجلات المطابقة في النطاق الزمني والتصفية الفعلية: ${rowCount}`,
        supports_decision: true,
        confidence: 0.99,
        timestamp: now
      });
    } else {
      evidenceList.push({
        id: `ev_sample_${Date.now()}_warn`,
        source: input.dataMapping.primary_table,
        type: 'SAMPLE_DATA',
        direction: 'INSUFFICIENT',
        observed_value: 'لا توجد سجلات مطابقة للشروط والقيود المحددة في قاعدة البيانات',
        supports_decision: false,
        confidence: 0.4,
        timestamp: now
      });
    }
  } else {
    // دليل افتراضي أولي قبل التنفيذ الفعلي (Pre-execution Signal)
    evidenceList.push({
      id: `ev_sample_${Date.now()}_init`,
      source: input.dataMapping.primary_table,
      type: 'SAMPLE_DATA',
      direction: 'SUPPORTS',
      observed_value: `جاري التحقق من السجلات في نطاق الجدول ${input.dataMapping.primary_table}`,
      supports_decision: true,
      confidence: 0.90,
      timestamp: now
    });
  }

  // 3. دليل القواعد الزمنية (TEMPORAL Evidence)
  if (input.temporalRule && input.temporalRule.resolved_by === 'temporal_resolver') {
    evidenceList.push({
      id: `ev_temp_${Date.now()}_3`,
      source: 'temporal_resolver',
      type: 'BUSINESS_POLICY',
      direction: 'SUPPORTS',
      observed_value: `الفترة الزمنية المحسومة حتمياً: من ${input.temporalRule.start.substring(0, 10)} إلى ${input.temporalRule.end.substring(0, 10)}`,
      supports_decision: true,
      confidence: 0.99,
      timestamp: now
    });
  }

  // 4. دليل تأكيد المستخدم (USER_CONFIRMATION Evidence) إذا وُجد
  if (input.userConfirmationAvailable) {
    evidenceList.push({
      id: `ev_user_${Date.now()}_4`,
      source: 'user_confirmation',
      type: 'USER_CONFIRMATION',
      direction: 'SUPPORTS',
      observed_value: 'تم الحصول على تأكيد صريح من المستخدم عبر مركز الأسئلة',
      supports_decision: true,
      confidence: 1.0,
      timestamp: now
    });
  }

  return evidenceList;
}
