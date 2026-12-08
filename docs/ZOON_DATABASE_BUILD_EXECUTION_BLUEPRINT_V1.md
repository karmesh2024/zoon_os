# ZOON — مخطط بناء قاعدة البيانات والتنفيذ المرحلي v1

**الحالة:** خط أساس للتنفيذ المرحلي — لا يمثل اعتماداً لتطبيق migrations جديدة  
**الفرع:** security/track-a-zoon-independent-identity-2026-12-04  
**تاريخ المراجعة:** 2026-12-08  
**الغرض:** جعل قاعدة البيانات انعكاساً لمعمارية التشغيل والمنتج، لا امتداداً تلقائياً لجداول Remony أو النماذج التجريبية القديمة.

## 1. القرار المعماري الحاكم

قاعدة ZOON هي قاعدة PostgreSQL مستقلة واحدة في البداية، مقسمة إلى schemas حسب ملكية المجال ومسؤولياته. لا ننشئ قاعدة منفصلة لكل عميل في المرحلة الأولى، ولا نخلط بيانات ZOON بقاعدة Remony، ولا نستخدم Neon كقاعدة تشغيل؛ Neon وOracle وOdoo وSAP وغيرها أنظمة خارجية نتصل بها عبر Connect.

**نصمم أفضل نموذج منطقي أولاً، ثم نعيد استخدام الموجود فقط إذا اجتاز اختبار الملاءمة.** كل كيان أو جدول سابق يحصل على قرار واضح:

- **PRESERVE:** مفهوم أو تنفيذ صحيح ويمكن الاحتفاظ به.
- **ADAPT:** الفكرة صالحة لكن تحتاج تغييراً في العقد أو العلاقات أو الصلاحيات.
- **REBUILD:** النموذج الحالي لا يحقق متطلبات التشغيل أو الأمان أو دورة الحياة.
- **RETIRE:** نموذج تجريبي أو مكرر أو لا مكان له في المعمارية المستهدفة.

وجود جدول أو واجهة قديمة لا يفرض إعادة استخدامها. ووجود schema لا يعني أن المجال مكتمل أو أن جداول التشغيل قد أُنشئت.

## 2. الحالة الفعلية التي تمت مطابقتها

تمت مراجعة حالة مشروع ZOON المستقل مباشرة في 2026-12-08:

| العنصر | الحالة المتحققة |
|---|---|
| المشروع | zoon-os — مستقل عن Remony |
| Project ref | jhnubdncxzvgiuoteawd |
| المنطقة | eu-central-1 |
| PostgreSQL | الإصدار الرئيسي 17 |
| حالة المشروع | ACTIVE_HEALTHY |
| migrations المسجلة | 001 إلى 005 فقط |
| جداول ZOON داخل schemas الخاصة | 19 في identity + جدول واحد في internal |
| schemas المجال الأخرى | موجودة كحاويات منطقية، لكن لا توجد بها جداول مجال بعد |
| Migration 006 | ملف مقترح في Git؛ غير مسجل كتطبيق على قاعدة البيانات |
| قاعدة Remony | لم تُعدّل ضمن هذا المسار |
| Neon | اختبار اتصال خارجي فقط |

### 2.1 ما تم بناؤه ويجب الحفاظ عليه

تم إنشاء schemas التالية: identity, platform, developer, connect, customer, chat, execution, memory, governance, billing, internal.

توجد حالياً 19 identity tables تشمل المستخدمين والملفات الشخصية وربط Auth والـOrganizations والـMemberships والـProjects والـTenants والـService Principals والأدوار والصلاحيات ودعوات المؤسسات، إضافة إلى internal.platform_owner_bootstrap_events.

الـmigrations المسجلة فعلياً:
1. 20261207103648_001_identity_organization_foundation
2. 20261207103659_002_internal_schema_default_privileges
3. 20261207104019_003_platform_authority_and_secure_invitations
4. 20261207104047_004_seed_platform_roles_and_permissions
5. 20261207104458_005_first_platform_owner_bootstrap

تم تنفيذ Bootstrap لأول Platform Owner مرة واحدة. **يحظر إعادة تشغيله**. كما أن Migration 006 ليست مطبقة ولا ينبغي التعامل معها كأنها runtime credential جاهز؛ فهي تنشئ مجموعة قراءة NOLOGIN فقط ولا تنشئ هوية اتصال مستقلة أو تضبط سر الاتصال.

### 2.2 تصحيح تضارب الوثائق

بعض الوثائق الأقدم، ومنها D76 وD71، تحتوي على حالات تاريخية تقول إن B0 مفتوح أو أن مشروع ZOON المستقل لم يُنشأ. هذه العبارات لم تعد تصف الحالة الحالية؛ وثيقة B0 closure وحالة Supabase الحية تثبتان إنشاء المشروع وإغلاق B0 كإذن للبناء المنضبط، لا كشهادة جاهزية إنتاجية.

