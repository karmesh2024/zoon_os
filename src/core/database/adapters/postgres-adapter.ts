/**
 * ═══════════════════════════════════════════════════════════════
 * Zoon OS 3.0 — PostgreSQL Database Adapter
 * /src/core/database/adapters/postgres-adapter.ts
 * ═══════════════════════════════════════════════════════════════
 */

// @ts-ignore
import { Client } from 'pg';
import { 
  IDatabaseAdapter, 
  TableCatalogItem, 
  ColumnDescriptor, 
  ConnectionTestResult 
} from './types';

export class PostgresAdapter implements IDatabaseAdapter {
  private client: Client;
  private dsn: string;
  private isConnected: boolean = false;

  constructor(dsn: string) {
    this.dsn = dsn;
    this.client = new Client({
      connectionString: dsn,
      ssl: { rejectUnauthorized: true },
      connectionTimeoutMillis: 8000,
    });

    // معالجة وإلغاء استثناءات الانقطاع المفاجئ للـ Socket في الخواتم السحابية كـ Neon
    this.client.on('error', (err: any) => {
      console.warn('[PostgresAdapter] Socket background notice:', err.message);
    });
  }

  async connect(): Promise<void> {
    if (!this.isConnected) {
      await this.client.connect();
      this.isConnected = true;
    }
  }

  async disconnect(): Promise<void> {
    if (this.isConnected) {
      try {
        await this.client.end();
      } catch (err) {
        console.warn('[PostgresAdapter] Warning on disconnect:', err);
      }
      this.isConnected = false;
    }
  }

  async testConnection(): Promise<ConnectionTestResult> {
    const start = Date.now();
    try {
      await this.connect();
      const res = await this.client.query('SELECT version() AS version');
      const latency = Date.now() - start;

      return {
        ok: true,
        latency,
        version: (res.rows[0]?.version as string) || 'PostgreSQL Engine',
        engine: 'PostgreSQL',
        message: 'تم فحص الاتصال واكتشاف استجابة محرك PostgreSQL بنجاح 🟢',
      };
    } catch (error) {
      return {
        ok: false,
        latency: Date.now() - start,
        version: '',
        engine: 'PostgreSQL',
        message: error instanceof Error ? error.message : 'فشل الاتصال بقاعدة بيانات PostgreSQL',
      };
    }
  }

  async getCatalog(): Promise<TableCatalogItem[]> {
    await this.connect();

    const res = await this.client.query(`
      SELECT 
        c.relname::text AS table_name,
        GREATEST(0, COALESCE(pg_stat_get_live_tuples(c.oid), 0))::bigint AS row_count,
        obj_description(c.oid, 'pg_class') AS description,
        COALESCE(
          (
            SELECT array_agg(col.column_name::text ORDER BY col.ordinal_position)
            FROM information_schema.columns col
            WHERE col.table_name = c.relname AND col.table_schema = 'public'
          ),
          ARRAY[]::text[]
        ) AS fields
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
      ORDER BY c.relname;
    `);

    return res.rows.map((row: any): TableCatalogItem => ({
      tableName: row.table_name,
      labelAr: row.table_name,
      descriptionAr: row.description || `جدول ${row.table_name} في قاعدة البيانات`,
      category: 'general',
      sensitivity: 'internal',
      tags: [],
      rowCount: Number(row.row_count || 0),
      hasData: Number(row.row_count || 0) > 0,
      fields: Array.isArray(row.fields) ? row.fields : [],
    }));
  }

  async getRowCount(tableName: string): Promise<number> {
    await this.connect();
    const cleanTableName = tableName.replace(/"/g, '""');
    const res = await this.client.query(`SELECT COUNT(*)::bigint AS cnt FROM "${cleanTableName}"`);
    return Number(res.rows[0]?.cnt || 0);
  }

  async getTableSchema(tableName: string): Promise<ColumnDescriptor[]> {
    await this.connect();
    const res = await this.client.query(`
      SELECT 
        column_name AS name,
        data_type AS "dataType",
        is_nullable = 'YES' AS "isNullable",
        column_default AS "defaultValue",
        EXISTS (
          SELECT 1 FROM information_schema.table_constraints tc
          JOIN information_schema.constraint_column_usage ccu 
            ON tc.constraint_name = ccu.constraint_name
          WHERE tc.table_name = $1 
            AND tc.constraint_type = 'PRIMARY KEY'
            AND ccu.column_name = c.column_name
        ) AS "isPrimaryKey"
      FROM information_schema.columns c
      WHERE table_name = $1 AND table_schema = 'public'
      ORDER BY ordinal_position;
    `, [tableName]);

    return res.rows.map((row: any): ColumnDescriptor => ({
      name: row.name,
      dataType: row.dataType,
      isNullable: row.isNullable,
      defaultValue: row.defaultValue || undefined,
      isPrimaryKey: row.isPrimaryKey,
    }));
  }

  async executeReadOnly(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]> {
    await this.connect();

    const statement = sql
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .replace(/--.*$/gm, " ")
      .trim();
    const normalized = statement.toLowerCase();
    const singleStatement = statement.replace(/;\s*$/, "");

    if (!/^select\b/.test(normalized)) {
      throw new Error("READ_ONLY_VIOLATION: يتيح المنفذ استعلامات SELECT فقط.");
    }
    if (singleStatement.includes(";")) {
      throw new Error("READ_ONLY_VIOLATION: يمنع تنفيذ أكثر من عبارة SQL في الطلب الواحد.");
    }

    const forbidden = [
      "drop", "truncate", "alter", "delete", "grant", "revoke",
      "create", "insert", "update", "commit", "rollback", "begin",
      "transaction", "copy", "call", "do", "vacuum", "refresh",
    ];
    for (const word of forbidden) {
      if (new RegExp(`\\b${word}\\b`, "i").test(normalized)) {
        throw new Error(`READ_ONLY_VIOLATION: تم رصد عملية غير مسموح بها: ${word.toUpperCase()}`);
      }
    }

    await this.client.query("BEGIN READ ONLY");
    try {
      await this.client.query("SET LOCAL statement_timeout = '10000'");
      const res = await this.client.query(singleStatement, params);
      await this.client.query("COMMIT");
      return res.rows;
    } catch (error: any) {
      await this.client.query("ROLLBACK").catch(() => undefined);
      if (error?.code === "25006") {
        throw new Error("READ_ONLY_VIOLATION: رفض PostgreSQL عملية كتابة داخل معاملة القراءة فقط.");
      }
      throw error;
    }
  }

  async executeWrite(sql: string, params?: unknown[]): Promise<{ rowsAffected: number; returning?: Record<string, unknown>[] }> {
    await this.connect();

    const normalized = sql.trim().toLowerCase();
    const allowedPrefixes = ['insert', 'update'];
    const isAllowed = allowedPrefixes.some(p => normalized.startsWith(p));

    if (!isAllowed) {
      throw new Error('WRITE_VIOLATION: التعديل مقتصر فقط على INSERT و UPDATE عبر الاعتماد الصريح.');
    }

    const res = await this.client.query(sql, params);
    return {
      rowsAffected: res.rowCount || 0,
      returning: res.rows,
    };
  }

  getEngine(): string {
    return 'PostgreSQL';
  }

  getMaskedDsn(): string {
    return this.dsn.replace(/:([^:@]+)@/, ':***@');
  }
}
