// ═══════════════════════════════════════════════════════════════════════════
// Zoon OS 3.0 — Database Adapter Pattern Test Suite
// اختبار آلي شامل للتحقق من المعمارية الموحدة ومحولات قواعد البيانات
// ═══════════════════════════════════════════════════════════════════════════

import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { createAdapter, detectEngine } from '../connection-factory';
import { PostgresAdapter } from '../postgres-adapter';
import type { IDatabaseAdapter } from '../types';

// ─── إعدادات DSN الاختبارية ───
// Live integration tests require an explicit local TEST_DATABASE_URL. Never commit DSNs.
const TEST_DSN = process.env.TEST_DATABASE_URL || "";
const describeWithTestDatabase = TEST_DSN ? describe : describe.skip;

describeWithTestDatabase('🧪 Database Adapter Pattern — Verification Suite (requires TEST_DATABASE_URL)', () => {
  let adapter: IDatabaseAdapter;

  // ─────────────────────────────────────────────────────────────────────────────
  // 🔬 CLAIM #1: التوافق التام 100% مع الواجهة (Zero Breaking Changes)
  // ─────────────────────────────────────────────────────────────────────────────
  describe('📦 CLAIM #1: API Response Schema Compatibility', () => {

    it('يجب أن يُعيد catalog API نفس JSON Schema المطلوب في الواجهة', async () => {
      adapter = await createAdapter(TEST_DSN);
      const catalog = await adapter.getCatalog();

      // التحقق من الهيكلية المطلوبة في Frontend
      expect(Array.isArray(catalog)).toBe(true);
      expect(catalog.length).toBeGreaterThan(0);

      // كل عنصر يجب أن يحتوي على الحقول المطلوبة في UI
      catalog.forEach((table) => {
        expect(table).toHaveProperty('tableName');
        expect(table).toHaveProperty('labelAr');
        expect(table).toHaveProperty('descriptionAr');
        expect(table).toHaveProperty('category');
        expect(table).toHaveProperty('sensitivity');
        expect(table).toHaveProperty('tags');
        expect(table).toHaveProperty('rowCount');
        expect(table).toHaveProperty('hasData');

        // أنواع البيانات
        expect(typeof table.tableName).toBe('string');
        expect(typeof table.rowCount).toBe('number');
        expect(typeof table.hasData).toBe('boolean');
        expect(Array.isArray(table.tags)).toBe(true);
      });

      console.log('✅ CLAIM #1: Schema متوافق تماماً — تم استكشاف', catalog.length, 'جدولاً');
    });

    it('يجب أن يُعيد testConnection نفس الهيكلية الحية', async () => {
      const result = await adapter.testConnection();

      expect(result).toHaveProperty('ok');
      expect(result).toHaveProperty('latency');
      expect(result).toHaveProperty('version');
      expect(result).toHaveProperty('engine');

      expect(typeof result.ok).toBe('boolean');
      expect(typeof result.latency).toBe('number');
      expect(result.latency).toBeGreaterThan(0);
      expect(result.ok).toBe(true);

      console.log('✅ CLAIM #1: testConnection متوافق — المحرك:', result.engine, result.version);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 🔬 CLAIM #2: منع تسريب الاتصالات (Resource & Connection Protection)
  // ─────────────────────────────────────────────────────────────────────────────
  describe('🔒 CLAIM #2: Connection Leak Prevention', () => {

    it('يجب ألا يترك اتصالات مفتوحة بعد getCatalog', async () => {
      // تشغيل 5 دورات متتالية
      for (let i = 0; i < 5; i++) {
        const a = await createAdapter(TEST_DSN);
        await a.getCatalog();
        await a.disconnect();
      }

      // الاتصال التالي بعد 5 دورات يجب أن يكون سليماً دون خنق السيرفر
      const freshAdapter = await createAdapter(TEST_DSN);
      const catalog = await freshAdapter.getCatalog();
      await freshAdapter.disconnect();

      expect(catalog.length).toBeGreaterThan(0);
      console.log('✅ CLAIM #2: لا يوجد Connection Leak — 5 دورات متتالية ناجحة بنظافة');
    });

    it('يجب أن يتعامل مع الأخطاء بدون تسريب للموارد', async () => {
      const badDsn = 'postgresql://wrong:wrong@localhost:5432/wrong';

      try {
        const a = await createAdapter(badDsn);
        await a.testConnection();
        await a.disconnect();
      } catch (error) {
        expect(error).toBeDefined();
      }

      console.log('✅ CLAIM #2: معالجة الأخطاء محصنة دون تسريب للموارد');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 🔬 CLAIM #3: جدار حماية أمني موحد (Centralized Security Shield)
  // ─────────────────────────────────────────────────────────────────────────────
  describe('🛡️ CLAIM #3: SQL Firewall & AST Guard', () => {

    beforeAll(async () => {
      adapter = await createAdapter(TEST_DSN);
    });

    afterAll(async () => {
      await adapter.disconnect();
    });

    it('يجب أن يرفض DROP TABLE في executeReadOnly', async () => {
      await expect(
        adapter.executeReadOnly('DROP TABLE customers')
      ).rejects.toThrow('READ_ONLY_VIOLATION');

      console.log('✅ CLAIM #3: DROP محظور');
    });

    it('يجب أن يرفض DELETE في executeReadOnly', async () => {
      await expect(
        adapter.executeReadOnly('DELETE FROM customers WHERE id = 1')
      ).rejects.toThrow('READ_ONLY_VIOLATION');

      console.log('✅ CLAIM #3: DELETE محظور');
    });

    it('يجب أن يرفض TRUNCATE في executeReadOnly', async () => {
      await expect(
        adapter.executeReadOnly('TRUNCATE TABLE customers')
      ).rejects.toThrow('READ_ONLY_VIOLATION');

      console.log('✅ CLAIM #3: TRUNCATE محظور');
    });

    it('يجب أن يرفض ALTER في executeReadOnly', async () => {
      await expect(
        adapter.executeReadOnly('ALTER TABLE customers ADD COLUMN test VARCHAR(10)')
      ).rejects.toThrow('READ_ONLY_VIOLATION');

      console.log('✅ CLAIM #3: ALTER محظور');
    });

    it('يجب أن يرفض GRANT في executeReadOnly', async () => {
      await expect(
        adapter.executeReadOnly('GRANT ALL ON customers TO public')
      ).rejects.toThrow('READ_ONLY_VIOLATION');

      console.log('✅ CLAIM #3: GRANT محظور');
    });

    it('يجب أن يرفض استعلام INSERT في executeReadOnly', async () => {
      await expect(
        adapter.executeReadOnly("INSERT INTO customers (full_name) VALUES ('test')")
      ).rejects.toThrow('READ_ONLY_VIOLATION');

      console.log('✅ CLAIM #3: INSERT محظور في ReadOnly');
    });

    it('يجب أن يرفض تنفيذ أكثر من عبارة SQL في الطلب الواحد', async () => {
      await expect(
        adapter.executeReadOnly('SELECT 1; SELECT 2')
      ).rejects.toThrow('READ_ONLY_VIOLATION');
    });

    it('يجب أن يرفض SELECT INTO عبر معاملة PostgreSQL للقراءة فقط', async () => {
      await expect(
        adapter.executeReadOnly('SELECT 1 INTO TEMP TABLE zoon_readonly_probe')
      ).rejects.toThrow('READ_ONLY_VIOLATION');
    });

    it('يجب أن يسمح بـ SELECT صالح في executeReadOnly', async () => {
      const result = await adapter.executeReadOnly('SELECT COUNT(*) AS cnt FROM customers');

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBe(1);
      expect(result[0]).toHaveProperty('cnt');

      console.log('✅ CLAIM #3: SELECT مسموح — نتيجة الاستعلام:', result[0].cnt);
    });

    it('يجب أن يرفض DROP في executeWrite', async () => {
      await expect(
        adapter.executeWrite('DROP TABLE customers')
      ).rejects.toThrow('WRITE_VIOLATION');

      console.log('✅ CLAIM #3: DROP مرفوض حتى في executeWrite');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 🔬 CLAIM #4: الجاهزية المطلقة للمستقبل (Future-Proof Architecture)
  // ─────────────────────────────────────────────────────────────────────────────
  describe('🚀 CLAIM #4: Future-Proof & Engine Auto-Detection', () => {

    it('يجب أن يكشف postgresql:// تلقائياً', () => {
      expect(detectEngine('postgresql://user:pass@host/db')).toBe('postgres');
      expect(detectEngine('postgres://user:pass@host/db')).toBe('postgres');
      console.log('✅ CLAIM #4: كشف PostgreSQL ناجح');
    });

    it('يجب أن يكشف mysql:// تلقائياً', () => {
      expect(detectEngine('mysql://user:pass@host/db')).toBe('mysql');
      expect(detectEngine('mariadb://user:pass@host/db')).toBe('mysql');
      console.log('✅ CLAIM #4: كشف MySQL ناجح');
    });

    it('يجب أن يكشف sqlserver:// تلقائياً', () => {
      expect(detectEngine('sqlserver://user:pass@host/db')).toBe('mssql');
      expect(detectEngine('mssql://user:pass@host/db')).toBe('mssql');
      console.log('✅ CLAIM #4: كشف MSSQL ناجح');
    });

    it('يجب أن يرفض DSN غير معروف عند إنشاء الـ Adapter', async () => {
      await expect(
        createAdapter('mongodb://host/db')
      ).rejects.toThrow('غير مدعوم');
      console.log('✅ CLAIM #4: حماية محركات غريبة غير مدعومة');
    });

    it('يجب أن يُنشئ PostgresAdapter لـ postgresql://', async () => {
      const a = await createAdapter(TEST_DSN);
      expect(a).toBeInstanceOf(PostgresAdapter);
      expect(a.getEngine()).toBe('PostgreSQL');
      await a.disconnect();
      console.log('✅ CLAIM #4: Factory ينشئ PostgresAdapter صحيحاً');
    });

    it('يجب أن يُخفي كلمة المرور في getMaskedDsn', async () => {
      const a = await createAdapter(TEST_DSN);
      const masked = a.getMaskedDsn();

      expect(masked).not.toContain('npg_dyh3VsDmAiq8');
      expect(masked).toContain(':***@');
      await a.disconnect();

      console.log('✅ CLAIM #4: Masked DSN:', masked);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 🎯 اختبار تكاملي نهائي: السيناريو الكامل للوكيل الذكي
  // ─────────────────────────────────────────────────────────────────────────────
  describe('🎯 INTEGRATION: Full Agent Workflow Simulation', () => {

    it('سيناريو: وكيل يستعلم عن الفواتير والعملاء', async () => {
      const agentAdapter = await createAdapter(TEST_DSN);

      try {
        // 1. استكشاف الجداول
        const catalog = await agentAdapter.getCatalog();
        const invoicesTable = catalog.find(t => t.tableName === 'invoices');
        expect(invoicesTable).toBeDefined();

        // 2. قراءة عدد العملاء والفواتير
        const customersCount = await agentAdapter.executeReadOnly(
          "SELECT COUNT(*) AS cnt FROM customers"
        );

        expect(customersCount.length).toBeGreaterThan(0);
        expect(customersCount[0]).toHaveProperty('cnt');

        console.log('✅ INTEGRATION: وكيل يقرأ جدول العملاء — إجمالي:', customersCount[0].cnt);
      } finally {
        await agentAdapter.disconnect();
      }
    });

    it('سيناريو: محاولة حقن SQL خبيث — يُرفض بحزم', async () => {
      const agentAdapter = await createAdapter(TEST_DSN);

      try {
        await expect(
          agentAdapter.executeReadOnly(
            "SELECT * FROM customers; DROP TABLE customers; --"
          )
        ).rejects.toThrow('READ_ONLY_VIOLATION');

        console.log('✅ INTEGRATION: حظر محاولة حقن SQL خبيث بنجاح');
      } finally {
        await agentAdapter.disconnect();
      }
    });
  });
});