تُقرأ هذه الوثيقة مع D76 وD71 وD70 وI39A، لكنها المرجع الأحدث لترتيب بناء قاعدة البيانات وحالتها الحالية. لا تُحذف السجلات التاريخية؛ تُحدّث حالة المهام عند تنفيذها.

## 3. قواعد تصميم البيانات والعلاقات

1. **مصدر حقيقة واحد لكل مجال:** لا نكرر هوية المستخدم في Developer وCustomer، ولا نجعل نسخة من سجل ERP داخل ZOON هي المصدر الأصلي.
2. **فصل الهوية عن العضوية والسياق:** Auth يثبت تسجيل الدخول؛ identity.users هو المعرف الداخلي؛ Membership وProject Membership وTenant Membership تحدد الانتماء؛ Delegation وPolicy تحددان ما يمكن فعله.
3. **الإنسان والموظف الرقمي ليسا النوع نفسه:** المستخدم البشري يملك Auth identity. الموظف الرقمي هو منتج/إصدار مثبت ثم Deployment داخل مؤسسة العميل، ويعمل بهوية workload مفوضة.
4. **الفصل بين المنتج والإصدار والتثبيت:** Product هو الهوية التجارية، Release إصدار immutable بمكونات واعتماديات مثبتة، Installation تثبيت محدد لدى عميل بإعداداته وصلاحياته.
5. **الفصل بين capability وassignment وconnector grant:** امتلاك المؤسسة اتصالاً تقنياً لا يعني السماح بعملية تجارية؛ وتعيين Digital Employee لا يمنح المطور صلاحية على بيانات العميل.
6. **الفصل بين تعريف سير العمل وتشغيله:** Definition/Version لا يساوي Run، والـRun لا يساوي Task، والـTask لا يساوي Attempt أو Lease.
7. **الذاكرة ليست سجلاً تشغيلياً ولا دليلاً ولا صلاحية:** Memory وKnowledge وExecution State وEvidence وAudit لها نماذج وسياسات مختلفة.
8. **المفاتيح المركبة والعلاقات المقيدة:** كل علاقة تربط سجلات Organization/Tenant/Project يجب أن تمنع ربط سجل من مؤسسة بسجل تابع لمؤسسة أخرى. لا نكتفي بـUUID منفرد حين يلزم إثبات تطابق المالك.
9. **التفويض لا يستنتج من العلاقات التجارية:** Publisher لا يصبح عضواً في Customer Tenant لمجرد أنه أنشأ المنتج أو ركّبه. دعم الناشر يحتاج Delegation مستقلة ومحددة المدة والغرض.
10. **الخادم هو صاحب قرار الصلاحية:** لا نقبل user_id أو organization_id أو tenant_id أو department_id أو role_id أو owner_id من العميل باعتبارها إثبات صلاحية.
11. **لا خدمة عامة بصلاحية service_role:** أي وصول privileged يجب أن يكون عبر repository محدد، scope موثوق، grants ضيقة، واختبارات منع العبور.
12. **التوسع بالقياس:** لا نضيف Vector DB أو Graph DB أو microservices أو قاعدة لكل عميل قبل إثبات الحاجة والعبء والتكلفة ومتطلبات الإقامة.

## 4. خريطة ملكية البيانات ومصدر الحقيقة

| المجال | المالك المعماري | ما يخزنه ZOON | ما لا يصبح ملكاً لـZOON |
|---|---|---|---|
| Identity | ZOON Platform | Auth mapping، المستخدمون، المؤسسات، العضويات، المشاريع، الأدوار | حسابات ERP أو هوية موظف العميل في نظامه الأصلي |
| Platform / Mother Core | ZOON Platform | الثقة، الشهادات، النشر، الكتالوج، التراخيص والحوكمة العامة | بيانات تشغيل العميل |
| Developer | Developer Organization / Freelancer | مكونات وقدرات وتعريفات ووثائق ومشاريع وإصدارات المطور | أسرار العميل أو بياناته التشغيلية |
| Customer / Business Domain | Customer Organization / Tenant | الهيكل الإداري، الأقسام، التعيينات، تثبيت الموظفين الرقميين والسياسات المحلية | قاعدة ERP/CRM/HR الأصلية |
| Connect | ZOON Runtime + Customer approval | تعريفات الموصلات، نسخها، التثبيتات، مراجع الأسرار، الاتصالات والمنح | كلمة مرور أو DSN مكشوفة لواجهة المستخدم |
| Execution | ZOON Runtime | Runs/Tasks/Attempts/Leases/Events/Outbox/Evidence | ادعاء أن عملية خارجية نجحت دون تأكيد من النظام الخارجي |
| Governance | سلطة المجال بحسب النطاق | السياسات، قرارات التقييم، الموافقات، التفويض والتدقيق | تحويل الذاكرة أو موافقة UI إلى صلاحية |
| Chat | المستخدم/المؤسسة ضمن السياسة | المحادثات والرسائل والارتباطات بالتشغيل | سجل شامل بلا مدة احتفاظ أو نطاق |
| Memory | مالك البيانات الأصلي | الذاكرة المسموح بها، المصدر، النطاق، الصلاحية، دورة الحياة والفهرسة المشتقة | حقيقة مرجعية بديلة أو تدريب عام تلقائي |
| Billing | ZOON Platform + الأطراف المتعاقدة | الاشتراكات، الاستحقاقات، الاستخدام والفواتير | منح صلاحية تشغيل لمجرد وجود فاتورة |

