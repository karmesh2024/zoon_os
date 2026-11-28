-- ==============================================================================
-- Zoon Enterprise AI OS v3.1.4 — Real Customer Database Tables & RLS Migration
-- File Path: docs/migration_real_customer_tables.sql
-- Target Tenant: tenant-despitalia-01 (مؤسسة دسبتاليا للتجهيزات والخدمات الطبية)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Table: procurement_suppliers (جدول الموردين)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.procurement_suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(100) NOT NULL,
    supplier_code VARCHAR(50) NOT NULL,
    supplier_name VARCHAR(255) NOT NULL,
    purchase_order VARCHAR(100),
    delay_days INT DEFAULT 0,
    expected_delivery DATE,
    order_value_sar NUMERIC(12, 2) DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'ON_SCHEDULE',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS for procurement_suppliers
ALTER TABLE public.procurement_suppliers ENABLE ROW LEVEL SECURITY;

-- Drop existing policy if exists and create strict tenant isolation policy
DROP POLICY IF EXISTS tenant_isolation_procurement_suppliers ON public.procurement_suppliers;
CREATE POLICY tenant_isolation_procurement_suppliers ON public.procurement_suppliers
    FOR ALL
    USING (tenant_id = COALESCE(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'UNBOUND'));


-- ------------------------------------------------------------------------------
-- 2. Table: procurement_purchase_orders (جدول أوامر الشراء)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.procurement_purchase_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(100) NOT NULL,
    po_id VARCHAR(100) NOT NULL,
    supplier_name VARCHAR(255) NOT NULL,
    total_amount_sar NUMERIC(12, 2) NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'IN_TRANSIT_ON_SCHEDULE',
    expected_delivery DATE,
    item_count INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS for procurement_purchase_orders
ALTER TABLE public.procurement_purchase_orders ENABLE ROW LEVEL SECURITY;

-- Drop existing policy if exists and create strict tenant isolation policy
DROP POLICY IF EXISTS tenant_isolation_procurement_orders ON public.procurement_purchase_orders;
CREATE POLICY tenant_isolation_procurement_orders ON public.procurement_purchase_orders
    FOR ALL
    USING (tenant_id = COALESCE(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'UNBOUND'));


-- ------------------------------------------------------------------------------
-- 3. Table: inventory_items (جدول أصناف المخزون)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(100) NOT NULL,
    item_code VARCHAR(100) NOT NULL,
    item_name VARCHAR(255) NOT NULL,
    current_stock INT DEFAULT 0,
    reorder_point INT DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'ADEQUATE',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS for inventory_items
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;

-- Drop existing policy if exists and create strict tenant isolation policy
DROP POLICY IF EXISTS tenant_isolation_inventory_items ON public.inventory_items;
CREATE POLICY tenant_isolation_inventory_items ON public.inventory_items
    FOR ALL
    USING (tenant_id = COALESCE(auth.jwt() -> 'app_metadata' ->> 'tenant_id', 'UNBOUND'));


-- ==============================================================================
-- 4. DML: Insert Seed Data for tenant-despitalia-01 (مؤسسة دسبتاليا)
-- ==============================================================================

-- Delete previous test seed for clean run
DELETE FROM public.procurement_suppliers WHERE tenant_id = 'tenant-despitalia-01';
DELETE FROM public.procurement_purchase_orders WHERE tenant_id = 'tenant-despitalia-01';
DELETE FROM public.inventory_items WHERE tenant_id = 'tenant-despitalia-01';

-- Insert Suppliers (الموردين المتأخرين)
INSERT INTO public.procurement_suppliers 
  (tenant_id, supplier_code, supplier_name, purchase_order, delay_days, expected_delivery, order_value_sar, status)
VALUES
  ('tenant-despitalia-01', 'SUP-DESP-301', 'شركة الموارد الطبية المتقدمة', 'PO-DESP-8801', 7, '2026-08-28', 42000.00, 'OVERDUE'),
  ('tenant-despitalia-01', 'SUP-DESP-305', 'مؤسسة التقنية الطبية الحديثة', 'PO-DESP-8840', 12, '2026-08-20', 15500.00, 'OVERDUE');

-- Insert Purchase Orders (أوامر الشراء)
INSERT INTO public.procurement_purchase_orders 
  (tenant_id, po_id, supplier_name, total_amount_sar, status, expected_delivery, item_count)
VALUES
  ('tenant-despitalia-01', 'PO-99021', 'مؤسسة التجهيزات الطبية المحدودة', 32000.00, 'IN_TRANSIT_ON_SCHEDULE', '2026-09-10', 85),
  ('tenant-despitalia-01', 'PO-DESP-8801', 'شركة الموارد الطبية المتقدمة', 42000.00, 'IN_TRANSIT_DELAYED', '2026-08-28', 150),
  ('tenant-despitalia-01', 'PO-DESP-8910', 'شركة الخليج للمعدات الطبية', 135000.00, 'PENDING_APPROVAL', '2026-09-15', 40);

-- Insert Inventory Items (أصناف المخزون)
INSERT INTO public.inventory_items 
  (tenant_id, item_code, item_name, current_stock, reorder_point, status)
VALUES
  ('tenant-despitalia-01', 'MED-GLV-01', 'قفازات طبية معقمة - قياس L', 45, 200, 'REORDER_REQUIRED'),
  ('tenant-despitalia-01', 'MED-MSK-05', 'كمامات جراحية عالية الترشيح', 110, 500, 'REORDER_REQUIRED'),
  ('tenant-despitalia-01', 'MED-SYR-02', 'حقن طبية قياس 5ml', 1500, 400, 'ADEQUATE');

-- ==============================================================================
-- END OF MIGRATION SCRIPT
-- ==============================================================================
