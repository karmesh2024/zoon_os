# ADR-P8-INT — Enterprise Integration & Connection Governance Specification

**التاريخ:** 2026-09-17  
**الحالة:** مُعتمد ومُثبت برمجياً (Constitutional Architecture Approved)  
**المكونات الحاكمة:** `/business` | `/connect` | `IntegrationOnboardingWizard.tsx` | `CustomerConnectionStudio.tsx` | `Zoon Core`

---

## 🏛️ 1. المبدأ الدستوري الحاكم للتكامل (Integration Constitutional Principle)

> **`Integration` في Zoon OS = تمكين Zoon من الوصول المنضبط والآمن إلى القدرات التشغيلية (`Capability`) أو بيانات الأعمال (`Business Data`) أو العمليات (`Business Operation`) داخل نظام المؤسسة عبر نقطة تكامل مصرح بها (`Authorized Integration Endpoint`).**
> 
> 🛑 **قاعدة حظر إتاحة قاعدة البيانات:** التكامل في Zoon لا يعني مطلقاً المطالبة ببيانات واعتمادات خادم قاعدة البيانات الرئيسية للمؤسسة (`DB Credentials / Host / Port`). الوصول المباشر لقاعدة البيانات يمثل حالة خاصة ومحدودة حصراً عبر `Read-Only Views` وبأقل الصلاحيات `Least Privilege`.

---

## 📐 2. المستويات الأربعة المعيارية (The Refined 4-Level Model)

```text
LEVEL 1 — CERTIFIED CONNECTOR
─────────────────────────────────────────────
• المالك: المطور (Developer Artifact)
• السؤال: "HOW can Zoon communicate with this type of system?"
• الأمثلة: SAP S/4HANA OData Connector v1.4.0 / Workday HCM Adapter

                  ↓

LEVEL 2 — INTEGRATION REQUIREMENT
─────────────────────────────────────────────
• المالك: بيزنس المؤسسة (Business-derived requirement)
• التعريف الدستوري:
  "Integration Requirement = Business-derived description of the system, business objects, operations, scope, and integration outcome required to satisfy a Business Requirement; the Developer determines the technical implementation, not the business need."
• الأمثلة: IR-1042 → CG-1042 (PurchaseOrder READ_ONLY)

                  ↓

LEVEL 3 — CUSTOMER SYSTEM CONNECTION
─────────────────────────────────────────────
• المالك: مشرف/مالك الاتصال في المنظمة (Customer-owned configuration)
• المكان: BD-CONNECT (/connect)
• السؤال: "HOW does this customer authorize access to that system?"
• الأنماط: ERP API / Database View / Private Network Agent / SFTP / Webhook

                  ↓

LEVEL 4 — ZOON CORE AUTHORIZATION & RUNTIME
─────────────────────────────────────────────
• المالك: منصة Zoon Core الحاكمة (Platform Authority)
• السؤال: "IS this execution allowed NOW?"
• الآلية: Credential Broker + Dynamic Policy Enforcement
```

---

## ⚖️ 3. مصفوفة فصل السلطات والقرارات (Disjoint Authority Boundaries)

```text
Certified Connector ≠ Integration Requirement ≠ CustomerSystemConnection ≠ Runtime Authorization
```

| القرار | مسار الواجهة | صاحب الصلاحية الرسمي | الحالة الناتجة |
| :--- | :--- | :--- | :--- |
| **اعتماد حاجة ورغبة الأعمال (WHAT/WHY)** | `/business` | Business Domain Owner / Business Director | `BUSINESS NEED APPROVED` |
| **تحديد المتطلب الفني والتنفيذ (HOW)** | `/developer` | Developer / Integration Architect | `INTEGRATION REQUIREMENT CREATED` |
| **تحديد نمط وتفويض الاتصال (ACCESS)** | `/connect` | Organization Connection Owner / IT Admin | `CUSTOMER CONNECTION AUTHORIZED` |
| **تنفيذ التفويض والـ Credential Broker** | `Zoon Core` | Zoon Core Security Engine | `RUNTIME ALLOW / DENY` |

---

## 🔄 4. مخطط تدفق الحوكمة الثلاثي (The Tripartite Governance Chain)

```text
                 ZOON ENTERPRISE AI OS
                         │
          ┌──────────────┴──────────────┐
          │                             │
          ▼                             ▼
     /business                       /connect
   BUSINESS PLANE              INTEGRATION PLANE
          │                             │
          │ WHAT / WHY                  │ HOW / ACCESS
          │                             │
          ▼                             ▼
 Business Requirement          Integration Request
          │                             │
          ▼                             ▼
 Required Capability           Integration Method
          │                     API / DB / Agent /
          ▼                     SFTP / Event / MQ
 Integration Requirement               │
          │                            ▼
          └────────────────────→ CustomerSystemConnection
                                       │
                                       ▼
                              Customer Authorization
                                       │
                                       ▼
                                  ZOON CORE
                                       │
                         ┌─────────────┴─────────────┐
                         ▼                           ▼
                       ALLOW                        DENY
                         │                           │
                         ▼                           ▼
                Credential Broker              DenyEvidence
                         │
                         ▼
                      Runtime
                         │
                         ▼
                  Evidence / Result
```

---

## ✅ 5. ملخص حالة التحقق (Verification Summary)

- 🟢 **TypeScript**: 0 أخطاء (`npx tsc --noEmit` PASS).
- 🟢 **Smoke Test Suite**: 24/24 PASS (100% نجاح كامل).
- 🟢 **Boundaries Specification**: مُثبتة ومدعومة بـ Dual Approval Inbox وحوكمة الأنماط السبعة.
