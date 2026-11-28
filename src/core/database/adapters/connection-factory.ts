/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Connection Factory & Engine Auto-Detector
 * /src/core/database/adapters/connection-factory.ts
 * ═══════════════════════════════════════════════════════════════
 */

import { IDatabaseAdapter } from './types';
import { PostgresAdapter } from './postgres-adapter';

export type DatabaseEngine = 'postgres' | 'mysql' | 'mssql' | 'oracle' | 'unknown';

/**
 * يكشف نوع قاعدة البيانات تلقائياً بناءً على بروتوكول الـ DSN
 */
export function detectEngine(dsn: string): DatabaseEngine {
  const lower = dsn.toLowerCase().trim();

  if (lower.startsWith('postgresql://') || lower.startsWith('postgres://')) {
    return 'postgres';
  }
  if (lower.startsWith('mysql://') || lower.startsWith('mariadb://')) {
    return 'mysql';
  }
  if (lower.startsWith('sqlserver://') || lower.startsWith('mssql://')) {
    return 'mssql';
  }
  if (lower.startsWith('oracle://') || lower.startsWith('oracledb://')) {
    return 'oracle';
  }

  return 'unknown';
}

/**
 * مصنع الاتصال الديناميكي (Connection Factory)
 * ينشئ الـ Adapter المناسب حسب نوع المحرك
 */
export async function createAdapter(dsn: string): Promise<IDatabaseAdapter> {
  const engine = detectEngine(dsn);

  switch (engine) {
    case 'postgres':
      return new PostgresAdapter(dsn);

    case 'mysql':
      throw new Error('محول MySQL/MariaDB في مرحلة التجهيز (يتطلب تثبيت مكتبة mysql2).');

    case 'mssql':
      throw new Error('محول Microsoft SQL Server في مرحلة التجهيز (يتطلب تثبيت مكتبة tedious).');

    case 'oracle':
      throw new Error('محول Oracle Enterprise في مرحلة التجهيز (يتطلب تثبيت مكتبة oracledb).');

    default:
      // السقوط التلقائي لـ PostgreSQL إن كان الـ DSN غير معرف البروتوكول
      if (dsn && (dsn.includes('amazonaws.com') || dsn.includes('supabase') || dsn.includes('neon.tech'))) {
        return new PostgresAdapter(dsn);
      }
      throw new Error(`نوع محرك قاعدة البيانات غير مدعوم: ${dsn.slice(0, 20)}... البرتوكولات المدعومة: postgresql://, mysql://, mssql://`);
  }
}

/**
 * قائمة المحركات المدعومة بالواجهة الأمامية
 */
export function getSupportedEngines(): { engine: DatabaseEngine; label: string; status: 'stable' | 'beta' | 'planned' }[] {
  return [
    { engine: 'postgres', label: 'PostgreSQL (Supabase / Neon / AWS RDS / GCP)', status: 'stable' },
    { engine: 'mysql',    label: 'MySQL / MariaDB Cluster (WooCommerce / Odoo)',  status: 'planned' },
    { engine: 'mssql',    label: 'Microsoft SQL Server (Enterprise ERP / SAP)',   status: 'planned' },
    { engine: 'oracle',   label: 'Oracle Enterprise Database (Corporate ERP)',    status: 'planned' },
  ];
}
