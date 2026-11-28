# Zoon Enterprise AI OS v3.1.4 — P0 Tenant RLS & Grants Matrix
## Comprehensive Security Policy Matrix Across Sensitive Tables & Operations

> **المرحلة:** Phase P0 — Tenant Identity (P0.4) & Grants/RLS Matrix (P0.5) Gate  
> **سلسلة السلطة:** `JWT Session Identity → Server Tenant Context Derivation → RLS Policy → Application Authorization`  
> **القاعدة الحاكمة:** `anon role = DENY ALL | Cross-Tenant = DENY ALL | service_role = Server-side ONLY & Audited`

---

## 🏛️ مصفوفة سياسات حماية الجداول التسعة الحساسة (The 9 Sensitive Tables Matrix)

| اسم الجدول (Table Name) | دور العميل (Role / Context) | SELECT | INSERT | UPDATE | DELETE | النتيجة المعتمدة (Expected Result) |
|---|---|:---:|:---:|:---:|:---:|---|
| **1. zoon_agents** | `anon` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر تام للمستخدم غير المسجل |
| | `authenticated` (Same Tenant) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ❌ DENY | سماح مقيد بنطاق المستأجر (منع الحذف) |
| | `authenticated` (Cross-Tenant) | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع عبر المستأجرين (Cross-Tenant DENY) |
| | `service_role` (Server-side) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | صلاحيات خادمية مسجلة ومراجعة |
|---|---|:---:|:---:|:---:|:---:|---|
| **2. zoon_agent_bindings** | `anon` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع للمستخدم غير المسجل |
| | `authenticated` (Same Tenant) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ❌ DENY | قراءة وتحديث التوافق للمستأجر |
| | `authenticated` (Cross-Tenant) | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع عبر المستأجرين |
| | `service_role` (Server-side) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | صلاحيات الخادم الموثوقة |
|---|---|:---:|:---:|:---:|:---:|---|
| **3. ai_skills** | `anon` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع للعامة |
| | `authenticated` (Same Tenant) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ❌ DENY | إدارة مهارات المستأجر الخاص |
| | `authenticated` (Cross-Tenant) | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع عبر المستأجرين |
| | `service_role` (Server-side) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | صلاحيات النواة الخادمية |
|---|---|:---:|:---:|:---:|:---:|---|
| **4. ai_skill_functions** | `anon` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع |
| | `authenticated` (Same Tenant) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ❌ DENY | قراءة وتحديث وظائف مهارات المستأجر |
| | `authenticated` (Cross-Tenant) | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع عبر المستأجرين |
| | `service_role` (Server-side) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | صلاحيات خادمية كاملة |
|---|---|:---:|:---:|:---:|:---:|---|
| **5. routing_rules** | `anon` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع للعامة |
| | `authenticated` (Same Tenant) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ❌ DENY | استهلاك واستصدار قواعد التوجيه للمستأجر |
| | `authenticated` (Cross-Tenant) | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع عبر المستأجرين |
| | `service_role` (Server-side) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | صلاحيات خادمية |
|---|---|:---:|:---:|:---:|:---:|---|
| **6. function_pipelines** | `anon` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع |
| | `authenticated` (Same Tenant) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ❌ DENY | إدارة خطوط الإنتاج والـ DAG للمستأجر |
| | `authenticated` (Cross-Tenant) | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع عبر المستأجرين |
| | `service_role` (Server-side) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | صلاحيات خادمية موثوقة |
|---|---|:---:|:---:|:---:|:---:|---|
| **7. agent_metadata_catalog** | `anon` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع |
| | `authenticated` (Same Tenant) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ❌ DENY | إدارة وسوم الكاتالوج الخاصة بـ Developer/Tenant |
| | `authenticated` (Cross-Tenant) | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع بين المطورين والمستأجرين |
| | `service_role` (Server-side) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | صلاحيات خادمية كاملة |
|---|---|:---:|:---:|:---:|:---:|---|
| **8. zoon_financial_records** | `anon` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع (بيانات مالية حساسة) |
| | `authenticated` (Same Tenant) | ✅ ALLOW | ❌ DENY | ❌ DENY | ❌ DENY | قراءة قاطعة مصرح بها (منع التعديل المباشر) |
| | `authenticated` (Cross-Tenant) | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر تسريب البيانات المالية عبر المستأجرين |
| | `service_role` (Server-side) | ✅ ALLOW | ✅ ALLOW | ✅ ALLOW | ❌ DENY | صلاحيات المعالجة المعتمدة |
|---|---|:---:|:---:|:---:|:---:|---|
| **9. zoon_decision_traces** | `anon` | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر قاطع |
| | `authenticated` (Same Tenant) | ✅ ALLOW | ✅ ALLOW | ❌ DENY | ❌ DENY | قراءة وإدراج أدلة التنفيذ (منع تعديل التتبع) |
| | `authenticated` (Cross-Tenant) | ❌ DENY | ❌ DENY | ❌ DENY | ❌ DENY | حظر تسريب التتبع عبر المستأجرين |
| | `service_role` (Server-side) | ✅ ALLOW | ✅ ALLOW | ❌ DENY | ❌ DENY | حفظ سجلات التتبع غير القابلة للتعديل |

---

## 🔒 2. قواعد التحقق من سياق الجلسة (Session Identity Validation Rules)

1. **اشتقاق السياق حتماً من الـ JWT:**
   - يتم معرفة الـ `tenant_id` حواضن الخادم من خلال `auth.uid()` و JWT Claims الموثقة في Supabase Auth.
   - حظر اعتماد أي `tenant_id` يرسله العميل في body أو headers الطلب ما لم يطابق تماماً `auth.jwt() -> tenant_id`.
2. **بروتوكول الرفض السريع عند التعارض (`INVALID_SESSION_TENANT`):**
   - في حال وجود أي تضارب بين `Session JWT` والطلب، يرفع النظام استجابة رفض قاطعة برمز `INVALID_SESSION_TENANT`.