## 5. ترتيب بناء قاعدة البيانات حسب الاعتماديات

هذا هو الترتيب التنفيذي المقترح. لا ننشئ جميع الجداول مرة واحدة؛ كل موجة تخرج بحزمة migration صغيرة، ومخطط علاقات، واختبارات عزل، ثم ننتقل إلى التالية.

### W0 — تثبيت الأساس الموجود: Identity & Authority

**الحالة:** الجداول الأساسية موجودة؛ استكمال runtime والتدقيق مطلوب.

يشمل:
- التحقق من توافق جداول identity مع عقود Freelancer وDeveloper Enterprise وCustomer Organization وPlatform Staff.
- استكمال العضويات والأدوار والسياقات الموثوقة دون إنشاء Auth pools منفصلة.
- ربط هوية workload والـservice principal بالـorganization/tenant/project وفق حدود التفويض.
- مراجعة دور القراءة المقيد في Migration 006 وربطه بخطة سر منفصل وموفر اتصال؛ لا يُطبّق تلقائياً.
- تنفيذ Trusted ExecutionContext وMembership/Permission repositories واختبارات منع العبور.

**بوابة الخروج:** مستخدمان ومؤسستان ومشروعان وTenantان تجريبياً، مع إثبات رفض كل محاولة وصول متقاطعة، ووجود مسار موثوق لاستخراج السياق.

### W1 — Developer Engineering & Platform Registry

**الأولوية التالية بعد تثبيت B3 Identity.**

الهدف هو تأسيس مصنع القدرات والمنتج التجاري:
- Developer organization/workspace/project ownership.
- Canonical component registry: Agent, Skill, Tool, Handler, Workflow, Swarm وغيرها بعقود موحدة.
- Capability definition ونسخها وعلاقاتها بالمكونات.
- Product identity للـDigital Employee.
- Immutable Product Release مع dependency lock، hashes، provenance وsignature/certification state.
- Publisher ownership، certification، registry/listing، release channels.
- عدم ربط بيانات العميل أو credentials بتعريف Agent أو Skill أو Tool.

**العلاقات الجوهرية:** Developer Organization → Project → Components/Capabilities → Digital Employee Product → Release → Pinned Dependencies.  
الـCapability قابلة لإعادة الاستخدام في أكثر من Digital Employee؛ لا ننسخ تعريفها داخل كل منتج.

**بوابة الخروج:** إنشاء منتج موظف رقمي، إصدار immutable، فحص الاعتماديات، وتسجيل ناشره ومصدر كل مكون، دون صلاحية وصول إلى Customer data.

### W2 — Commercial Entitlement & Installation

**الهدف:** تحويل Release المنشور إلى منتج يمكن للعميل قبوله وتثبيته.

يشمل:
- Marketplace listing/offer كواجهة تجارية لا كمصدر صلاحيات.
- Subscription/Entitlement/License records مستقلة.
- Customer acceptance لسجل Product + Release digest + الشروط.
- Installation record مرتبط بـTenant وRelease محدد.
- Installation configuration ونسخة policy/config.
- Product upgrade proposal وقبول العميل؛ لا تتغير النسخة المثبتة تلقائياً.
- Revocation/suspension/offboarding وسجل الحالة.

**قاعدة:** Customer Acceptance وSubscription وTenant Membership وConnector Grant وCapability Assignment قرارات مستقلة.

### W3 — Connect & Credential Boundary

**الهدف:** إنشاء طبقة اتصال حقيقية وآمنة بالأنظمة الخارجية.

يشمل:
- Connector Definition وConnector Version.
- Connector Installation داخل نطاق العميل.
- Customer System Connection منفصلة عن Developer Test Connection.
- Credential Reference يشير إلى Secret Broker؛ لا يخزن السر في صف قابل للقراءة العادية.
- Connector Workload Identity.
- Grants محددة بالعمليات والموارد والجمهور والمدة والقيود.
- Grant proposal/diff/approval/revocation/expiry.
- Typed Operations بدلاً من SQL حر من Business Domain.
- Gateway يطبق allowlist وegress/SSRF controls والحدود الزمنية والتسجيل.

