/**
 * ═══════════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Execution Plan IR Runtime Executor Engine
 * 📁 src/core/ir/ir-executor.ts
 * ═══════════════════════════════════════════════════════════════════
 * 
 * 🔒 Read-Only & Dynamic Parameterized Query Execution Engine:
 * Converts ExecutionPlanIR and ExecutionFilters deterministically into
 * parameterized SQL ($1, $2, $3) and executes against PostgreSQL/Supabase.
 * 
 * 🛑 RULES:
 * 1. Parameters ($1, $2, ...) carry ALL Filters: Dates, Employee, Department, Shift ID, and Min Late Minutes.
 * 2. Intent 03 evaluates policy violations ON A MONTHLY BASIS (DATE_TRUNC).
 * 3. Throws DATABASE_NOT_CONFIGURED error if no DB connection is available (NO FAKE MOCKS).
 */

import { ExecutionPlanIR, QueryResult } from '../mts/contracts';
import { validateExecutionPlanIR } from './ir-validator';
import { PostgresAdapter } from '../database/adapters/postgres-adapter';
import { logger } from '../utils/logger';
import { ExecutionEvidence } from '../phase2/execution-evidence';

export interface IRExecutionOptions {
  dbDsn?: string;
  adapter?: PostgresAdapter;
  evidence?: ExecutionEvidence;
}

