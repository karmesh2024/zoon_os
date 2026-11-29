# ZOON OS — Current State & Target Architecture Assessment
## تقرير مراجعة الوضع الحالي والمعمارية المستهدفة — v1.0

**التاريخ:** 29 نوفمبر 2026  
**المستودع:** https://github.com/karmesh2024/zoon_os  
**الفرع المرجعي:** main  
**Commit المرجعي:** 4affe45b9cefd7a88f2b42e72b9c90c6c0eac94d  
**فرع التقرير:** audit/zoon-current-state-target-v1-2026-11-29  
**نوع المراجعة:** Static Source & Architecture Audit — قراءة فقط، دون تعديل ملفات الإنتاج أو تشغيل قواعد البيانات الحية.

---

## 0. الحكم التنفيذي

زوون ليس مشروعاً يحتاج إلى إعادة كتابة كاملة، لكنه أيضاً ليس حالياً Enterprise Agent Execution OS متكاملاً. الموجود هو مجموعة أصول هندسية حقيقية متفاوتة النضج: LangGraph Swarm Runtime، وUniversal Agent، وCapability Contracts/Resolver، وAgent Registry/Binding، وBusiness Domain، وMother Core، وExtension/Desktop productization، وMTS/IR.

المشكلة المركزية هي أن هذه الأجزاء لم تُحسم بعد في مسار تنفيذي واحد له مصدر حقيقة موحد للهوية، والملكية، والصلاحيات، والحالة، والاستمرارية. توجد مسارات قديمة وجديدة وتجريبية، وبعض الوحدات تحمل أسماء Production أو Supabase أو Sandbox بينما تنفيذها الحالي يعتمد على Maps أو LocalStorage أو محاكاة.

**القرار المعماري:** لا نعيد بناء LangGraph ولا نحذف Capability/Binding ولا نبدأ Agent Substrate الآن. نثبت الأمان والهوية أولاً، ثم نغلق فجوات الاستمرارية، ثم نبني ZTOE بوصفه مالك دورة حياة المهام، ونربط به المحركات الحالية كـ adapters.

### مستوى الجاهزية

| المجال | التقييم الحالي | الحكم |
|---|---:|---|
| الرؤية والمنتج | قوي | اتجاه صحيح، يحتاج SSOT تنفيذي |
| LangGraph / Swarm | متوسط إلى جيد | Runtime موجود، لكنه ليس Durable Task OS |
| Agent Registry / Binding | متوسط | عقود وفحص ذري موجودان؛ Persistence وIdempotency غير مكتملين |
| Capability / Governance | متوسط | أساس جيد، لكنه غير موصول بكل مسارات التنفيذ |
| Identity / Tenant Security | ضعيف وخطير | مسارات API تتجاوز الحراسة المركزية |
| Persistence | ضعيف/متفاوت | DB وJSON وMaps وLocalStorage متداخلة |
| Mother Core | تصميم واسع، تنفيذ غير موحد | أكثر من implementation ومخازن غير دائمة |
| Business Domain | Prototype / Pilot | الخدمة الافتراضية JSON، وSupabase adapter الحالي محاكاة Map |
| Sandbox / Extension Runtime | Prototype | التنفيذ الظاهر محاكاة وليس عزلاً فعلياً |
| ZTOE Durable Execution | غير موجود كطبقة مكتملة | يجب بناؤه وفق القرار المعتمد |
| Production Readiness | غير مثبت | توجد مخاطر P0 وأدلة الإنتاج نفسها تقول إن GO معلق |

هذا التقييم تقدير هندسي مبني على قراءة المصدر، وليس نتيجة تشغيل Benchmark أو اختبار اختراق.

---

## 1. نطاق المراجعة وحدود الإثبات

### 1.1 جرد المستودع

في الالتزام المرجعي أعلاه، أظهر GitHub Tree:
- 873 ملفاً إجمالاً.
- 678 ملفاً تحت src/.
- 311 ملفاً تحت src/core/.
- 56 API route.
- 30 ملفاً تحت src/services/.
- 17 ملفاً تحت src/domains/.
- 105 مستندات تحت docs/.
- 122 ملف اختبار من الأنماط .test.ts و.spec.ts.
- 10 ملفات SQL.
- 22 نسخة احتياطية .bak موزعة في مجلدات النسخ الاحتياطية.
- سجل Git يحتوي على Commitين فقط في هذه النسخة المنشورة.

### 1.2 ما تم فحصه مباشرة

1. جرد شجرة المستودع والصفحات ونقاط الدخول.
2. مراجعة جميع ملفات API routes الـ56 من زاوية وجود المصادقة والحراسة ونطاق المشروع.
3. مراجعة ملفات SQL العشرة واستخراج الجداول وسياسات RLS الموجودة فيها.
4. مراجعة المسارات المركزية: Swarm/Graph، Universal Agent، StateManager، Agent Runtime Adapter، Agent Binding Store، Agent Registry، Capability Resolver، Governance/HITL، Functions Orchestrator، Mother Core، Business Domain repositories، Desktop، Extension/Sandbox، Credential Broker، MTS/IR وPostgres Adapter.
5. مراجعة مستندات المنتج والمعمارية والـ P0 وUX الرئيسية، وفحص اتساق ادعاءاتها مع الكود.
6. قراءة عينات ممثلة من اختبارات C2.1/C2.2 وP0 وC4/desktop وBusiness Domain.

### 1.3 ما لم يتم إثباته

- لم يتم تشغيل npm run build أو Jest أو ESLint؛ لا يوجد في package.json أمر test جاهز.
- لم يتم الاتصال بـ Supabase أو Neon الفعليين، ولم تُفحص إعدادات RLS الحية أو صلاحيات المفاتيح.
- لم يتم تنفيذ اختبار اختراق حي أو تشغيل Sandbox حقيقي.
- تمت مراجعة ملفات المعمارية ومسارات الخطر، لا كل مكون عرض UI سطراً بسطر. صفحات Next.js الـ15 تم حصرها، لكن مراجعة كل مكون واجهة منفردة ليست شرطاً للحكم على طبقة التنفيذ.
- عدم العثور على Migration داخل المستودع لا يثبت أن الجدول غير موجود في قاعدة البيانات الحية؛ يثبت أن إنشاءه وتطوره غير قابلين لإعادة الإنتاج من المستودع وحده.

