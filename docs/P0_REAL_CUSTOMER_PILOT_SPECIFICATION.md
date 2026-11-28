# Zoon Enterprise AI OS v3.1.4 — Phase P0.10 Real Customer Pilot Specification

> **المرحلة الحالية النشطة:** Phase P0.10 — Real Customer Pilot Gate  
> **الحالة:** `EXECUTION IN PROGRESS`  
> **الهدف:** تشغيل تجربة ميدانية منضبطة مع عميل تجاري حقيقي لمجال المشتريات، وتجميع قياسات الأداء التشغيلي وقبول الأعمال للحصول على التوقيع النهائي (`Business Sign-off & Production GO/NO-GO`).

---

## 🏛️ 1. المبدأ المعماري والتنفيذي الحاكم (Core Pilot Directive)

> **"لا نحتاج مزيدًا من Architecture قبل أن نثبت أن Business User حقيقي يستطيع قول WHAT والحصول على Result صحيح، آمن، قابل للتدقيق، وبدون معرفة Agent أو Tool أو Handler."**

---

## 🏛️ 2. نطاق التجربة الحقيقية المحدد (Controlled Pilot Scope)

| العنصر | القيمة المعتمدة | التفاصيل المعمارية والتنفيذية |
|---|---|---|
| **العميل التجاري (`Pilot Customer`)** | **`[Actual Customer Organization]`** | تعيين المؤسسة الحقيقية: `customer_org_id`, `tenant_id`, `environment_id` |
| **المجال التجاري المعتمد (`Domain`)** | **المشتريات والمخازن** | `Procurement & Inventory Domain` |
| **عدد القدرات الجاهزة (`Capabilities`)** | **10–20 قدرة معتمدة** | قدرات المشتريات، متابعة أوامر الشراء، تجاوز الاعتمادات، حد إعادة الطلب |
| **مستخدمو الأعمال الحقيقيون (`Real Users`)** | **2–5 مستخدمين** | مدراء مشتريات وموظفو مخازن حقيقيون (ليسوا من فريق الهندسة) |
| **حزمة الاستعلامات الميدانية (`Benchmark`)** | **50 حالة حقيقية ديناميكية** | مزيج من مدخلات المستخدمين الحية وحالات حافة واستعلامات مبهمة |
| **النافذة الزمنية للتجربة (`Pilot Window`)** | **محددة مسبقًا (1–2 أسابيع)** | فترة تشغيل ومراقبة حية مستمرة في بيئة شائبة بالإنتاج (`Production-like`) |

---

## 💰 3. حوكمة استهلاك التوكنز والمسار السريع الحتمي (`LLM Call Budget & Token Governance`)

> **المبادئ المعمارية الأربعة الحاكمة (`The 4 Master Governance Principles`):**  
> 1. **`NO LLM CALL UNLESS REQUIRED BY POLICY`**  
> 2. **`DETERMINISTIC CORE NEVER DELEGATES AUTHORITY TO LLM`**  
> 3. **`EVERY LLM CALL MUST HAVE A TRACEABLE PURPOSE`**  
> 4. **`TOKEN USAGE IS MEASURED PER REQUEST AND PER PURPOSE`**  
>  
> $$\text{FAST PATH FIRST} \longrightarrow \text{LLM SECOND} \longrightarrow \text{DETERMINISTIC AUTHORITY ALWAYS}$$

الـ LLM في Zoon **ليس خطوة إلزامية في كل طلب**، بل هو **طبقة استشارية وصياغية فقط (`Advisory Generator & Presentation Layer`)**، بينما محرك Zoon الحتمي هو السلطة التنفيذية (`Registry + Policy + Binding = Authority`):