export async function executeExecutionPlanIR(
  plan: ExecutionPlanIR,
  options: IRExecutionOptions
): Promise<QueryResult> {
  const startMs = Date.now();
  logger.info(`⚡ [MTS_EXECUTION_STARTED] Executing IR plan '${plan.plan_id}' for intent '${plan.intent}'...`);

  if (options.evidence) {
    options.evidence.mts_invoked = true;
    options.evidence.mts_execution_count = (options.evidence.mts_execution_count || 0) + 1;
  }

  // 1. التحقق الصارم من خطة الـ IR والعمليات الـ 9
  const validation = validateExecutionPlanIR(plan);
  if (!validation.isValid) {
    if (options.evidence) {
      options.evidence.execution_status = 'FAILED';
      options.evidence.failure_code = 'IR_VALIDATION_FAILED';
    }
    throw new Error(`IR_VALIDATION_FAILED: ${validation.errors.join(' | ')}`);
  }

  const filters = plan.filters || {};
  const params: unknown[] = [];
  const conditions: string[] = ['a.is_late = true'];

  // أ) التقييد الزمني الحتمي (Temporal Filter)
  if (filters.startDate) {
    params.push(filters.startDate);
    conditions.push(`a.attendance_date >= $${params.length}::date`);
  }
  if (filters.endDate) {
    params.push(filters.endDate);
    conditions.push(`a.attendance_date <= $${params.length}::date`);
  }

  // ب) فلترة الموظف المحدد (Employee Filter)
  if (filters.employeeName) {
    params.push(`%${filters.employeeName}%`);
    conditions.push(`e.full_name_ar ILIKE $${params.length}`);
  } else if (filters.employeeCode) {
    params.push(filters.employeeCode);
    conditions.push(`e.employee_code = $${params.length}`);
  }

  // ج) فلترة القسم المحدد (Department Filter)
  if (filters.departmentName) {
    params.push(filters.departmentName);
    conditions.push(`e.department_name = $${params.length}`);
  }

  // د) فلترة وردية العمل (Shift ID Filter)
  if (filters.shiftId) {
    params.push(filters.shiftId);
    conditions.push(`a.shift_id = $${params.length}::uuid`);
  }

  // هـ) فلترة الحد الأدنى لدقائق التأخير (Min Late Minutes Filter)
  if (filters.minLateMinutes && filters.minLateMinutes > 0) {
    params.push(filters.minLateMinutes);
    conditions.push(`a.late_minutes >= $${params.length}::int`);
  }

  const whereClause = conditions.join(' AND ');
  let sql = '';

  // 2. بناء استعلام SQL المأمون والمعلم ($1, $2, ...) بناءً على الـ Intent والقيود كاملة
  if (plan.intent === 'late_employees_by_period') {
    sql = `
      SELECT 
        e.employee_code,
        e.full_name_ar,
        e.department_name,
        a.attendance_date,
        a.check_in,
        a.late_minutes
      FROM hr_attendance a
      JOIN hr_employee_master e ON a.employee_no = e.employee_code
      WHERE ${whereClause}
      ORDER BY a.attendance_date DESC
      LIMIT 30;
    `.trim();

  } else if (plan.intent === 'employee_lateness_count') {
    sql = `
      SELECT 
        e.employee_code,
        e.full_name_ar,
        e.department_name,
        COUNT(a.attendance_id)::int AS total_late_count,
        SUM(a.late_minutes)::int AS total_late_minutes
      FROM hr_attendance a
      JOIN hr_employee_master e ON a.employee_no = e.employee_code
      WHERE ${whereClause}
      GROUP BY e.employee_code, e.full_name_ar, e.department_name
      ORDER BY total_late_count DESC
      LIMIT 30;
    `.trim();

  } else if (plan.intent === 'employees_violating_policy') {
    // التقييم الشهري الدقيق لتجاوز السياسة
    sql = `
      SELECT 
        e.employee_code,
        e.full_name_ar,
        e.department_name,
        TO_CHAR(a.attendance_date, 'YYYY-MM') AS violation_month,
        COUNT(a.attendance_id)::int AS late_count_in_month,
        p.max_allowed_late_count_per_month AS allowed_threshold,
        (COUNT(a.attendance_id) - p.max_allowed_late_count_per_month)::int AS violation_margin
      FROM hr_attendance a
      JOIN hr_employee_master e ON a.employee_no = e.employee_code
      CROSS JOIN hr_attendance_policy p
      WHERE ${whereClause}
      GROUP BY e.employee_code, e.full_name_ar, e.department_name, TO_CHAR(a.attendance_date, 'YYYY-MM'), p.max_allowed_late_count_per_month
      HAVING COUNT(a.attendance_id) > p.max_allowed_late_count_per_month
      ORDER BY late_count_in_month DESC;
    `.trim();

  } else {
    if (options.evidence) {
      options.evidence.execution_status = 'FAILED';
      options.evidence.failure_code = 'UNSUPPORTED_INTENT';
    }
    throw new Error(`UNSUPPORTED_INTENT: الـ Intent [${plan.intent}] غير مدعوم في منفذ الـ IR.`);
  }

  // D-4: فحص صريح لمنع Mocks في Production أو Acceptance
  if (!options.adapter && !options.dbDsn) {
    if (process.env.NODE_ENV === 'production' || process.env.RUN_MODE === 'e2e-acceptance') {
      if (options.evidence) {
        options.evidence.execution_status = 'FAILED';
        options.evidence.failure_code = 'DATABASE_NOT_CONFIGURED';
      }
      throw new Error('DATABASE_NOT_CONFIGURED: Production and Acceptance modes strictly require a real database connection (NO MOCKS).');
    }
    if (options.evidence) {
      options.evidence.execution_status = 'FAILED';
      options.evidence.failure_code = 'DATABASE_NOT_CONFIGURED';
    }
    throw new Error('DATABASE_NOT_CONFIGURED: لم يتم توفير اتصال قاعدة البيانات Supabase/PostgreSQL للتنفيذ.');
  }

  // 3. التنفيذ الفعلي المأمون عبر PostgresAdapter بدون أي بيانات وهمية (No Mocking)
  let rows: Record<string, unknown>[] = [];

  if (options.adapter) {
    rows = await options.adapter.executeReadOnly(sql, params);
  } else if (options.dbDsn) {
    const adapter = new PostgresAdapter(options.dbDsn);
    try {
      rows = await adapter.executeReadOnly(sql, params);
    } finally {
      await adapter.disconnect();
    }
  }

  const executionMs = Date.now() - startMs;
  logger.info(`✅ [MTS_EXECUTION_COMPLETED] IR plan '${plan.plan_id}' executed in ${executionMs}ms (${rows.length} rows).`);

  if (options.evidence) {
    options.evidence.execution_completed = true;
    options.evidence.row_count = rows.length;
    options.evidence.execution_status = 'SUCCEEDED';
  }

  return {
    rows,
    row_count: rows.length,
    execution_ms: executionMs,
    sql_executed: sql,
    params_used: params
  };
}