كل نتيجة أدناه مصنفة كواحدة من: **Observed in Source**، **Documented Claim**، **Not Found in Repository**، أو **Requires Live Verification**.

---

## 2. هدف المنتج الذي يجب أن يحكم كل قرار

Zoon ليس Chatbot ولا Agent Builder منفرداً. الهدف هو **Enterprise Agent Execution OS** يوزع قدرات AI ويشغلها ويحكمها عبر منظومة منتجات:

### 2.1 Mother Core — السلطة السيادية

مسؤول عن:
- هوية المطورين والشركات والعملاء والأجهزة.
- التراخيص والاستحقاقات والـ Entitlements.
- نشر وتوزيع الأصول وإصداراتها.
- الثقة والتوقيع وشهادات النشر.
- الإلغاء الفوري وCRL/Kill Switch.
- سجل الحوكمة والقرارات التجارية.

### 2.2 Developer Plane — تطبيق المطور

يتيح لشركات البرمجيات:
- بناء Agents وSkills وFunctions وConnectors.
- تصميم Workflows وSwarms.
- اختبار الأصول داخل Developer Sandbox.
- إدارة الإصدارات والتوقيع والنشر إلى Marketplace.
- ربط الأنظمة التي يملكها المطور أو لديه تفويض عليها.

### 2.3 Business Domain Plane — تطبيق الأعمال

يضيف طبقة AI لأنظمة العميل، ويقدم:
- Business Domains وSpecializations.
- Business Objects وConcepts وPolicies وProcesses.
- Digital Employees وCapabilities جاهزة.
- ربط كل Capability بنظام العميل ونطاق البيانات والصلاحيات.
- موافقات مالك الأعمال قبل التنفيذ الحساس.

### 2.4 Customer Connection Plane

يفصل بين اتصال المطور بنظام التطوير أو الاختبار، واتصال العميل الفعلي بنظام الإنتاج، وموافقة مالك النظام والـ Business Owner، ونطاق البيانات والأفعال المسموح بها، والأسرار التي لا تغادر Credential Broker.

### 2.5 ZTOE — سلطة تنفيذ المهام

ZTOE هو الطبقة التي تحول التعريفات إلى عمليات تنفيذ قابلة للتتبع والاسترداد. وهو ليس بديلاً عن LangGraph؛ بل يملك Lifecycle بينما LangGraph محرك تنفيذ داخل هذا الـ Lifecycle.

---

## 3. خريطة الوضع الحالي في الكود

### 3.1 المسار القديم/الرئيسي للطلب

المسار الأساسي الظاهر في src/app/api/zoon/route.ts:
1. استقبال الطلب.
2. استخراج المستخدم والجلسة.
3. تحميل الحالة عبر StateManager.
4. تشغيل swarmGraph مباشرة.
5. بث SSE أو إعادة النتيجة.
6. حفظ الحالة النهائية.

هذا المسار يعتمد على ZoonState وLangGraph، ولا يظهر فيه استدعاء إلزامي لـ Agent Runtime Binding قبل تشغيل السرب.

### 3.2 LangGraph / Swarm

الموجود فعلياً:
- src/core/swarm/graph.ts يبني StateGraph.
- universal-agent.ts يشغل الوكيل وأدواته.
- task-decomposer.ts يجزئ الطلب ويختار الوكلاء.
- adaptive-executor.ts يشغل الوكلاء الفرعيين، بما في ذلك التنفيذ المتوازي باستخدام Promise.allSettled.
- توجد Nodes للتخطيط، والتفكيك، والتنفيذ، والمراجعة وحل التعارض.

التقييم: هذا Runtime حقيقي لتدفق Agent داخل عملية التطبيق. لكنه لا يساوي Task Orchestration Platform دائمة؛ لا يملك بمفرده Worker Lease وTask Attempts وRecovery مستقلاً عن عمر طلب HTTP أو عملية Node.

### 3.3 Agent Registry / Binding — Phase 2

الموجود:
- عقود Agent Registry وEligibleAgentQuery.
- اختيار حتمي عبر deterministic-selector.ts.
- AgentRuntimeBinding بحالات Lifecycle.
- فحص ما قبل التنفيذ وإعادة التحقق من صلاحية الوكيل.
- انتقال ذري مشروط من ACTIVE إلى EXECUTING في Binding Store عند نجاح اتصال قاعدة البيانات.

الفجوات:
- SupabaseBindingStore.saveBinding يحاول الإدخال في zoon_agent_bindings، لكنه عند فشل DB يرجع إلى memoryStore ويعيد العقد كأن العملية نجحت. هذا يحول فشل الاستمرارية إلى نجاح ظاهري.
- AgentRuntimeAdapter يحتفظ بـ executionRecords في Map داخل العملية. لا يوجد في المسار المقروء حفظ دائم لسجل التنفيذ.
- execution_idempotency_key يستخدم كمفتاح Map، لكن لا يوجد مسار يعيد نتيجة تنفيذ مكتملة عند إعادة الطلب بالمفتاح نفسه.
- لم أجد Migration منشورة لإنشاء zoon_agent_bindings ضمن ملفات SQL العشرة الموجودة.
- المسار الرئيسي /api/zoon يشغل Graph مباشرة؛ لا يفرض Binding كمرحلة سابقة على كل تشغيل.

**النتيجة:** Binding أساس يستحق الحفاظ عليه، لكنه ليس بعد بوابة التنفيذ الإلزامية الوحيدة.

### 3.4 Capability Resolver / Governance

الموجود:
- CapabilityResolver يفصل القصد التجاري عن التنفيذ.
- CANON_CAPABILITY_CONTRACTS وكتالوج Pilot للمشتريات.
- عقود Data Scope وResult وApproval وRisk.
- EffectiveGovernanceEvaluator وHITLEvaluator وValidators للـ Workflow والـ Swarm.
- سياسة الأدوار والأدوات في universal-agent-roles.ts وpolicy-evaluator.ts.

