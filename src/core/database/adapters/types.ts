/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — Unified Database Adapter Interface & Types
 * /src/core/database/adapters/types.ts
 * ═══════════════════════════════════════════════════════════════
 */

export interface ColumnDescriptor {
  name: string;
  dataType: string;
  isNullable: boolean;
  defaultValue?: string;
  isPrimaryKey: boolean;
}

export interface TableCatalogItem {
  tableName: string;
  labelAr: string;
  descriptionAr: string;
  category: 'finance' | 'purchasing' | 'warehouse' | 'logistics' | 'geographic' | 'products' | 'system' | 'general';
  sensitivity: 'public' | 'internal' | 'confidential' | 'restricted';
  tags: string[];
  rowCount: number;
  hasData: boolean;
  fields?: string[];
  columns?: ColumnDescriptor[];
}

export interface ConnectionTestResult {
  ok: boolean;
  latency: number;
  version: string;
  engine: string;
  message?: string;
}

/**
 * الواجهة الموحدة الشاملة لجميع محركات قواعد البيانات بالمنظومة
 */
export interface IDatabaseAdapter {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  testConnection(): Promise<ConnectionTestResult>;
  getCatalog(): Promise<TableCatalogItem[]>;
  getRowCount(tableName: string): Promise<number>;
  getTableSchema(tableName: string): Promise<ColumnDescriptor[]>;
  executeReadOnly(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
  executeWrite(sql: string, params?: unknown[]): Promise<{ rowsAffected: number; returning?: Record<string, unknown>[] }>;
  getEngine(): string;
  getMaskedDsn(): string;
}
