# ZOON — قرار ملكية العميل وعلاقة الناشر ومقدم التكامل v1

**الحالة:** تصحيح معماري مطلوب قبل بناء جداول Customer Tenant Provider  
**الفرع:** security/track-a-zoon-independent-identity-2026-12-04  
**التاريخ:** 2026-12-08  
**النوع:** Architecture Decision Record — لا يطبق DDL

## 1. المشكلة التي يحسمها القرار

تحتوي هوية ZOON الحالية على أنواع مؤسسات مستقلة: FREELANCER وDEVELOPER_COMPANY وCUSTOMER وPLATFORM. كما أن المشاريع مرتبطة بالمؤسسة المالكة لها، والـTenant مرتبط حالياً بحقل organization_id.

لكن يجب عدم الخلط بين:
- المؤسسة المالكة لبيئة العميل وبياناته.
- شركة البرمجيات الناشرة للمنتج.
- شركة التكامل التي تنفذ الربط أو التخصيص.
- شركة الدعم أو التشغيل التي قد تحصل على تفويض محدود.

العميل هو صاحب Business Domain وبياناته وسياساته وقراراته. شركة البرمجيات قد تنشر Digital Employee أو تنفذ التثبيت والتكامل، لكنها لا تصبح مالكة لبيئة العميل ولا عضواً فيها لمجرد أنها أنشأت المنتج أو نفذت الربط.

## 2. القرار

**ملكية Tenant تعود إلى Customer Organization. أما Developer Organization وProject فيرتبطان بالعميل من خلال علاقة تعاقدية/تشغيلية مستقلة، ولا يصبحان مالكين للـTenant.**

لا نستخدم provisioning_project_id داخل سجل Tenant على أنه دليل ملكية أو عضوية. قد يتعامل العميل مع أكثر من ناشر وأكثر من Integrator، لذلك لا ينبغي افتراض وجود مشروع مزود واحد فقط لكل Tenant.

### الأطراف

1. **Customer Organization:** المالك القانوني/التشغيلي لبيئة العميل داخل ZOON، ويعين مديري Business Domain ويحدد السياسات.
2. **Publisher Organization:** مالك Digital Employee Product والـRelease ومكوناته المنشورة.
3. **Integrator Organization:** ينفذ تركيب Connect أو mapping أو تخصيص النظام، وقد يكون هو الناشر أو شركة مختلفة.
4. **Support Provider:** يقدم دعماً عند الحاجة من خلال تفويض صريح ومحدد.
5. **Customer Tenant:** مساحة تشغيل العميل، وتظل تحت سلطة Customer Organization.

## 3. نموذج العلاقات المقترح

- Developer Organization
  - Developer Project
    - Digital Employee Product
      - Immutable Product Release
- Customer Organization
  - Customer Tenant
    - Departments / Workforce / Business Policies
    - Customer-owned Installation
    - Customer-approved Connector Grants
    - Explicit Support Delegations
    - Tenant Provider Relationships
      - Publisher Project
      - Integrator Project
      - Support Provider Project

العلاقة التجارية أو الفنية لا تتحول تلقائياً إلى صلاحية بيانات.

## 4. التمييز بين العلاقات والسجلات

| العلاقة/السجل | الغرض | ما لا يمنحه |
|---|---|---|
| Product Publisher | يثبت ملكية المنتج والإصدار لدى Developer Organization | لا يمنح دخولاً إلى Customer Tenant |
| Tenant Provider Relationship | يسجل علاقة العميل بناشر/Integrator/Support Provider ومشروعه | لا يمنح وحده قراءة أو كتابة بيانات العميل |
| Customer Acceptance | قبول العميل لمنتج وإصدار وشروط محددة | لا ينشئ Connector Grant أو عضوية بشرية |
| Subscription / Entitlement | يثبت الحق التجاري في استخدام منتج/ميزة ضمن حدود | لا يثبت موافقة على عملية عمل ولا وصولاً تقنياً |
| Customer Membership | يحدد المستخدم البشري داخل Customer Organization/Tenant | لا يمنح صلاحيات الناشر أو Platform |
| Connector Grant | يسمح لهوية workload بعمليات وموارد تقنية محددة | لا يخلق صلاحية تجارية أو موافقة عمل |
| Support / Deployment Delegation | يمنح مزوداً محدداً وصولاً مؤقتاً لغرض ونطاق محددين | لا ينشئ عضوية دائمة ولا وصولاً عاماً |