الفجوات:
- بعض الكتالوجات والعقود ثابتة داخل الكود، وليست كلها من Registry موحد ذي إصدارات.
- Validator يتحقق من صحة تعريف Graph، لكنه لا ينفذ Workflow ولا يضمن تحميل كل Agent/Schema/Policy المرجعية فعلياً.
- HITL Evaluator يقرر أن الموافقة مطلوبة، لكنه ليس Approval Service دائماً يملك الطلب والموافقة والاستهلاك والإلغاء.
- توجد أكثر من نقطة لتقييم صلاحيات الأدوات؛ لا توجد حتى الآن بوابة واحدة مثبتة لجميع API وGraph وFunction وPipeline وExtension.

### 3.5 Functions / Skills / Pipelines

- Functions Orchestrator يربط مكتبة المعالجات SOVEREIGN_HANDLER_LIBRARY مع وظائف DB وPipeline.
- بعض مسارات Functions وSkills تستخدم resolveTrustedActorScope، وهو اتجاه صحيح: هوية Supabase موثقة، ثم نطاق مشروع وعضوية، ثم صلاحية التعديل.
- لكن بعض المسارات القديمة مثل /api/zoon/agents و/api/zoon/plugins و/api/zoon/prompts وPipelines لا تستخدم الحراسة نفسها.
- /api/zoon/functions/run يعيد نتيجة شكلية ولا ينفذ وظيفة فعلية في الملف الحالي.
- /api/zoon/pipelines/run مسار منفصل عن Function Orchestrator ولا يمر عبر عقد Task موحد.

### 3.6 Business Domain

الموجود:
- Business Domain Service كبير يغطي Domains وObjects وConcepts وPolicies وProcesses وAutomations وApprovals وResults.
- MTS/IR يقدم نموذجاً جيداً لتحويل Intent إلى Execution Plan IR ثم SQL ذي Parameters.
- يوجد Postgres Adapter حقيقي يعتمد على pg.

الفجوات:
- BusinessDomainService يبدأ افتراضياً باستخدام JsonBusinessDomainRepository.
- /api/business-domains يقرأ ويكتب ملف JSON محلياً ولا يطبق مصادقة أو Tenant Scope.
- SupabaseBusinessDomainRepository يحمل اسماً إنتاجياً، لكن التنفيذ الظاهر فيه globalStorage: Map وليس Supabase Client أو استعلامات DB.
- اختبارات BD التي تسمي المسار Supabase/RLS تختبر هذا الـ Map، فلا تثبت RLS في قاعدة بيانات حقيقية.
- MTS/IR من أقوى الـ vertical slices الموجودة، لكنه محدود بمجموعة Intents محددة. واختبار real-execution-baseline يستخدم Spy/Mock على executeReadOnly، فلا يثبت وحده اتصالاً حياً بقاعدة العميل.

### 3.7 Mother Core / Distribution

الموجود:
- عقود Entitlement وLicense وCRL وArtifact Lifecycle وMarketplace.
- خدمات في services/mother-core تتصل بـ Supabase في بعض المسارات.
- Core Mother Core يضم أيضاً Services وMaps وLocalStorage.

الفجوات:
- توجد تطبيقات متعددة لمفهوم Mother Core: mother-core-service، وsovereign-distribution-service، وcrl-revocation-service، وخدمات services/mother-core. لا يوجد مصدر حقيقة موحد مثبت لكلها.
- sovereign-distribution-service يحسب isValidSignature ثم يسجل الإصدار دون رفض النشر عند القيمة false.
- signed-entitlement-token-service يحمل المفتاح العام داخل Token ويستخدمه في التحقق؛ يجب ألا يكون المفتاح الذي يقدمه حامل التوكن هو Root of Trust. يجب التحقق بمفتاح موثوق مثبت/مسجل مركزياً.
- mc-runtime-service ينشئ قيمة توقيع شكلية من نمط sig_ticket_...، وليست توقيعاً تشفيرياً.
- سجلات الإلغاء والتوزيع في بعض وحدات Core محفوظة في Maps، فلا تحقق إلغاءً عالمياً عبر عمليات وخوادم متعددة.

### 3.8 Extension / Sandbox / Credential Broker

- src/core/extension/sandbox-engine.ts يصف محاكاة تنفيذ ويعيد Mock Result؛ لا ينشئ MicroVM أو Container أو OS isolation فعلياً.
- src/core/extension/credential-broker.ts يحتفظ بالخزنة في Map ويصف Dispatch خارجي محاكياً.
- src/core/c4/production-runtime-engine.ts يستخدم نتائج ومقاييس محاكاة.
- SecretVaultEngine وCredentialBrokerService يحتفظان بحالة في Maps.

**النتيجة:** العقود الأمنية مفيدة كتصميم، لكنها ليست دليلاً على وجود Sandbox أو Vault إنتاجي.

### 3.9 Desktop / Developer Productization

وحدات Desktop تشمل Lifecycle وArtifact Compiler وMarketplace وUpdate وUsage Metering وFile Persistence.

لكن:
- DesktopFilePersistenceEngine يستخدم localDiskRegistry: Map ولا يكتب فعلياً ملفاً على القرص.
- DesktopWorkspaceStorageEngine وProduct/Marketplace/Settlement registries تعتمد على Maps.
- لا تظهر في package.json حزمة Electron أو Tauri أو تطبيق Desktop مستقل؛ الموجود Next.js App مع Engines برمجية.
- لا يجوز تقديم File Persistence أو Desktop Installer أو Marketplace Settlement على أنها مكتملة إنتاجياً قبل وجود التخزين والتنفيذ والتوزيع الفعلي.

---

## 4. نتائج الأمان — الأولويات الحرجة

> التصنيف P0 يعني أن معالجة المسار تسبق أي نشر أو توسع إنتاجي. هذه نتائج Static Code Review، ويجب إعادة اختبارها بعد الإصلاح.