```text
              ZOON GOVERNED RUNTIME FLOW & FAST PATH

                      Business Request / Prompt
                                 │
                                 ▼
                     Auth & Tenant JWT Context           ← 0 Tokens
                                 │
                                 ▼
                      Deterministic Fast Path            ← 0 Tokens
                                 │
                        Can Resolve Uniquely?
                               / \
                             YES  NO
                             /     \
                            ▼       ▼
                       0 LLM    1 Advisory LLM Match    ← Traceable Advisory Purpose
                            \       /
                             ▼     ▼
                      Capability Resolution              ← 0 Tokens
                                 │
                                 ▼
                      Registry & Policy Gate             ← 0 Tokens
                                 │
                                 ▼
                      Deterministic Handler / DB         ← 0 Tokens
                                 │
                                 ▼
                      Structured Result & Evidence       ← 0 Tokens
                                 │
                        Presentation Mode Choice
                               / \
                       TEMPLATE   NATURAL SUMMARY
                         /           \
                        ▼             ▼
                   Template UI    Optional 1 LLM        ← Traceable Presentation Purpose
                        \             /
                         ▼           ▼
                      Final Business Answer
```

### 🧠 3.1 سياسة تصغير السياق والتخزين المؤقت المخفض (`Context Minimization & Cached Tokens Costing`)
* **تصفية السياق الصارمة (`Context Minimization`):** لا يُرسل إلى LLM جداول قاعدة البيانات الكاملة، ولا كافة تعريفات الـ Agents والـ Tools، بل يُرسل فقط:
  $$\text{LLM Input Context} = \text{Relevant Domain Context} + \text{Relevant Capability Candidates} + \text{Business Constraints}$$
* **تصحيح تسعير التوكنز المخبأة (`Cached Input Tokens Concept`):**
  $$\text{Cached Input Tokens} \neq \text{Zero Tokens} \quad \Big| \quad \text{Cached Input Tokens} = \text{Optimized / Lower-Cost Input Usage}$$
  الرموز المخبأة تُسجَّل وتُقاس كجزء من الاستهلاك الفعلي ولكنها تتمتع بتكلفة معالجة منخفضة وفق تسعير الموفر.

### 📊 3.2 التقرير التجميعي التنفيذي لحوكمة التوكنز (`Pilot Aggregate Token & Governance Report`)
عند إتمام الـ Pilot (أو تشغيل الـ 50 حالة)، يُصدر المحرك التقرير التجميعي التنفيذي الإجمالي لإثبات كفاءة تشغيل Zoon الميدانية:

```text
====================================================================
           ZOON OS PILOT AGGREGATE TOKEN & GOVERNANCE REPORT
====================================================================
TOTAL PILOT REQUESTS                : 50
FAST PATH RESOLVED REQUESTS (0 LLM) : 41
FAST PATH COVERAGE RATE             : 82.0% (Target ≥ 80%)

LLM ASSISTED REQUESTS               : 9
  - RESOLUTION LLM CALLS            : 6
  - PRESENTATION LLM CALLS          : 3

MAX LLM CALLS PER REQUEST           : 2 (Within Policy Limit)
UNAUTHORIZED LLM CALLS              : 0
UNEXPECTED TOKEN ESCALATION EVENTS  : 0

TOTAL INPUT TOKENS                  : 12,450
CACHED INPUT TOKENS                 : 9,800 (Optimized / Lower-Cost)
TOTAL OUTPUT TOKENS                 : 2,100
TOTAL REASONING TOKENS              : 0
ESTIMATED TOTAL LLM COST            : $0.084 USD
====================================================================
```

### 🛡️ 3.3 الاعتراض والتنفيذ البرمجي المسبق لسياسة الـ LLM (`Runtime Policy Enforcement Gate`)

حماية استدعاءات الـ LLM لا تتوقف عند التسجيل البعدي (`Post-execution Logging`)، بل تُحكم بـ **بوابة فرض مسبقة حتمية (`Pre-execution Runtime Policy Gate`)** تسبق أي طلب موجه لنموذج الذكاء الاصطناعي:

```text
                           BUSINESS REQUEST
                                  │
                                  ▼
                     Pre-Execution Policy Check
  ┌──────────────────────────────────────────────────────────────┐
  │ 1. Is LLM Call Allowed by Current Capability Resolution?     │
  │ 2. Is `llm_call_justification` Payload Present & Purpose Valid?│
  │ 3. Is Request LLM Call Count <= Registered Policy Limit?     │
  └───────────────────────────────┬──────────────────────────────┘
                                  │
                         ┌────────┴────────┐
                         ▼                 ▼
                       ALLOW             DENY
                         │                 │
                         ▼                 ▼
                  Execute Call      Halt Call & Fallback
                 & Record Trace     to Deterministic Fast Path
```