**بوابة الخروج:** Connector واحد حقيقي read-only، بمنح عميل محددة، مع إثبات الرفض خارج العملية/المورد الممنوح وسحب المنحة.

### W4 — Customer Organization & Business Domain

**الهدف:** تمثيل الشركة وأقسامها وقوتها العاملة الرقمية والبشرية دون خلطها بعضويات الناشر.

ملكية Tenant تعود إلى Customer Organization. ارتباط الناشر أو Integrator بالعميل يسجل في علاقة Provider مستقلة ومتعددة المزودين؛ لا يثبت الملكية ولا يمنح الوصول. راجع TEN-OWN-01 في وثيقة ZOON_TENANT_OWNERSHIP_AND_PROVIDER_RELATIONSHIP_DECISION_V1.md.

يشمل:
- Customer organization / tenant lifecycle.
- Business units/departments والهيكل الهرمي.
- Human workforce membership والوظائف/المسؤوليات.
- Digital Employee Installation instance.
- Department assignment وbusiness capability assignment.
- Department Orchestrator (بشري أو رقمي) وعلاقته بإدارة المؤسسة.
- Enterprise Orchestrator ككيان مملوك للعميل.
- Delegation bounded بالجهة والقسم والموارد والغرض والمدة والميزانية والعمليات.
- Request inbox وbusiness process state عند الحاجة.

**قرار مهم:** رئيس القسم الرقمي ليس Platform Admin ولا Super Agent. صلاحياته ناتجة عن تعيينه وسياسات المؤسسة والتفويض الممنوح له. يمكن أن يجمع نتائج الموظفين الرقميين ويوزع المهام داخل نطاقه فقط.

### W5 — Governance, Approval & Audit

يبدأ الحد الأدنى الضروري قبل تمكين أي side effect، ويكتمل بالتوازي مع W2–W4:
- Policy definitions/versions/evaluation records.
- Approval requests وقرارات مستقلة مع actor/approver وMFA/dual-control عند الحاجة.
- Delegation grants وقيودها وإلغاؤها.
- Append-only audit events.
- Outbox للأحداث التي يجب نشرها بعد نجاح المعاملة.
- فصل Audit عن Execution Trace وعن Evidence.

لا يجوز لواجهة المستخدم أو Agent أن يعلن الموافقة أو النجاح. الموافقة قرار خادمي موثق، والتدقيق لا يعتمد على سجل الذاكرة.

### W6 — Chat & Interaction

يشمل:
- Conversations وMessages وParticipants.
- Conversation ownership/scope/retention.
- Links إلى request/run/task/installations دون نسخ حالة التنفيذ داخل الرسائل.
- Approval preview مرتبط بطلب محدد ونسخة خطة/أفعال محددة.
- Durable event/status feed مصدره Execution، لا client-authored state.
- دعم Developer Chat وBusiness Chat مع فصل نطاقات البيانات والسياسات.

### W7 — Execution & Orchestration

يشمل:
- Workflow Definition/Version/Run/Node.
- Task/Task Assignment/Attempt.
- Queue/Lease/Heartbeat/Fencing/Idempotency.
- Worker/Agent workload identity.
- Execution Events وRun checkpoints.
- Outbox/inbox/reconciliation/dead-letter.
- Tool invocation وConnector operation records.
- Execution Evidence منفصل عن Trace وAudit.
- Pinning لإصدار Workflow وDigital Employee Release والاعتماديات أثناء التشغيل.
- تمييز Worker disconnect عن استمرار العملية الخارجية أو كون نتيجتها UNKNOWN.

**قاعدة:** LangGraph ينظم state transitions، لكنه لا يمثل وحده مصدر الحقيقة الدائم ولا يقرر الصلاحيات.

### W8 — Memory & Knowledge

تُنفذ بعد تثبيت الملكية والنطاق والهوية والتشغيل والحوكمة، مع تصميمها من الآن حتى لا تعيق المراحل السابقة.

- Memory Access Layer server-side إلزامي.
- فصل Conversation Memory وUser Preference وAgent Procedural وBusiness Knowledge وOperational Observation وEpisodic Execution وPlatform Knowledge.
- Memory metadata/provenance/lifecycle/correction/conflict/deletion lineage.
- Knowledge documents/chunks/sources في حدود ملكية المجال.
- Embeddings وGraph projections مشتقة وقابلة لإعادة البناء، وليست مصدر حقيقة أو سلطة.
- تطبيق scope filter قبل vector similarity.
- لا تنتقل ذاكرة عميل إلى مطور أو عميل آخر.
- أي استخدام لتدريب عام أو مشاركة بين العملاء يتطلب موافقة مستقلة وصريحة ومحددة الغرض؛ الافتراضي عدم الاستخدام.