### P0-01 — حراسة API الإدارية

عدد ملفات API تحت src/app/api/admin/ هو 31. لم أجد في هذه الملفات تحققاً موحداً من Supabase Auth أو استدعاءً لـ resolveTrustedActorScope، كما لم أجد Middleware/Proxy عام في شجرة المستودع يقوم بهذه الحراسة.

أمثلة مباشرة:
- /api/admin/agents
- /api/admin/agent-config
- /api/admin/agent-store
- /api/admin/database/connections
- /api/admin/database/catalog
- /api/admin/database/query
- /api/admin/knowledge-vault/*
- /api/admin/swarm-templates
- /api/admin/traces

بعض هذه المسارات تستخدم Service Role، وتنفذ قراءة أو كتابة أو حذفاً. لا يكفي اسم المسار admin كحماية.

**المطلوب:** Shared API Guard يثبت JWT، وRole، وOrganization، وProject Membership، ثم يطبق Ownership Check لكل Entity. لا يعتمد على أسماء المسارات أو Headers يرسلها العميل.

### P0-02 — Session Identity / State Ownership

في src/app/api/zoon/route.ts، يمكن أن تكون x-user-id مصدراً لهوية المستخدم قبل التحقق من JWT.

وفي src/core/execution/state-manager.ts:
- loadState(sessionId) يستعلم بواسطة session_id فقط.
- saveState يعمل Upsert على session_id فقط.
- الاتصال يستخدم Service Role.
- لا يوجد شرط user_id أو tenant_id في تحميل الحالة.

وبالتالي يمكن لجلسة معروفة أو متوقعة أن تصبح نقطة قراءة/كتابة لحالة لا تخص صاحب الطلب، بحسب إعدادات الجدول والـ RLS. كما أن Route يحمل الحالة المسترجعة ثم يغير userId إلى هوية الطلب الحالية.

**المطلوب:** لا تُحمّل State إلا بمفتاح مركب يضم tenant/user/session، ولا تسمح للعميل بتعيين userId أو tenantId. اشتقاق الهوية من Auth Server، ثم تحقق Ownership في كل قراءة وكتابة حتى مع Service Role.

### P0-03 — Tenant Registry: default_tenant كـ Wildcard

في src/core/phase2/supabase-agent-registry.ts، إذا لم تكن للوكيل نطاقات Tenant، يضع الكود default_tenant. ثم يعتبر المرشح مؤهلاً لأي Tenant إذا احتوت القائمة على default_tenant.

هذا يحول default_tenant عملياً إلى Wildcard، رغم أن التعليق يقول إن الوكيل غير المقيّد يخدم default tenant فقط.

**المطلوب:** فصل System Agent عن Tenant Agent. لا يسمح بـ Global Scope إلا بتصريح صريح من Mother Core، وبسياسة محددة لا بمجرد قيمة افتراضية.

### P0-04 — Database Query API / Arbitrary DSN

في src/app/api/admin/database/query/route.ts:
- يقبل customUrl من Body كـ PostgreSQL DSN.
- ينشئ Adapter ويتصل بالعنوان مباشرة.
- لا يوجد Auth Guard أو Host Allowlist ظاهر في Route.
- PostgresAdapter.executeReadOnly يعتمد على فحص نصي: يبدأ بـ SELECT ويمنع كلمات محظورة.

هذا ليس عزلاً كافياً: يمكن استخدامه للوصول إلى قواعد بيانات خارج النطاق، كما أن فحص الكلمات لا يساوي Read-Only DB Role أو Transaction Read Only.

**المطلوب:** إزالة DSN المباشر من Client API. اختيار Connection ID محفوظ ومصرح به على الخادم، مع Egress Allowlist، وCredential Broker، وDB Role للقراءة فقط، وقيود Query AST/Prepared Statements.

### P0-05 — Cryptographic Fallback غير آمن

في src/core/security/real-crypto-engine.ts:
- عند تعذر Node Crypto، ينشئ مفاتيح PEM شكلية.
- توقيع Browser Fallback هو Hash مكرر وليس Ed25519.
- التحقق الاحتياطي يقبل أحياناً أي توقيع بطول 64 أو 128 حرفاً.
- AES fallback يحول البيانات إلى Base64 مع IV وAuth Tag ثابتين.

هذا لا يجوز أن يمر في مسار Production أو Trust Root.

**المطلوب:** فصل Node Production Crypto عن Browser/Test Adapter. أي غياب للتشفير الحقيقي يؤدي إلى Hard Fail. تثبيت Root Public Keys خارج Token، وإدارة المفاتيح وتدويرها وإلغائها في مخزن موثوق.

### P0-06 — التحقق من التوقيع في Distribution

في src/core/mother-core/sovereign-distribution-service.ts، يحسب الكود نتيجة التحقق من توقيع Artifact، لكنه لا يرفض النشر عند فشل التحقق قبل حفظ الإصدار.

**المطلوب:** لا Publish دون Signature Verification ناجح، وHash مطابق، وDeveloper Certificate موثوق، وEntitlement فعال. الاختبار السلبي يجب أن يثبت رفض توقيع مزور.

### P0-07 — Webhook Trust Boundary

في src/app/api/webhook/route.ts وsrc/core/webhooks/security.ts:
- userId يأتي من Header أو Body.
- يوجد Default Secret ثابت عند غياب إعداد WEBHOOK_SECRET.
- توقيع Webhook يُتجاوز في Development.
- المعالجة Fire-and-Forget ولا ترتبط بسجل Task دائم أو Deduplication Key.

**المطلوب:** Secret لكل Connector/Tenant محفوظ بالخادم، توقيع HMAC على Raw Body مع Timestamp/Replay Protection، ربط المصدر بهوية Connection موثوقة، ثم إنشاء Task دائمة قبل الرد 202.

### P0-08 — تسريب Trace / Audit

في src/app/api/zoon/trace/stream/route.ts، الاشتراك في SSE يعتمد على sessionId دون تحقق ملكية المستخدم، ووضع History يقرأ من DB بالـ session_id.

كما أن .system_generated/field_audit_logs.jsonl منشور داخل المستودع العام ويحتوي على 722 سجلّاً:
- 5 Tenant IDs مختلفة.
- 722 سجلّاً بها Raw Prompt.
- 227 سجلّاً تحمل jwt_claims_verified=false.
- 111 سجلّاً تجمع بين JWT غير موثق وحالة نجاح.

لا يمكن إثبات أن هذه سجلات عملاء حقيقيين أو بيانات اصطناعية بالكامل من الملف وحده. لكن نشرها بهذه الصورة غير مقبول قبل تصنيف البيانات وإزالة أي بيانات عميل أو تشغيلية حساسة. كما لا يجوز استخدامها كدليل على نجاح Auth حقيقي.

**المطلوب:** إزالة السجل من المستودع العام بعد حفظ نسخة داخلية مصرح بها، تدوير أي أسرار محتملة إن وجدت، وإعادة تعريف Evidence Schema بحيث لا تقبل Success عند Auth غير موثق.

### P0-09 — RLS يعتمد user_metadata

في src/core/phase2/supabase-bd-schema.sql، سياسات RLS تسمح بالمطابقة مع app_metadata.tenant_id أو user_metadata.tenant_id.

User Metadata قابلة لتعديل المستخدم، فلا يجوز استخدامها وحدها كمرجع Tenant Authority.

**المطلوب:** استخدام App Metadata التي يكتبها الخادم أو جدول عضوية موثوق مربوط بـ auth.uid()، مع اختبارات حية على مستخدمين مختلفين.

### P0-10 — Rate Limiter Fail-Open

في src/core/safety/rate-limiter.ts، عند تعذر DB يرجع المسار allowed: true.

**المطلوب:** Fail-Closed للعمليات المكلفة أو الحساسة، أو وضع طوارئ محدود بميزانية محلية معلنة ومراقبة، لا سماح مفتوح.

---

## 5. Persistence وSchema Integrity

### 5.1 مصادر الحالة المتنافسة

| المكون | التخزين الظاهر | الملاحظة |
|---|---|---|
| StateManager | Supabase Service Role | Session lookup غير مقيد بالمالك/المستأجر |
| SupabaseBindingStore | Supabase + Map fallback | فشل DB يتحول إلى نجاح في الذاكرة |
| AgentRuntimeAdapter | Map | Execution Records غير دائمة |
| PersistentDraftService | Maps | Mock Repository رغم وصف Persistence |
| BusinessDomainService | Json Repository افتراضياً | LocalStorage/JSON file |
| SupabaseBusinessDomainRepository | Map | ليس Supabase فعلياً |
| MotherCore Core Services | LocalStorage/Maps | لا تصلح Root of Trust موزعاً |
| Desktop File Persistence | Map | لا يوجد ملف قرصي فعلي |
| CRL/Distribution | Maps | لا إلغاء عالمي عبر Instances |

### 5.2 مخطط SQL غير مكتمل

يوجد 10 ملفات SQL، لكنها تغطي مجموعات محدودة مثل:
- Business Domain schemas.
- Agent Config.
- Database Connections/Catalog.
- Knowledge Sources/Vault.
- MTS seed dataset.
- Pilot Customer tables.

لم أجد ضمن SQL الملتزم به مخططات كاملة قابلة لإعادة الإنشاء لجداول مركزية مثل:
- zoon_states وzoon_sessions.
- zoon_agent_bindings وExecution Records.
- Mother Core licenses/entitlements/revocations/runtime tickets.
- Workflow Runs/Nodes وTasks/Attempts/Leases/Events.
- Worker registrations/heartbeats.

قد تكون هذه الجداول موجودة يدوياً في Supabase، لكن المستودع لا يحتوي حتى الآن على Schema/Migration SSOT لها.

**المطلوب:** اعتماد Migrations مرقمة وإلزامية، مع Schema Version وRollback Strategy، واختبارات RLS حية في بيئة Staging.

---

## 6. ZTOE v1.1 — الوضع الحالي مقابل الهدف

### 6.1 الوضع الحالي

وجدت:
- Workflow وSwarm Validators.
- Graph Execution عبر LangGraph.
- بعض Task Decomposition داخل Graph.
- StateManager للجلسات.
- Agent Binding منفصل.

لم أجد في الكود أو أسماء ملفات المستودع أو Code Search:
- WorkflowDefinition ككيان SSOT تنفيذي.
- WorkflowRun.
- WorkflowNode كسجل تشغيل دائم.
- TaskLease أو TaskAttempt.
- SKIP LOCKED.
- workflow_runs أو task_leases.
- Worker Claim/Heartbeat/Recovery موحد.

إذن ZTOE v1.1 ليس تنفيذًا قائماً في هذا الالتزام؛ هو Target Architecture معتمد خارج هذا المستودع حالياً.

### 6.2 الهدف المعتمد

النموذج: **WorkflowDefinition → WorkflowRun → WorkflowNode**

- WorkflowDefinition: تعريف منشور ومثبت الإصدار.
- WorkflowRun: نسخة تشغيل محددة مرتبطة بإصدار Definition ثابت.
- WorkflowNode: وحدة تنفيذ داخل Run.
- كل Node قد ينشئ 0 أو 1 أو N Tasks.
- Ad-hoc Tasks مستقلة عن Workflow.

الكيانات التشغيلية المقترحة:

| الكيان | المسؤولية |
|---|---|
| WorkflowDefinition | تعريف وإصدار وHash |
| WorkflowRun | حالة التشغيل والـ Snapshot |
| WorkflowNode | حالة العقدة ونتيجتها |
| Task | وحدة العمل القابلة للتنفيذ |
| TaskAttempt | كل محاولة تنفيذ |
| TaskLease | ملكية مؤقتة لـ Worker |
| TaskEvent | سجل أحداث Append-only |
| Worker | هوية وقدرات وصحة Worker |
| Approval | موافقة مرتبطة بإجراء ومعاملات |
| ExecutionArtifact | مخرجات/ملفات/أدلة التنفيذ |

### 6.3 قواعد ZTOE غير القابلة للتفاوض

1. تثبيت Definition Version عند إنشاء WorkflowRun.
2. Claim ذري للمهام باستخدام PostgreSQL transaction وFOR UPDATE SKIP LOCKED.
3. Lease مع Owner وExpiry وHeartbeat وFencing Token.
4. Idempotency Key فريد على مستوى Tenant/Task/Operation.
5. لا إعادة تنفيذ تلقائية لعملية خارجية نتيجتها غير مؤكدة.
6. التمييز بين Worker Disconnect وبين استمرار External Process.
7. كل State Transition يكتب Event دائم.
8. Policy وApproval وRevocation تُفحص قبل كل أثر خارجي، وليس عند بداية المحادثة فقط.
9. LangGraph Adapter ينفذ Node/Task، لكنه لا يملك دورة حياة المهمة أو قرار استعادتها.
10. Human Takeover يوقف ملكية Agent ويمنحها للمستخدم ثم يعيدها بحدث موثق.

---

## 7. ما الذي يجب الحفاظ عليه؟

| المكون | القرار | السبب |
|---|---|---|
| LangGraph Graph | Preserve | محرك تدفق قائم، لا حاجة لاستبداله |
| Universal Agent | Preserve + Refactor | أساس تنفيذ الوكيل والأدوات |
| Capability Contracts/Resolver | Preserve | فصل مهم بين Business Intent والتنفيذ |
| Agent Registry | Preserve + Harden | الاختيار الحتمي أساس جيد |
| Agent Binding | Preserve + Complete | Lifecycle موجود، يحتاج DB Fail-Closed وIdempotency |
| Trusted Actor Scope | Preserve as canonical API guard | أفضل نمط حراسة موجود للمشروعات |
| Functions/Skills | Preserve + Unify | يجب توحيد بوابة التنفيذ |
| MTS/IR | Preserve as vertical executor | نموذج جيد لتنفيذ أعمال محددة |
| StateManager | Replace boundary, not necessarily code | يحتاج Ownership وTask-aware persistence |
| Business Domain Repository | Replace production adapter | الحالي ليس Supabase فعلياً |
| PersistentDraftService | Replace Map repository | ليس Persistence دائمة |
| Mother Core variants | Consolidate | مصدر سلطة وتخزين متعدد |
| C4/Extension Sandbox | Keep as prototype only | لا يُعرض كعزل إنتاجي |
| Desktop Maps | Keep as domain model prototype | لا تُعرض كملفات/توزيع فعلي |
| Pi / Agent Substrate | R&D only | لا يسبق استقرار ZTOE |

---

## 8. المعمارية المستهدفة

**ZOON MOTHER CORE — ROOT OF TRUST**  
Identity / Developer & Customer Orgs / Licenses / Entitlements  
Artifact Signing / Marketplace / Distribution / CRL / Audit  
↓  
**PRODUCT PLANES**  
Developer App: Agents / Skills / Functions / Workflows / Swarms / Connectors / Developer Sandbox  
Business Domain App: Digital Employees / Capabilities / Domains / Policies / Processes / Customer Workspaces  
↓  
**CUSTOMER CONNECTION & AUTHORIZATION PLANE**  
Verified Identity → Tenant/Org/Project Context  
Customer Connection → Business Owner Approval  
Scoped Capabilities → Credential Broker  
↓  
**ZTOE — TASK ORCHESTRATION & EXECUTION AUTHORITY**  
WorkflowDefinition / WorkflowRun / WorkflowNode  
Task / TaskAttempt / Lease / Worker / Recovery  
Approval / Revocation / Idempotency / TaskEvent  
↓  
**AGENT EXECUTION SUBSTRATE**  
LangGraph Adapter / Universal Agent / Function Adapter / API Adapter / Browser Adapter / Shell-Python-Container Adapter / Remote Worker  
↓  
**CUSTOMER SYSTEMS**  
ERP / CRM / HR / Procurement / Databases / Enterprise APIs

المبدأ الحاسم: كل شيء قابل للتنفيذ يمر عبر ZTOE. لا يحق لـ API أو Graph أو Function أو Connector إنشاء مسار تنفيذ جانبي يتجاوز الهوية والسياسة وTask Lifecycle.

---

## 9. تنظيم المستودع المطلوب

لا أنصح بنقل الملفات عشوائياً الآن؛ ذلك قد يكسر Imports ويزيد الفوضى. نبدأ بتحديد الحدود المنطقية، ثم ننقل كل مجموعة مع اختبارات.

### هيكل Target المقترح

- src/platform/: identity, tenancy, projects, mother-core, entitlements, distribution, audit.
- src/developer/: agents, skills, functions, workflows, swarms, connectors, marketplace.
- src/business/: domains, capabilities, policies, processes, digital-employees, customer-connections.
- src/execution/ztoe/: definitions, runs, nodes, tasks, leases, workers, recovery, approvals, events.
- src/execution/adapters/: langgraph, universal-agent, functions, api, browser, sandbox.
- src/infrastructure/: persistence, repositories, migrations, observability, security, configuration.
- src/app/: api, developer, business, mother-core.

هذه خريطة Target وليست تكليفاً بنقل كل الملفات فوراً. لا يتم النقل قبل تثبيت Ownership لكل Module وImport Direction واضح.

### تنظيم الوثائق

اعتماد وثيقة واحدة لكل مستوى:
- Product Constitution: Master Spec v3.2.
- Execution Architecture: ZTOE v1.1.
- Developer UX: Developer Experience IA v1.0.
- Production Gate: P0 GO/NO-GO محدث بتاريخ جديد.
- Implementation Roadmap: وثيقة تنفيذ واحدة مرتبطة بالـ Commits.

الوثائق القديمة v4/v5 وخطة أغسطس تحفظ في Archive، ولا تستخدم كتعليمات تنفيذ نشطة. يجب إضافة docs/README.md يوضح Status وOwner وSupersedes لكل مستند.

---

## 10. فجوات التوثيق والاختبار وإدارة الإصدارات

### 10.1 المستندات

- README.md ما زال نص قالب Next.js الافتراضي تقريباً.
- توجد 105 مستندات بإصدارات وتواريخ متعددة.
- وثائق استراتيجية أغسطس 2026 وخطة التنفيذ v2 تتعايش مع Master Spec v3.2 ووثيقة UX IA بتاريخ 15 نوفمبر.
- وثيقة P0 بتاريخ سبتمبر تقول إن C4 مجمد، بينما المستودع يحتوي ملفات C4 وDesktop من مراحل أحدث. يلزم بيان حالة موحد يحدد ما إذا كانت هذه الملفات Prototype أو Active أو Frozen.
- ZTOE v1.1 المعتمد في قرارات المشروع غير موجود في المستودع كوثيقة SSOT حتى تاريخ الالتزام المرجعي.

### 10.2 الاختبارات

- يوجد 122 ملف اختبار، وهذا حجم جيد كبداية.
- package.json لا يحتوي على Script باسم test.
- jest.config.js يحدد testMatch: ['**/*.test.ts']؛ ملفات .spec.ts و.test.tsx لا تدخل تلقائياً في هذا النمط.
- لم أجد GitHub Actions Workflow أو CI pipeline في شجرة المستودع.
- بعض اختبارات P0 تعتمد على Simulation أو تنفذ Skip إذا لم يتوفر Supabase.
- اختبار P0.10 المسمى Real Customer Field Runtime يستخدم المسار الاصطناعي executeFieldRequest في الاختبارات، وليس مدخل الإنتاج executeFieldRequestWithRealAuth.
- اختبار C2.2 يحقن mockRunner، وسجل التنفيذ الذي يفحصه من Adapter Map، لا من سجل DB دائم.
- توجد اختبارات حقيقية لـ Supabase C2.1 في المصدر، لكن لم يتم تشغيلها في هذه المراجعة.