## 5. التصميم الفيزيائي المستهدف

### 5.1 ما نحافظ عليه

- identity.organizations.organization_type يبقى مصدراً لأنواع FREELANCER وDEVELOPER_COMPANY وCUSTOMER وPLATFORM.
- identity.projects تبقى مملوكة لمؤسسة واحدة، ويظل Developer Project تابعاً للناشر/المطور.
- identity.tenants.organization_id يفسر باعتباره المؤسسة المالكة للـTenant، ويجب أن تكون CUSTOMER عند إنشاء Tenant عميل.
- identity.tenant_memberships تربط عضوية بشرية في Customer Organization ببيئة Tenant التابعة لنفس المؤسسة؛ لا يتم ربط أعضاء الناشر بعضوية العميل.

### 5.2 ما نضيفه لاحقاً بعد اعتماد نموذج Customer

نضيف علاقة متعددة الأطراف في schema customer، بمسمى مبدئي customer.tenant_provider_relationships، لا داخل جدول الهوية الأساسي.

الحقول المنطقية المقترحة:
- id
- tenant_id + customer_organization_id
- provider_organization_id + provider_project_id
- relationship_type: PUBLISHER / IMPLEMENTER / INTEGRATOR / SUPPORT / MANAGED_SERVICE
- relationship_status: PROPOSED / ACTIVE / SUSPENDED / EXPIRED / REVOKED
- commercial_reference / contract_reference عند الحاجة
- initiated_by_customer_user_id أو actor reference موثوق
- accepted_by_customer_user_id وaccepted_at
- starts_at / expires_at / revoked_at
- scope_summary أو structured service scope، دون تحويله إلى صلاحية runtime
- created_at / updated_at / version

القيود:
- composite FK إلى Tenant + Customer Organization لمنع خلط المستأجرين.
- composite FK إلى Project + Provider Organization لإثبات أن المشروع يتبع مزوده.
- لا تقبل علاقة إلى مؤسسة PLATFORM بوصفها Publisher/Integrator إلا بمسار platform-specific صريح.
- uniqueness مناسبة تمنع تكرار العلاقة النشطة نفسها مع السماح بتاريخ العلاقات.
- أي صلاحية وصول فعلية تصدر في governance delegation/grant منفصل، مرتبط بالعلاقة لكن لا يستمد منها تلقائياً.

لا يُعتمد هذا التكوين كجدول نهائي قبل مراجعة lifecycle والـFK وRLS والـgrant model. أسماء الحقول أعلاه contract مبدئي وليست migration جاهزة.

## 6. سيناريو التشغيل الصحيح

1. ينشئ Developer Enterprise مشروعاً ويطور Digital Employee Product.
2. ينشر الناشر Release immutable بعد الاختبارات والتصديق المطلوب.
3. يطلب العميل المنتج ويقبل Customer Organization الإصدار المحدد وشروطه.
4. تنشأ Subscription/Entitlement حسب العقد.
5. تنشأ Tenant Provider Relationship لتسجيل دور الناشر و/أو Integrator داخل بيئة العميل.
6. ينشئ Customer Organization الـInstallation ويربطها بالـTenant والإصدار المثبت.
7. يعين العميل Business Domain Admin ويحدد الأقسام والموظفين الرقميين وسياسات العمل.
8. ينفذ العميل أو من يفوضه إعداد Connect؛ ويصدر Connector Grant لهوية workload محددة، بعمليات وموارد محددة.
9. إذا احتاج Integrator أو Support Provider دخولاً إدارياً، ينشأ Support/Deployment Delegation مستقلة، محددة الغرض والمدة والموارد، ويمكن سحبها دون إلغاء ملكية المنتج.
10. عند انتهاء العلاقة أو التفويض، يتوقف الوصول وفق نوع السجل؛ لا يتم حذف ملكية العميل أو عضويات موظفيه أو سجلات التشغيل تلقائياً.