**ملاحظة:** لا ننشئ جدولاً عاماً واحداً يخلط الرسائل وحالة المهام والوثائق والذاكرة. لكل نوع lifecycle ومصدر حقيقة وسياسة حذف مختلفة.

### W9 — Billing, Observability, Desktop & Operations

يشمل:
- Metering/Usage ledger وpricing/subscription reconciliation.
- Trace correlation من الطلب حتى connector result.
- Metrics/alerts/retention.
- Backup/restore وkey lifecycle وdisaster recovery.
- Desktop device identity وfleet/version/update/rollback.
- Offline cache/intents فقط بعد إثبات التحقق وإعادة التفويض عند الاتصال.
- لا نقرر Tauri/Electron أو customer-hosted runtime نهائياً قبل قياس الحاجة.

## 6. خريطة العلاقات التشغيلية من البداية إلى النهاية

Human User
→ Identity + Membership + Project/Tenant Context
→ Business Request / Developer Build Request
→ Capability Resolution
→ Digital Employee Product
→ Immutable Release + Dependency Lock + Certification
→ Customer Acceptance + Entitlement
→ Installation pinned to Release
→ Department Assignment + Business Capability Assignment
→ Connector Grant + Credential Reference
→ Trusted Execution Context
→ Governance Precheck + Exact Approval
→ Enterprise / Department Orchestrator
→ Workflow / Swarm / Task / Tool
→ Connector Gateway
→ External Customer System
→ Result Reconciliation + Evidence + Trace + Audit
→ Authorized Memory/Knowledge Update
→ Metering / Billing

كل سهم يمثل علاقة أو انتقال حالة يجب أن يكون له contract واضح، ومرجع FK أو ID موثوق، وصلاحية، وحدث/أثر تدقيقي عند الحاجة. لا يعني ذلك أن كل خطوة جدول منفصل؛ قد تتوزع الكيانات على جداول مترابطة أو أحداث حسب طبيعتها.

## 7. استراتيجية الجداول: ما الذي نبنيه وما الذي لا نبنيه

### 7.1 مبادئ Physical Design

- UUIDs أو مفاتيح opaque ثابتة للكيانات العابرة للمجالات؛ مع unique constraints للمفاتيح التجارية ضمن نطاق المالك.
- Composite foreign keys حيث يلزم فرض تطابق organization_id وtenant_id وproject_id بين الطرفين.
- جداول lifecycle تحتوي status + version/CAS + timestamps + reason/reference؛ لا نستخدم Boolean واحداً لتمثيل دورة حياة مركبة.
- Unique idempotency constraints للعمليات القابلة لإعادة المحاولة.
- فهارس على مفاتيح scope وحالات الطوابير ومواعيد انتهاء grants/leases، بعد مراجعة الاستعلامات المتوقعة.
- JSONB للامتدادات المرنة فقط؛ ليس بديلاً عن أعمدة الملكية والعلاقات والحالة والقيود.
- لا نستخدم cascade delete عشوائياً للكيانات التجارية أو التدقيقية؛ نحدد soft-delete/tombstone/retention وفق المجال.
- كل جدول يمر بمراجعة grants وRLS وindexes وconstraints وnegative tests قبل اعتباره جاهزاً.
- الجداول الداخلية لا تُكشف تلقائياً عبر Supabase Data API.
- لا نضيف Prisma migrations بالتوازي مع SQL migrations؛ SQL هو مصدر تاريخ المخطط، ويمكن استخدام Prisma بصورة انتقائية بعد توحيد المصدر.

### 7.2 ما لا نفعله

- لا ننسخ جداول Remony ولا نفترض وجود بيانات عملاء أو مستخدمين حقيقيين في النظام القديم.
- لا ننقل بيانات الذاكرة التجريبية القديمة؛ لا توجد خطة ترحيل بيانات حالية. نعيد تقييم المفاهيم والكود فقط.
- لا ننشئ كل جداول الذاكرة قبل تعريف owner/scope والسياسات.
- لا نخزن customer ERP rows كنسخة دائمة شاملة داخل ZOON.
- لا نربط Developer Connection بـCustomer Connection.
- لا نضع الأسرار في Agent/Skill/Tool/Product أو في جداول configuration مكشوفة.
- لا نعطي Agent أو Department Orchestrator صلاحية عامة بمجرد ارتباطه بقسم أو منتج.
- لا ننشئ vector/graph infrastructure أو database per tenant دون قياس.

## 8. آلية بناء كل Migration

كل موجة تتبع دورة إلزامية:

1. **Domain contract:** تعريف الكيانات والمالك والحدود ودورة الحياة وسيناريوهات الاستخدام.
2. **Relationship model:** ERD منطقي، cardinality، composite FK، uniqueness، delete behavior.
3. **Existing-code reconciliation:** مراجعة الكود والواجهات والـAPI والجداول القديمة، وتصنيف PRESERVE/ADAPT/REBUILD/RETIRE.
4. **Threat/access model:** principal، scope، purpose، grants، RLS، privileged paths، data classification.
5. **Migration draft:** SQL versioned في Git، لا يُطبق على البيئة الحية.
6. **Static review:** syntax، dependency order، lock impact، indexes، rollback/forward-repair، Supabase advisor considerations.
7. **Tests:** migration application in isolated test DB، positive and negative authorization tests، FK/constraint/idempotency tests.
8. **Approval gate:** اعتماد الحزمة قبل تطبيقها على مشروع ZOON الحي.
9. **Apply & verify:** تطبيقها فقط بعد الموافقة، ثم فحص migration history والجداول والقيود وRLS/grants/advisors.
10. **Runtime integration:** repository/API/service/UI wiring، ثم end-to-end traceability.
11. **Closeout:** SHA، migration version، test evidence، الملفات المتغيرة، الأثر على الواجهة، المتبقي والبدائل.

لا نعتبر ملف SQL في Git دليلاً على تطبيقه، ولا نعتبر وجود الجدول دليلاً على أن API أو UI متصل به.

## 9. سجل الأولويات والمهام

| Task | الأولوية | النطاق | الحالة عند إعداد الوثيقة | شرط الإغلاق |
|---|---|---|---|---|
| DB-PLAN-01 | P0 | توحيد حالة B0/B1/B2 ومراجع الوثائق | DOCUMENTED | لا توجد حالات تاريخية متعارضة في المرجع التنفيذي |
| DB-PLAN-02 | P0 | مطابقة Identity schema الحية مع العقود والاختبارات | IN PROGRESS | جدول/عمود/FK/RLS/grant مقابل كل عقد |
| DB-PLAN-03 | P0 | Trusted identity/context runtime + membership isolation | OPEN | B3 vertical slice واختبارات cross-scope |
| DB-PLAN-04 | P0 | Developer component/capability/product/release schema | PLANNED | ERD + migration draft + dependency tests |
| DB-PLAN-05 | P0 | Governance minimum + audit/outbox foundations | PLANNED | approval/audit transaction contract |
| DB-PLAN-06 | P0 | Connect typed definitions/installations/grants | PLANNED | read-only customer connector slice |
| DB-PLAN-07 | P0 | Customer org/departments/digital employee installations | PLANNED | customer tenant + department delegation tests |
| DB-PLAN-08 | P1 | Chat durable conversations | PLANNED | ownership, retention, run linkage |
| DB-PLAN-09 | P0 | Execution durable lifecycle | PLANNED | queue/lease/retry/reconciliation/evidence tests |
| DB-PLAN-10 | P0 | Memory & Knowledge canonical persistence | DOCUMENTED / implementation OPEN | MAL + provenance + tenant isolation + lifecycle |
| DB-PLAN-11 | P1 | Billing/usage/entitlements | PLANNED | immutable ledger and entitlement checks |
| DB-PLAN-12 | P1 | Desktop fleet/offline/backup/DR | PLANNED | device trust, recovery and restore evidence |
| DB-PLAN-13 | P0 | Screen/API/Service/Table/Permission/Test traceability | OPEN | all delivered screens/actions mapped |

**المسار النشط المقترح:** DB-PLAN-02 ثم DB-PLAN-03.  
**التحضير بالتوازي دون تطبيق:** DB-PLAN-04 وDB-PLAN-05 وDB-PLAN-06 logical design.  
**لا يبدأ:** customer-data ingestion أو memory production writes أو connector write operations قبل بوابات الهوية والحوكمة والاتصال.

## 10. معايير قبول القاعدة كمنصة تشغيل

لا نعلن قاعدة البيانات جاهزة لمجرد اكتمال الجداول. يجب أن تثبت:

- فصل Freelancer عن Developer Enterprise في السياسات والملكية دون تكرار Auth.
- فصل الناشر عن العميل وعن موظفي العميل.
- عزل مؤسستين وTenantين وقسمين ومشروعين واختبار منع العبور.
- تثبيت Digital Employee على Release محدد وعدم تغييره بتحديث الناشر.
- فصل assignment التجاري عن connector grant التقني.
- تفويض Department Orchestrator بحدود القسم والمؤسسة.
- تنفيذ Workflow/Task durable مع retry وlease وidempotency ونتيجة UNKNOWN عند الحاجة.
- عدم ادعاء نجاح عملية خارجية دون reconciliation/evidence.
- Memory retrieval بعد authorization/scope filter فقط.
- سجل Audit وEvidence وTrace مستقل وظيفياً.
- retention/deletion/restore لا تعيد بيانات محذوفة إلى الفهارس.
- كل شاشة وإجراء مرتبط بAPI/service/repository/table/permission/test.