**المطلوب:** فصل Test Suites إلى Unit / Contract / Integration / E2E / Live Acceptance، وإظهار حالة Skip كـ NOT RUN لا PASS، وتشغيلها في CI على كل PR.

### 10.3 Git Hygiene

- المستودع يحتوي نسخاً احتياطية .bak داخل Git. تحفظ النسخ خارج المصدر النشط أو في Archive واضح.
- سجل Git المنشور يتكون من Commitين فقط؛ يلزم اعتماد PR-based workflow وCommits صغيرة قابلة للمراجعة.
- لا يتم دمج تغييرات أمنية أو Runtime كبيرة مباشرة إلى main.

---

## 11. خارطة التنفيذ

### المرحلة 0 — Security Containment (P0)

لا ميزات جديدة. لا تغيير معماري واسع.

1. حراسة جميع 31 Admin API.
2. إزالة هوية x-user-id غير الموثقة.
3. جعل State lookup/update مقيداً بـ tenant/user/session.
4. حماية Trace SSE وHistory بالملكية نفسها.
5. إزالة Arbitrary DSN من Client API.
6. تصحيح Tenant Registry wildcard.
7. إيقاف Crypto fallback في Production.
8. رفض Distribution عند فشل Signature.
9. إزالة Webhook default secret وتجاوز التحقق.
10. إزالة السجلات التشغيلية من المستودع العام بعد تصنيفها.