## 7. اختبارات المنع الإلزامية

| المحاولة | النتيجة |
|---|---|
| Developer Project يقرأ Customer Tenant بسبب كونه Publisher | DENY |
| Integrator يعدل سياسات Business Domain دون تفويض | DENY |
| Customer Admin يعدل مصدر Developer Product | DENY |
| Provider Relationship نشطة دون Support Delegation | لا تمنح أي وصول بيانات |
| Support Delegation منتهية مع استمرار Product Installation | DENY لعمليات الدعم المنتهية؛ يستمر المنتج حسب entitlement |
| Connector Grant صالح دون Capability Assignment | DENY للعملية التجارية |
| Capability Assignment صالح مع Connector Grant ملغاة | DENY للعملية التقنية |
| Customer user ليس عضواً في Publisher Organization | لا يمنع عضويته الصحيحة في Customer Organization |
| Tenant مرتبط بمؤسسة DEVELOPER_COMPANY كمالك لبيئة العميل | DENY عند إنشاء Tenant عميل |
| Provider Project تابع لمؤسسة مختلفة عن Provider Organization المذكورة | DENY بواسطة composite FK |

## 8. أثر القرار على الجداول الحالية

| الكيان الحالي | القرار | السبب |
|---|---|---|
| identity.organizations | PRESERVE | أنواع المؤسسات الحالية تمثل الفصل المطلوب |
| identity.projects | PRESERVE / ADAPT | يظل المشروع تابعاً لمؤسسة المطور؛ يحتاج عقود publisher/project ownership عند بناء registry |
| identity.tenants | ADAPT | organization_id هو مالك العميل، وليس الناشر أو Integrator |
| identity.tenant_memberships | PRESERVE مع اختبار | عضوية العميل لا تستنتج من عضوية الناشر |
| customer.tenant_provider_relationships | BUILD LATER | علاقة مستقلة متعددة المزودين |
| governance support/deployment delegation | BUILD LATER | الصلاحية الفعلية تحتاج موافقة ونطاقاً ومدة وإلغاء وتدقيقاً |

تم التحقق من أن جدول identity.tenants فارغ وقت إعداد القرار؛ لذلك يمكن معالجة معنى الملكية قبل إدخال بيانات عملاء. لا نعدل الجدول الحي الآن.

## 9. المهام والاعتماديات

| Task | Priority | Status | Dependency | Acceptance |
|---|---|---|---|---|
| TEN-OWN-01 | P0 | DECIDED | Identity baseline | Customer Organization هي مالك Tenant |
| TEN-OWN-02 | P0 | OPEN | Customer/Provider lifecycle review | Provider relationship ERD + FK |
| TEN-OWN-03 | P0 | OPEN | Governance model | Support/Deployment delegation contract |
| TEN-OWN-04 | P0 | OPEN | Customer schema migration package | Cross-organization negative tests |
| TEN-OWN-05 | P0 | OPEN | Installation/entitlement contracts | End-to-end customer acceptance and installation trace |

## 10. عدم التنفيذ

هذا القرار لا ينشئ جداول أو يعدل migrations أو يطبق DDL أو يغير أي إعداد حي. لا توجد بيانات Tenant قديمة يجري نقلها. سيتم تضمين هذا النموذج في حزمة Customer schema بعد مراجعة عقود Digital Employee Product وInstallation وGovernance.

## 11. المراجع

- docs/ZOON_DATABASE_BUILD_EXECUTION_BLUEPRINT_V1.md
- docs/ZOON_B0_ARCHITECTURE_AND_DATABASE_READINESS_CLOSURE.md
- docs/ZOON_TRACK_A15_I39A_PHYSICAL_SCHEMA_REVIEW_AND_B2_MINIMUM_SLICE.md
- docs/ZOON_TRACK_A15_D73_ENTERPRISE_RUNTIME_ARCHITECTURE.md
- docs/ZOON_TRACK_A15_D74_CUSTOMER_INTEGRATION_AND_DELEGATED_OPERATIONS_ARCHITECTURE.md