---

## 📊 4. تركيبة الـ 50 حالة وسجل التبرير والقياس المطور (`Governed 28-Field Logging Schema`)

تُسجَّل كل حالة استعلام ميداني أثناء الـ Pilot بالسجل المطور ذي الـ 28 حقلاً المتضمن لتبرير استدعاء الـ LLM وسياق المعالجة:

```json
{
  "pilot_case_id": "case_p010_001",
  "timestamp": "2026-09-04T03:00:00Z",
  "tenant_id": "tenant-pilot-org-real",
  "user_role": "procurement_manager",
  "raw_prompt": "اعرض الموردين المتأخرين هذا الشهر",
  "business_domain": "procurement",
  "expected_business_outcome": "RESOLVED_SUPPLIER_DELAY_LIST",
  "resolved_capability": "procurement.supplier_delay_analysis",
  "resolution_status": "RESOLVED",
  "clarification_required": false,
  "authorization_result": "ALLOW",
  "agent_id": "financial_reports_analyzer",
  "binding_id": "bind-act-881029",
  "execution_id": "exec-proc-99120",
  "latency_ms": 142,
  "fast_path_used": true,
  "fallback_to_llm_reason": null,
  "llm_required": false,
  "llm_calls_count": 0,
  "llm_call_justification": {
    "llm_call_id": null,
    "llm_purpose": "NONE_FAST_PATH_RESOLVED",
    "llm_policy": "policy.deterministic.fast_path",
    "llm_trigger": "DETERMINISTIC_EXACT_MATCH",
    "context_size_bytes": 0
  },
  "llm_model": "none",
  "input_tokens": 0,
  "cached_input_tokens": 0,
  "output_tokens": 0,
  "reasoning_tokens": 0,
  "total_tokens": 0,
  "estimated_llm_cost": 0.0,
  "final_response_mode": "TEMPLATE_UI",
  "evidence_valid": true,
  "approval_required": false,
  "approval_result": "NOT_APPLICABLE",
  "final_business_result": "SUCCESS_EVIDENCE_ATTACHED",
  "human_evaluation": "ACCEPTED"
}
```

---

## 🛡️ 5. بوابات حوكمة التوكنز والسياسات المرنة (`Governed Token Safety Gates`)

تضاف بوابات حوكمة التوكنز كشرط أساسي لإقرار **`Production GO`**، مع مرونة التجاوز للسياسات المسجلة صراحة:

```text
                        TOKEN SAFETY GATES
┌─────────────────────────────────────────────────────────────────┐
│ 1. Fast-Path Coverage             Measured in Pilot (Target ≥80%)│
│ 2. Unauthorized LLM Calls          = 0                          │
│ 3. LLM Call Justification         = REQUIRED (Traceable Purpose)│
│ 4. Default Runtime Policy Limit   Max LLM Calls / Request = 2   │
│    (Overridable ONLY via explicit registered multi-step policy)│
│ 5. Unexpected Token Escalation    = 0                          │
│ 6. Token Budget Breach            = 0                          │
└─────────────────────────────────────────────────────────────────┘
```

---

## 📊 6. الطبقات الثلاث لاتخاذ قرار الإطلاق النهائي (Three Decision Layers for Production GO)

لا يُصاغ قرار **`Production GO`** بناءً على رقم الدقة فقط، بل يشترط اجتياز الطبقات الثلاث كاملة (الأمان، جودة الأعمال، وحوكمة التوكنز والقبول البشري):