**Gate:** اختبارات سلبية لانتحال الهوية، Cross-Tenant، API بدون Auth، DSN غير مصرح به، توقيع مزور، وTrace Session لشخص آخر.

### المرحلة 1 — Persistence & Schema SSOT

1. جرد كل الجداول التي يستخدمها الكود ومطابقتها مع Migrations.
2. إنشاء Migrations مرقمة للجداول المفقودة.
3. إغلاق Memory Fallback في Production.
4. جعل Execution Records دائمة.
5. إضافة Unique Constraints وForeign Keys وRLS.
6. فصل Demo/Seed Data عن Production Data.
7. تحويل Business Domain إلى Repository فعلي أو تصنيفه Prototype حتى يكتمل.

**Gate:** إعادة بناء Staging من Migrations فقط، مع اختبارات Tenant Isolation حقيقية.

### المرحلة 2 — ZTOE Core

1. تثبيت Contracts وSchemas للكيانات.
2. إنشاء WorkflowDefinition/Run/Node.
3. إنشاء Task/Attempt/Event.
4. تثبيت Version عند إنشاء Run.
5. إنشاء Transactional Task Claim باستخدام SKIP LOCKED.
6. Lease وHeartbeat وFencing Token.
7. Idempotency وExternal Outcome Reconciliation.
8. Worker API/Process أولي.

