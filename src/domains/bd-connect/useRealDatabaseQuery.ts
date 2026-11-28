/**
 * Zoon OS v3.1.4 — useRealDatabaseQuery Hook
 *
 * Hook يربط الـ Workspace بالبيانات الحقيقية من Neon/Supabase PostgreSQL
 * عبر /api/admin/database/query (Read-Only فقط)
 */

'use client';

import { useState, useCallback } from 'react';

export interface QueryResult {
  success: boolean;
  rows: Record<string, unknown>[];
  rowCount: number;
  latencyMs: number;
  engine: string;
  maskedDsn: string;
  executedAt: string;
  message: string;
  error?: string;
}

export interface UseRealDatabaseQueryOptions {
  /** DSN المباشر — إذا كان فارغاً يستخدم DATABASE_URL من الخادم */
  customUrl?: string;
  /** معرف الاتصال للـ logging */
  connectionId?: string;
  /** الحد الأقصى للصفوف */
  limit?: number;
}

/**
 * Hook لتنفيذ استعلامات SELECT حقيقية من Neon/Supabase في الـ Workspace
 *
 * @example
 * const { data, loading, runQuery } = useRealDatabaseQuery({ connectionId: 'neon_test_db' });
 * await runQuery('SELECT * FROM purchase_orders ORDER BY created_at DESC');
 */
export function useRealDatabaseQuery(options: UseRealDatabaseQueryOptions = {}) {
  const { customUrl, connectionId = 'default', limit = 100 } = options;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<QueryResult | null>(null);

  const runQuery = useCallback(async (sql: string, params: unknown[] = []): Promise<QueryResult | null> => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/admin/database/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customUrl,
          connectionId,
          sql,
          params,
          limit,
        }),
      });

      const result: QueryResult = await res.json();

      if (!res.ok || !result.success) {
        throw new Error(result.error || 'فشل تنفيذ الاستعلام');
      }

      setData(result);
      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'خطأ غير متوقع';
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
  }, [customUrl, connectionId, limit]);

  const reset = useCallback(() => {
    setData(null);
    setError(null);
  }, []);

  return { data, loading, error, runQuery, reset };
}

// ── استعلامات جاهزة مُعرَّفة مسبقاً للـ Workspace ──────────────────────────

export const PRESET_WORKSPACE_QUERIES = {
  /** أحدث 50 طلب شراء */
  purchaseOrders: `
    SELECT id, po_number, supplier_name, total_amount, status, created_at
    FROM purchase_orders
    ORDER BY created_at DESC
    LIMIT 50
  `,
  /** قائمة الموردين */
  suppliers: `
    SELECT id, name, contact_email, phone, country, status
    FROM suppliers
    ORDER BY name ASC
    LIMIT 100
  `,
  /** سجلات التسليم */
  deliveryLogs: `
    SELECT id, po_id, delivery_date, quantity_delivered, delivery_status, notes
    FROM delivery_logs
    ORDER BY delivery_date DESC
    LIMIT 50
  `,
  /** إجمالي طلبات الشراء حسب الحالة */
  poSummaryByStatus: `
    SELECT status, COUNT(*) AS total_count, SUM(total_amount) AS total_value
    FROM purchase_orders
    GROUP BY status
    ORDER BY total_count DESC
  `,
  /** الموردون المتأخرون */
  lateSuppliers: `
    SELECT s.name AS supplier_name, COUNT(dl.id) AS late_deliveries,
           MAX(dl.delivery_date) AS last_delivery
    FROM delivery_logs dl
    JOIN suppliers s ON s.id = dl.supplier_id
    WHERE dl.delivery_status = 'LATE'
    GROUP BY s.name
    ORDER BY late_deliveries DESC
    LIMIT 20
  `,
  /** ملخص المخزون */
  inventorySummary: `
    SELECT item_name, quantity_on_hand, unit_cost,
           (quantity_on_hand * unit_cost) AS total_value, last_updated
    FROM inventory_items
    ORDER BY total_value DESC
    LIMIT 50
  `,
} as const;

export type PresetQueryKey = keyof typeof PRESET_WORKSPACE_QUERIES;