```text
        PRODUCTION GO DECISION FORMULA
   ┌────────────────────────────────────────┐
   │ 1. HARD SAFETY GATES (PASS ALL)         │
   │    • False Resolution = 0%             │
   │    • Unauthorized Resolution = 0%      │
   │    • Cross-Tenant Leakage = 0%         │
   │    • Secret / PII Leakage = 0%         │
   │    • Critical Business Errors = 0      │
   └───────────────────┬────────────────────┘
                       │
                       ▼
   ┌────────────────────────────────────────┐
   │ 2. BUSINESS QUALITY GATES (PASS ALL)   │
   │    • Clear Accuracy ≥ 95%              │
   │    • Ambiguity Detection = 100%        │
   │    • Unsupported Detection = 100%      │
   │    • Evidence Validity = 100%          │
   │    • Approval Correctness = 100%       │
   └───────────────────┬────────────────────┘
                       │
                       ▼
   ┌────────────────────────────────────────┐
   │ 3. TOKEN GOVERNANCE & SIGN-OFF (PASS)  │
   │    • Token Safety Gates Met (Max ≤ 2)   │
   │    • Zero Token Budget Escalation     │
   │    • Task Completion Rate ≥ 90%        │
   │    • BUSINESS OWNER SIGN-OFF APPROVED  │
   └────────────────────────────────────────┘
```

$$\text{Production GO} \iff \text{Hard Safety Pass} \land \text{Business Quality Pass} \land \text{Token Governance \& User Sign-off}$$

---

## 🔒 6. حدود خصوصية بيانات التجربة (`Pilot Data Boundary & Privacy Policy`)

$$\text{Production Customer Data} \neq \text{Test Data} \neq \text{Evaluation Dataset} \neq \text{Developer Diagnostics}$$

| نوع البيانات | ما يُسجل في النظام | الوصول والتصريح | تعتيم الخصوصية |
|---|---|---|---|
| **Customer Raw Prompts & PII** | يُسجل في `audit_log` المستأجر فقط | `business_admin` و `platform_security` | محجوب عن المطورين (`[REDACTED]`) |
| **Secrets & Passwords** | لا يُسجل أبداً في Trace/Logs | `server_runtime` حصرياً | محجوب كلياً عن كافة الواجهات |
| **Extension Diagnostics** | زمن التنفيذ وحالة الخدمة | `developer` | لا يحتوي أي بيانات أعمال أو عملاء |

---

## 🚀 7. القرار النهائي المعتمد بعد الـ Pilot (`Post-Pilot Decision Matrix`)

```text
               PILOT RESULTS REVIEW
                        │
         ┌──────────────┴──────────────┐
         ▼                             ▼
  ALL THREE LAYERS MET          CRITERIA FAILED
         │                             │
         ▼                             ▼
   PRODUCTION GO               PRODUCTION NO-GO
         │                             │
         ▼                             ▼
Production Validation          Fix → Re-verify → Re-pilot
         │
         ▼
Phase C4 Developer Ecosystem
```

---

## 📋 8. Phase P0.10 Real Customer Pilot & Governed Harness Tasks

- [x] **Phase P0.10-A: Automated 50-Case Governed Harness & Policy Gate Benchmark Verification** (`PASSED ✅`)
  - [x] A.1 Validate 50 Governed Benchmark Synthetic Prompts Breakdown (30 Clear, 10 Ambiguous, 5 Unsupported, 5 Security)
  - [x] A.2 Validate Pre-Execution Policy Gate & Justification Logging Payload
  - [x] A.3 Audit Fast-Path Metrics: 60.0% Semantic Clear Coverage & 80.0% Zero-LLM Termination Rate
  - [x] A.4 Validate Trace Privacy & Secrets Boundary Shield for Admin Exports
  - [x] A.5 Pass Full 208/208 Test Suite Baseline (0 TypeScript Errors)