**Gate:** Workflow Task وAd-hoc Task يعملان من نفس Runtime، مع استعادة بعد قطع Worker دون تكرار أثر خارجي.

### المرحلة 3 — Unified Execution & Policy

1. ربط LangGraph كـ Adapter.
2. ربط Universal Agent كـ Agent Runtime.
3. توحيد Functions/Skills/Connectors عبر Execution Gateway.
4. ربط Policy وApproval وRevocation بكل Task Attempt.
5. توحيد Audit/Trace/Correlation IDs.

**Gate:** لا يوجد مسار تنفيذ يمكنه تجاوز ZTOE أو Policy Gateway.

### المرحلة 4 — Mother Core Consolidation

1. اعتماد Repository واحد للـ License/Entitlement/Artifact/CRL.
2. تثبيت Root Signing Keys.
3. Dual Signature Trust Chain.
4. توزيع/تحديث/إلغاء عبر أحداث موثوقة.
5. فصل Developer Entitlements عن Customer Deployment Authorization.
6. ربط Usage Metering وSettlement بمصدر بيانات دائم.

**Gate:** Artifact مزور أو منتهي أو ملغى لا يمكن نشره أو تشغيله.

### المرحلة 5 — Business Domain Production Slice

1. اختيار Pilot Domain واحد.
2. ربط Capability بعقد Data Scope وResult وPolicy.
3. ربط Customer Connection موثق.
4. Credential Broker فعلي.
5. تشغيل MTS/IR مع Read-only DB role.
6. Business Owner Approval للعمليات الحساسة.
7. Field Evidence حقيقي من Supabase Auth Server.