## 11. ما لم يتم تنفيذه بهذه الوثيقة

هذه الوثيقة توحّد التصميم وترتيب البناء فقط. لم تنشئ أو تعدّل أي جدول، ولم تطبق Migration 006 أو أي Migration جديدة، ولم تغير مفاتيح أو إعدادات Supabase، ولم تعدّل Remony أو Neon، ولم تغير كود التطبيق أو الواجهات. تطبيق أي DDL على مشروع ZOON الحي يحتاج مراجعة واعتماداً صريحاً منفصلاً.

## 12. المراجع الحاكمة

- docs/ZOON_B0_ARCHITECTURE_AND_DATABASE_READINESS_CLOSURE.md
- docs/ZOON_TRACK_A15_D76_MASTER_EXECUTION_PORTFOLIO_AND_DATABASE_ROADMAP.md
- docs/ZOON_TRACK_A15_D71_CENTRAL_MEMORY_ARCHITECTURE_AND_LIFECYCLE.md
- docs/ZOON_TRACK_A15_D73_ENTERPRISE_RUNTIME_ARCHITECTURE.md
- docs/ZOON_TRACK_A15_D74_CUSTOMER_INTEGRATION_AND_DELEGATED_OPERATIONS_ARCHITECTURE.md
- docs/ZOON_TRACK_A15_I39A_PHYSICAL_SCHEMA_REVIEW_AND_B2_MINIMUM_SLICE.md
- docs/ZOON_TENANT_OWNERSHIP_AND_PROVIDER_RELATIONSHIP_DECISION_V1.md
- docs/ZOON_IDENTITY_SCHEMA_RECONCILIATION_AND_NEXT_MIGRATION_PLAN.md
- docs/ZOON_SUPABASE_CREDENTIAL_BOUNDARY_AND_MIGRATION_PLAN.md


## 12. Developer artifact schema baseline — 2026-12-08

The first Developer schema design is now recorded in:
docs/ZOON_DEVELOPER_ARTIFACT_AND_DIGITAL_EMPLOYEE_SCHEMA_V1.md

It defines:
- stable Developer-owned Artifact identity;
- immutable Artifact Releases with canonical manifest, digest, signature and provenance;
- typed Component, Capability and Digital Employee release specifications;
- exact dependency locks by release ID and digest;
- ZOON-owned Certification Cases/Decisions and Registry Listings;
- separate Customer acceptance, entitlement, installation and Connector grants.

This is a design baseline, not an applied schema. It must not be implemented before the trusted Identity Runtime/B3 ownership and membership boundary is operationally verified. The existing codebase is reviewed for reusable patterns, but does not constrain the target schema.

## 13. Current immediate execution sequence

1. **AUTH-02A:** complete ZOON-only cookie-backed SSR adapters. Current blocker: @supabase/ssr is absent from both package.json and package-lock.json on the branch; install and lockfile generation require a package-manager environment. Generic Supabase adapters remain Remony-bound and must not be reused.
2. **B3-IDENTITY:** complete organization/project/tenant membership resolution, trusted context factory, and scoped repository access. Do not use service_role as authorization. Review migration 006 and its dedicated runtime credential before applying it.
3. **DEV-DB-01:** logical schema and DDL review draft are now documented in docs/ZOON_DEV_DB_01_ARTIFACT_IDENTITY_RELEASE_DDL_DESIGN_V1.md. Before migration creation, resolve signing-key custody, private immutable package storage, and dedicated Developer runtime principal/RLS actor context.
4. **DEV-DB-02/03:** add typed release specs, capability bindings and immutable dependency lock.
5. **DEV-DB-04/05:** add certification and registry only after platform authority/audit contracts.
6. **CUST-DB-01:** add customer acceptance and pinned installation after tenant ownership and provider relationship are enforced.
7. **CONNECT-DB-01:** customer connections and grants remain separate from publisher requirements and installations.

The database is designed in the background in dependency order. Physical migrations are prepared only after the owning domain contract and authorization prerequisites are closed; applying them to the live Supabase project remains a separate explicit approval.

## 14. Current status language

