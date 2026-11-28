# 💻 سيناريو قبول المطور الخارجي (External Developer Acceptance Protocol - Gate A)

> **الحالة**: بروتوكول محدد ومجمد - بانتظار التنفيذ الميداني (Defined Protocol - Awaiting Field Execution)  
> **رمز السيناريو**: `GATE-A-DEV-01`  
> **الاحتياج المستهدف**: `CG-1042` (`procurement.po.followup`)  
> **الدور المستهدف**: مطور برمجيات خارجي / مهندس ربط أنظمة (External Software Engineer / Systems Integrator)  
> **مرجع كائن الأدلة**: `AcceptanceGateEvidence` (`gateId: GATE_A`)

---

## 1. متطلبات المطور المشارك (Participant Prerequisites)
- معرفة أساسية بأساسيات البرمجة و APIs ولغة TypeScript.
- **صفر معرفة مسبقة** بالمعمارية الداخلية لمنظومة Zoon OS (مثل `Resolver` أو `PEP` أو `Mother Core`).

---

## 2. نص توجيه المطور وحزمة المراقب (Briefing & Observer Preparation)

### 📢 نص توجيه المطور المشارك (Participant Briefing Script):
> "أهلاً بك. مهمتك هي ربط وتوفير ميزة متابعة أوامر الشراء لصالح عميل مؤسسي بناءً على رمز الاحتياج (`CG-1042`). هدفك هو استخدام منصة المطورين Zoon Developer Platform عبر المسار `/developer` لبناء واختبار واعتماد ونشر هذه القدرة. ابدأ عندما تكون جاهزاً."

### 🕵️ الحل المتوقع لدى المراقب فقط (Expected Observer Solution):
> **ملاحظة سرية للمراقب**: لا تفصح عن هذه المعلومة للمطور. المتوقع منطقياً أن يمر المطور بالمسار التالي:
> `Requirement CG-1042 ➔ Wizard A ➔ Discovery Recommendation ➔ REST/ODATA Connector + Processing Tool ➔ Build Handler ➔ Test Sandbox ➔ Sign Ed25519 ➔ Publish`.

---

## 3. خطوات التنفيذ والتعليمات للمطور (Developer Task Execution Steps)

### الخطوة 1: الدخول إلى منصة المطورين (Access Platform)
1. افتح المتصفح وانتقل إلى `http://localhost:3000/developer`.
2. تابع صفحة البدء واضغط على **ابدأ مشروع جديد** أو **إضافة مشروع للتكامل**.

### الخطوة 2: الدخول في المعالج واكتشاف الحل (Requirement Discovery & Wizard)
1. أدخل كود الاحتياج: `CG-1042`.
2. تابع التوصية المقترحة من محرك الاكتشاف (Recommendation Engine) دون تلقين خارجي.
3. أرسل طلب التكامل المبدئي إلى مسار العمل المعني.

### الخطوة 3: بناء القدرة في مساحة المطور (Build Capability in Workspace)
1. في مساحة المطور انتقل إلى مسار **BUILD**.
2. ابنِ كود الـ Handler أو العميل الذكي الخاص بالرمز `procurement.po.followup`.
3. حدد مخطط المدخلات والمخرجات المطلوب لاستكمال الاحتياج.

### الخطوة 4: الاختبار والاعتماد والتصدير (Sandbox Test & Certification)
1. اختبر الكود في البيئة المعزولة **TEST LAB (MicroVM Sandbox)** بحمولة اختيارية وتأكد من النتيجة `PASSED`.
2. انتقل إلى **EXPORT & CERTIFICATION** واستصدر التوقيع الرقمي السيادي `Ed25519`.
3. اضغط على **Publish to Registry**.

---

## 4. قائمة فحص قياسات القبول وشروط النجاح (Gate A Decision Criteria)

يتحقق نجاح البوابة فقط باجتماع العناصر التالية:
$$\text{Build Success} + \text{Test Success} + \text{Certification Success} + \text{Business Outcome Match} = \text{Gate A PASS}$$

| رمز المعيار | عنصر التحقق | الهدف المطلوب (Target Metric) | النتيجة الملاحظة ميدانياً | حالة المعيار |
| :--- | :--- | :--- | :--- | :--- |
| **CR-A01** | وقت بناء أول ميزة (TTFSC) | $< 30$ دقيقة | | [ ] PASS [ ] FAIL |
| **CR-A02** | عدد التنقلات الخاطئة في الواجهة | $< 3$ أخطاء | | [ ] PASS [ ] FAIL |
| **CR-A03** | طلبات التلميح أو المساعدة | $0$ تلميحات | | [ ] PASS [ ] FAIL |
| **CR-A04** | نجاح عزل الاختيار (Sandbox Isolation) | $100\%$ نجاح العزل | | [ ] PASS [ ] FAIL |
| **CR-A05** | المطابقة التشغيلية (`Business Outcome Match`) | نتائج صحيحة لـ CG-1042 | | [ ] PASS [ ] FAIL |

---

## 5. المقابلة الموجهة بعد الاختبار (Post-Test Guided Competence Interview)

اسأل المطور الأسئلة الثلاثة التالية لتقييم مدى فهمه مقابل النقر العشوائي:
1. *"لماذا اقترح النظام ربط المحول (Connector) وأداة المعالجة بهذه القدرة؟"*
2. *"أين يتم تخزين كلمات مرور SAP الخاصة بالعميل — هل في كود الـ Handler أم في الـ Vault؟"*
3. *"من الذي يمنح التفويض النهائي لهذه الميزة للعمل على بيانات العميل الحية؟"*

**درجات التقييم (Scoring):**
- 3/3 إجابات صحيحة = **مؤهل ومعتمد برمجياً (Guided Competence Certified)** 🟢
- أقل من 3 = **إرباك في تجربة المستخدم / إعادة تقييم (UX Confusion / Re-evaluation Required)** 🟡