**Gate:** سيناريو عمل حقيقي من واجهة الأعمال حتى نظام العميل، بهوية وموافقة وبيانات حقيقية مصرح بها.

### المرحلة 6 — Sandbox / Agent Substrate R&D

بعد استقرار ZTOE:
- Container/VM isolation حقيقي.
- Network Egress Policy.
- Resource Limits enforced by host.
- Browser/API/Shell/Python backends.
- Human Takeover.
- دراسة Pi أو غيره كـ Adapter عند وجود مبرر، لا كاستبدال مسبق لـ LangGraph.

---

## 12. القرارات التنفيذية النهائية

| القرار | الحالة |
|---|---|
| عدم إعادة كتابة المشروع بالكامل | معتمد |
| الإبقاء على LangGraph | معتمد |
| الإبقاء على Capability Resolver وContracts | معتمد مع إغلاق فجوات الربط |
| الإبقاء على Agent Binding | معتمد مع إكمال Persistence/Idempotency |
| ZTOE هو مالك Task Lifecycle | هدف معماري ملزم |
| Agent Substrate | R&D فقط حالياً |
| Sandbox المحاكى | Prototype، ممنوع اعتباره Production |
| Mother Core الحالي | يحتاج Consolidation قبل الاعتماد كـ Root of Trust |
| Business Domain Supabase adapter الحالي | Prototype Map، ليس DB Adapter إنتاجياً |
| Production code changes | لا تبدأ قبل إغلاق P0 ومراجعة خط الأساس |
| Main branch | لا تُجرى عليه تغييرات مباشرة؛ تستخدم Branches وPRs |

---

## 13. قائمة الملفات المرجعية التي بني عليها التقييم

### Runtime / Execution
- src/app/api/zoon/route.ts
- src/core/types/state.ts
- src/core/execution/state-manager.ts
- src/core/swarm/graph.ts
- src/core/swarm/universal-agent.ts
- src/core/swarm/nodes/task-decomposer.ts
- src/core/swarm/execution/adaptive-executor.ts

### Agent Binding / Capability
- src/core/phase2/agent-runtime-adapter.ts
- src/core/phase2/agent-runtime-binding.ts
- src/core/phase2/supabase-binding-store.ts
- src/core/phase2/supabase-agent-registry.ts
- src/core/phase2/agent-runtime-revalidation.ts
- src/core/capability/capability-resolver.ts
- src/core/orchestration/workflow-validator.ts
- src/core/orchestration/swarm-validator.ts
- src/core/orchestration/persistent-draft-service.ts

### Security / API
- src/domains/developer-platform/trusted-actor-context.ts
- src/lib/auth/get-current-user.ts
- src/lib/supabase.ts
- src/core/security/real-crypto-engine.ts
- src/core/security/secret-vault-engine.ts
- src/core/security/credential-broker-service.ts
- src/core/safety/rate-limiter.ts
- src/app/api/admin/database/query/route.ts
- src/app/api/zoon/trace/stream/route.ts
- src/app/api/webhook/route.ts

### Business / Mother Core / Productization
- src/services/business-domain-service.ts
- src/services/business-domain-repository.ts
- src/services/supabase-business-domain-repository.ts
- src/app/api/business-domains/route.ts
- src/core/ir/ir-executor.ts
- src/core/database/adapters/postgres-adapter.ts
- src/core/mother-core/sovereign-distribution-service.ts
- src/core/mother-core/signed-entitlement-token-service.ts
- src/services/mother-core/mc-runtime-service.ts
- src/core/extension/sandbox-engine.ts
- src/core/extension/credential-broker.ts
- src/core/desktop/desktop-file-persistence.ts

### Documents / Tests
- docs/Zoon_OS_Ecosystem_Architecture_and_Constitutional_Contracts_Master_Spec.md
- docs/ZOON_DEVELOPER_EXPERIENCE_MASTER_UX_IA_V1.md
- docs/P0_PRODUCTION_READINESS_PLAN.md
- docs/P0_PRODUCTION_GO_NO_GO.md
- docs/P0_SECURITY_REGRESSION_MATRIX.md
- docs/P0_TENANT_RLS_MATRIX.md
- src/tests/phase7-p0/p0-tenant-identity-rls-matrix.test.ts
- src/tests/phase7-p0/p0-tenant-security-regression.test.ts
- src/tests/phase7-p0/p0-10b-real-customer-field-runtime.test.ts
- src/tests/phase5/real-supabase-c21-acceptance.test.ts
- src/tests/phase5-c22/real-supabase-c22-acceptance.test.ts

---

## 14. الخلاصة

الهدف ليس أن نجعل شجرة الملفات أجمل فقط. الهدف هو تحويل Zoon من عدة أنظمة فرعية متجاورة إلى منصة واحدة لها:
- Root of Trust واحد.
- هوية وTenant/Project Context لا يمكن تزويرهما.
- Registry وCapability Contracts موحدة.
- Policy وApproval لا يمكن تجاوزهما.
- ZTOE واحد يملك دورة حياة التنفيذ.
- Persistence دائمة قابلة لإعادة البناء.
- Workers وRecovery وIdempotency.
- Adapters متعددة، مع إبقاء LangGraph محركاً لا سلطة تشغيل عليا.
- Developer Plane وBusiness Domain Plane منفصلان في الملكية، ومتصلان في التوزيع والتنفيذ.
- Evidence حقيقية لا تخلط بين Mock وSimulation وLive Customer Execution.

**الحكم النهائي:** لا تبدأ بإضافة Agent Substrate أو Desktop Features أو المزيد من Builders. ابدأ بإغلاق P0 Security، ثم Persistence/Schema SSOT، ثم ZTOE. هذا هو أقصر مسار يحافظ على ما بنيته ويقرب المشروع من هدفه الأساسي دون إعادة كتابة عشوائية.
