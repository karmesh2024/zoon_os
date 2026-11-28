-- ═══════════════════════════════════════════════════════════════════
-- Zoon OS 3.0 — MTS-01 HR Attendance Real Enterprise Seed Dataset
-- 📁 src/core/mts/dataset/seed.sql
-- ═══════════════════════════════════════════════════════════════════
-- 
-- ⚠️  يتضمن هذا السكريبت مشكلات واقعية متعمدة لاختبار قدرة Zoon على الاكتشاف والربط الحذر:
--     1. أسماء أعمدة معرفات غير موحدة: (emp_id, employee_no, employee_code)
--     2. حالات موظفين غير موحدة: ('A', 'ACTIVE', 1, 'terminated', 'Resigned')
--     3. سجلات حضور بدون انصراف (check_in بدون check_out)
--     4. تداخل أقسام وموظفين في أكثر من قسم
-- ═══════════════════════════════════════════════════════════════════

-- 1. جدول الموظفين الرئيسي (employee_master)
CREATE TABLE IF NOT EXISTS public.hr_employee_master (
    emp_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_code VARCHAR(50) UNIQUE NOT NULL,
    full_name_ar VARCHAR(255) NOT NULL,
    department_name VARCHAR(100) NOT NULL,
    status_code VARCHAR(20) NOT NULL, -- 'A', 'ACTIVE', 'INACTIVE', 'TERMINATED'
    hire_date DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. أرشيف الموظفين السابقين (employees_archive)
CREATE TABLE IF NOT EXISTS public.hr_employees_archive (
    archive_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    old_employee_code VARCHAR(50) NOT NULL,
    full_name_ar VARCHAR(255) NOT NULL,
    resignation_date DATE NOT NULL,
    archived_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. جدول ورديات العمل (shifts)
CREATE TABLE IF NOT EXISTS public.hr_shifts (
    shift_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shift_name VARCHAR(100) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    grace_period_minutes INT DEFAULT 15,
    is_active BOOLEAN DEFAULT TRUE
);

-- 4. جدول الحضور والانصراف (attendance)
CREATE TABLE IF NOT EXISTS public.hr_attendance (
    attendance_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_no VARCHAR(50) NOT NULL, -- ربط عبر employee_code
    attendance_date DATE NOT NULL,
    check_in TIMESTAMPTZ,
    check_out TIMESTAMPTZ,
    is_late BOOLEAN DEFAULT FALSE,
    late_minutes INT DEFAULT 0,
    shift_id UUID REFERENCES public.hr_shifts(shift_id)
);

-- 5. جدول تعديلات وتسويات الحضور (attendance_adjustments)
CREATE TABLE IF NOT EXISTS public.hr_attendance_adjustments (
    adjustment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_code VARCHAR(50) NOT NULL,
    adjustment_date DATE NOT NULL,
    reason VARCHAR(255) NOT NULL,
    approved_by VARCHAR(100),
    status VARCHAR(50) DEFAULT 'APPROVED'
);

-- 6. جدول العطلات الرسمية (holidays)
CREATE TABLE IF NOT EXISTS public.hr_holidays (
    holiday_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    holiday_name VARCHAR(100) NOT NULL,
    holiday_date DATE NOT NULL,
    is_recurring BOOLEAN DEFAULT FALSE
);

-- 7. جدول سياسة الحضور والتأخير (attendance_policy)
CREATE TABLE IF NOT EXISTS public.hr_attendance_policy (
    policy_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_name VARCHAR(100) NOT NULL,
    max_allowed_late_count_per_month INT DEFAULT 3,
    max_allowed_late_minutes_per_month INT DEFAULT 60,
    penalty_action VARCHAR(255) DEFAULT 'إخصام ربع يوم عمل عند التجاوز',
    effective_from DATE NOT NULL
);

-- ─────────────────────────────────────────────────────────────────────────────
-- إدخال بيانات تجريبية واقعية ومتنوعة (Seed Data)
-- ─────────────────────────────────────────────────────────────────────────────

-- ورديات العمل
INSERT INTO public.hr_shifts (shift_id, shift_name, start_time, end_time, grace_period_minutes)
VALUES 
  ('a0000000-0000-0000-0000-000000000001', 'الوردية الصباحية الرسمية', '08:00:00', '16:00:00', 15),
  ('a0000000-0000-0000-0000-000000000002', 'الوردية المسائية', '16:00:00', '00:00:00', 15)
ON CONFLICT DO NOTHING;

-- سياسة الحضور
INSERT INTO public.hr_attendance_policy (policy_id, policy_name, max_allowed_late_count_per_month, max_allowed_late_minutes_per_month, effective_from)
VALUES 
  ('b0000000-0000-0000-0000-000000000001', 'سياسة الحضور العامة 2026', 3, 45, '2026-01-01')
ON CONFLICT DO NOTHING;

-- الموظفون (مع تباين في status_code متعمد)
INSERT INTO public.hr_employee_master (employee_code, full_name_ar, department_name, status_code, hire_date)
VALUES 
  ('EMP-101', 'أحمد محمد علي', 'الموارد البشرية', 'ACTIVE', '2024-01-15'),
  ('EMP-102', 'سارة محمود حسنين', 'المبيعات', 'A', '2024-03-01'),
  ('EMP-103', 'خالد عبد الله عمر', 'التقنية والتطوير', '1', '2023-11-10'),
  ('EMP-104', 'منى إبراهيم السيد', 'المبيعات', 'ACTIVE', '2025-02-01'),
  ('EMP-105', 'ياسر فاروق مصطفى', 'الحسابات', 'TERMINATED', '2022-05-20')
ON CONFLICT (employee_code) DO NOTHING;

-- العطلات الرسمية
INSERT INTO public.hr_holidays (holiday_name, holiday_date)
VALUES 
  ('ثورة 23 يوليو', '2026-07-23'),
  ('المولد النبوي الشريف', '2026-09-15')
ON CONFLICT DO NOTHING;

-- سجلات الحضور والانصراف لشهر أغسطس 2026 (تتضمن تأخيرات وبدون انصراف)
INSERT INTO public.hr_attendance (employee_no, attendance_date, check_in, check_out, is_late, late_minutes, shift_id)
VALUES 
  -- أحمد محمد علي (4 تأخيرات - تجاوز السياسة)
  ('EMP-101', '2026-08-02', '2026-08-02 08:35:00+03', '2026-08-02 16:05:00+03', true, 20, 'a0000000-0000-0000-0000-000000000001'),
  ('EMP-101', '2026-08-05', '2026-08-05 08:40:00+03', '2026-08-05 16:00:00+03', true, 25, 'a0000000-0000-0000-0000-000000000001'),
  ('EMP-101', '2026-08-10', '2026-08-10 08:25:00+03', '2026-08-10 16:00:00+03', true, 10, 'a0000000-0000-0000-0000-000000000001'),
  ('EMP-101', '2026-08-12', '2026-08-12 08:50:00+03', '2026-08-12 16:00:00+03', true, 35, 'a0000000-0000-0000-0000-000000000001'),

  -- سارة محمود حسنين (تأخير واحد)
  ('EMP-102', '2026-08-03', '2026-08-03 08:30:00+03', '2026-08-03 16:00:00+03', true, 15, 'a0000000-0000-0000-0000-000000000001'),

  -- خالد عبد الله عمر (تأخيرين + حالة check_in بدون check_out)
  ('EMP-103', '2026-08-04', '2026-08-04 08:45:00+03', '2026-08-04 16:00:00+03', true, 30, 'a0000000-0000-0000-0000-000000000001'),
  ('EMP-103', '2026-08-11', '2026-08-11 08:55:00+03', NULL, true, 40, 'a0000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;