- Independent ZOON PostgreSQL project: CREATED and ACTIVE.
- Identity/Internal foundation migrations 001–005: APPLIED and verified.
- Identity Runtime: PARTIAL; not production-ready.
- ZOON SSR adapter: OPEN / BLOCKED on package manager install and lockfile.
- Developer Artifact/Release model: DESIGN RECORDED; DEV-DB-01 DDL review draft prepared; no tables yet.
- DEV-DB-01 migration: NOT CREATED/APPLIED. The draft deliberately revokes browser and service_role table access and leaves RLS default-deny until a dedicated runtime principal is designed.
- Customer / Connect / Execution / Memory schemas: DESIGN or backlog according to their domain documents; no claim of physical implementation.


## 15. DEV-DB-01 physical design checkpoint — 2026-12-08

The first Developer schema slice has moved from a logical ERD to a detailed DDL review proposal:
- developer.artifacts: stable org-owned identity, optional origin_project_id as provenance, kind, slug and lifecycle.
- developer.artifact_releases: immutable SemVer release, canonical manifest, SHA-256 manifest/package digests, private package storage key and Ed25519 signature metadata.
- Composite FK binds developer artifact ownership to identity.organizations(id, organization_type) and restricts owners to FREELANCER or DEVELOPER_COMPANY.
- Composite FK binds optional origin project to the same organization.
- Release FK binds the artifact kind; unique artifact/version and artifact/release_sequence constraints.
- RLS enabled; browser roles and service_role explicitly denied table privileges in the proposal; no runtime policies/grants are guessed.
- Proposed append-only trigger rejects release UPDATE/DELETE.

Reference: docs/ZOON_DEV_DB_01_ARTIFACT_IDENTITY_RELEASE_DDL_DESIGN_V1.md.

Open blockers before migration:
1. Signing-key custody, public-key trust registry, rotation and revocation.
2. Private immutable package storage contract.
3. Dedicated server-only Developer runtime principal and membership-bound RLS actor context.
4. Review and negative tests; explicit approval before applying any migration.

This checkpoint is design-only. No SQL was applied and no live database permissions or data were changed.


## 16. Release integrity policy checkpoint — 2026-12-08

The trust semantics for Developer releases are now explicit in docs/ZOON_RELEASE_SIGNING_AND_PACKAGE_STORAGE_POLICY_V1.md:
- ZOON Publisher Attestation signature proves the exact release package/manifest passed through the trusted publisher pipeline; it is not Mother Core certification.
- Mother Core certification is a separate platform decision over the exact release ID/digest.
- Customer acceptance is a separate customer-owned decision over the exact certified release and installation.
- Development signer uses a server-only environment-secret adapter; production can move to KMS/HSM behind a provider-neutral signer interface.
- Package bytes target a private bucket in the independent ZOON Supabase project, content-addressed, create-only and digest-verified.

No signing key or bucket has been created. No migration or storage policy has been applied. The remaining critical DEV-DB-01 security blocker is the dedicated Developer runtime principal and membership-bound RLS actor-context design.


## 17. Developer runtime isolation design checkpoint — 2026-12-08

The Developer runtime database access and RLS proposal is documented in docs/ZOON_DEVELOPER_RUNTIME_DB_ACCESS_AND_RLS_DESIGN_V1.md. Key decisions:
- Do not use service_role as Developer runtime authorization; the DEV-DB-01 draft revokes its table privileges.
- Keep the proposed identity_reader role narrow and separate from a new NOLOGIN developer_runtime group role.
- Prefer separate server-only database credentials for identity resolution and Developer repository access.
- Resolve the canonical user and active organization/project on the server; bind them to transaction-local settings through fixed repository transactions.
- RLS helper predicates re-check organization membership, project membership, organization/project status and exact permission.
- Artifact owner remains the Developer Organization; visibility_scope distinguishes ORGANIZATION from PROJECT. Project-private artifacts require active project membership and are not implicitly shared across projects.

This is a design only. Roles, permissions, SECURITY DEFINER helpers, policies, login credentials and secrets have not been created. The runtime boundary must be implemented and negatively tested before Developer APIs are enabled.


## 18. Developer authorization model checkpoint — 2026-12-08

Developer role and permission definitions are now documented in docs/ZOON_DEVELOPER_ORGANIZATION_ROLES_AND_PERMISSION_MATRIX_V1.md:
- Freelancer: explicit organization membership + FREELANCER_OWNER role.
- Developer Enterprise: DEVELOPER_OWNER, DEVELOPER_ADMIN, PROJECT_ADMIN, DEVELOPER_ENGINEER, DEVELOPER_PUBLISHER and DEVELOPER_AUDITOR templates.
- Organization-scoped and project-scoped permission keys are distinct because identity.permission_catalog currently enforces unique permission_key.
- Project permission requires both the organization role permission and active membership in the selected project.
- Publisher can submit an exact release to Mother Core; platform certification remains separate.

Permission seeding and RLS implementation are not yet applied. This completes the logical authorization design needed by DEV-DB-01; runtime role, helper functions, policy tests and migration review remain.
