# Zoon Enterprise AI OS v3.1.4 — P0 Trace Privacy Policy
## Data Classification, Viewer Roles & Redaction Engine Specification

> **المرحلة:** Phase P0 — Trace Privacy Gate (P0.6)  
> **القاعدة المعمارية الحاكمة:** `Customer Raw Data ≠ Developer Diagnostics`  
> **حالة الاعتماد:** EXECUTION BASELINE

---

## 1. تصنيف أدوار الرؤية وسجلات التتبع (Viewer Roles & Permissions Matrix)

| دور الرؤية (Viewer Role) | نطاق الرؤية المسموح (Allowed Trace Scope) | البيانات المحجوبة (Blocked / Redacted Scope) |
|---|---|---|
| **Business User** | الإجابة النهائية، أدلة الأعمال، حالة الاعتماد، ملخص التتبع | التشخيص الفني الداخلي، الـ IDs البرمجية، الأسرار |
| **Business Admin** | ملخص التتبع، نتيجة السياسة، حالة التنفيذ التشغيلي | أسرار الاتصال، مفاتيح الخادم السريّة |
| **Developer** | التشخيص الفني فقط (`latency_ms`, `status_code`, `version`) | بيانات العميل الخام، نصوص الطلبات، الـ PII، الأسرار |
| **Platform Security Audit** | سجل التتبع الموحد الحاكم الكامل مع التعتيم الآلي للأسرار | الأسرار الخام غير المشفرة |

---

## 2. قواعد محرك التعتيم الآلي (Auto-Redaction Rules)

1. **تعتيم الهويات الشخصية (PII Redaction):**
   - استبدال البريد الإلكتروني، أرقام الهواتف، وأرقام الهويات بـ `[REDACTED]`.
2. **حظر تسريب الأسرار (Secret Redaction):**
   - استبدال أي قيمة مقترنة بكلمات (`password`, `token`, `secret`, `key`, `auth`, `credential`) بـ `[REDACTED_SECRET]`.
3. **حظر عرض طلبات العميل لمطوري الامتدادات (Developer Privacy Shield):**
   - استبدال `user_prompt` و `customer_raw_payload` في رؤية المطور بـ `[REDACTED_CUSTOMER_PROMPT]` و `[REDACTED_CUSTOMER_DATA]`.