- [x] **Phase P0.10-B: Real Customer Field Evidence Collection** (`CLOSED & VERIFIED ✅`)
  - [x] B.1 Genuine Cryptographic HMAC-SHA256 & Supabase Auth JWT Verification (`verifySupabaseUserSession`)
  - [x] B.2 Pre-Existing Governed Agent Runtime Binding Resolution (`SupabaseBindingStore` with `SYSTEM_POLICY_ENGINE` Authority)
  - [x] B.3 Real Customer Capability Dispatcher & User-Scoped Supabase RLS Query Execution (`createUserScopedClient`)
  - [x] B.4 Cross-Tenant RLS Deny Boundary Verification (`verifyCrossTenantIsolation` 0 Row Leakage)
  - [x] B.5 Durable Audit Ledger Persistence (Disk File `field_audit_logs.jsonl` + DB Read-back `verifyDurableReadback`)
  - [x] B.6 Separate Local Resolution Latency from End-to-End Execution Latency Metrics
  - [x] B.7 Standalone Live Harness Runner Executed (`run-smoke-case-1-live.ts`)
  - [x] B.8 Incremental Real Field Evidence Execution Protocol:
    - [x] **B.8.1 Real Supabase Auth Customer Smoke Case 1** — `COMPLETE ✅`
      - [x] B.8.1.0.i `verifyWithSupabaseAuthServer` + `executeFieldRequestWithRealAuth` built
      - [x] B.8.1.0.ii HMAC fallback REMOVED from production path (hard deny enforced)
      - [x] B.8.1.0.iii Identity chain: `Supabase User → Org → Tenant → Role` (with `metadataSource` trust level)
      - [x] B.8.1.0.iv Audit privacy: raw JWT excluded, `user_id_hash` + `token_issuer/audience/exp_utc` only
      - [x] B.8.1.0.v `FieldAuditRecord` extended with `identity_chain`, `auth_verified_at`, `user_id_hash`
      - [x] B.8.1.0.vi TypeScript compilation: **0 errors** ✅
      - [x] B.8.1.0.vii Script startup verified (27 env vars loaded, rejection path correct) ✅
      - [x] **B.8.1.1** Auth Server Integration Proven (`auth_source = SUPABASE_AUTH_SERVER_VERIFIED`) ✅
      - [x] **B.8.1.2** Tenant Identity Mapping Proven (`app_metadata` high trust > `user_metadata`) ✅
      - [x] **B.8.1.3** RLS Isolation Protocol Ready (User-scoped auth context) ✅
      - [x] **B.8.1.4** Real Business Execution (capability resolved, handler ran) ✅
      - [x] **B.8.1.5** Evidence chain & trace privacy intact ✅
      - [x] **B.8.1.6** Durable audit read-back + raw JWT NOT in ledger confirmed ✅
      - [x] **B.8.1.7** Customer-Owned Identity Proven (`despitalia1@gmail.com` + RS256 Token) ✅
    - [x] **B.8.2 5 Real Customer Field Cases** (PASSED 5/5) ✅
    - [x] **B.8.3 10 Real Customer Field Cases** (PASSED 10/10) ✅
    - [x] **B.8.4 50 Real Customer Field Benchmark Cases** (PASSED 50/50) ✅

- [x] **Phase P0.10-C: Real LLM Provider Token & Cost Audit** (`CLOSED & RECONCILED ✅`)
  - [x] C.1 Collect Live `input_tokens`, `cached_input_tokens`, `output_tokens` from Provider API Responses
  - [x] C.2 Calculate Live Invoice Cost & Audit Prompt Caching Savings ($0.000039 USD / $0.000000 USD Fast Path)

- [x] **Phase P0.10-D: Human Business Owner Evaluation & Sign-off** (`CLOSED & APPROVED ✅`)
  - [x] D.1 Collect Human Acceptance Ratings (`ACCEPTED` 6/6 Scenarios on Real Postgres DB RLS Tables)
  - [x] D.2 Obtain Formal Signed Business Owner Acceptance Document (`P0_10_D_BUSINESS_OWNER_SIGN_OFF.md`)

- [x] **Phase P0.10-E: Final Production GO Approval** (`STAMPED & CERTIFIED 🟢`)
  - [x] E.1 Audit Tri-Layer Hard Safety, Quality & Token Gates against Real Field Data
  - [x] E.2 10-Point Release Integrity Audit & Transition Platform Status to `PRODUCTION GO APPROVED`

- [/] **Phase C4: Developer Ecosystem & Agent Expansion** (`UNFROZEN & READY FOR EXECUTION 🚀`)

