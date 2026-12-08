# ZOON — مراجعة مطابقة مخطط Identity الحي وخطة استكماله

**الحالة:** مراجعة تصميمية موثقة — لا تطبق DDL  
**الفرع:** security/track-a-zoon-independent-identity-2026-12-04  
**التاريخ:** 2026-12-08  
**النطاق:** migrations 001–005 والجداول الحية في identity/internal

## 1. النتيجة التنفيذية

الأساس الحالي صالح للاحتفاظ به، ولا توجد حاجة لإعادة بناء Identity من الصفر. أفضل قرار هو **PRESERVE + ADAPT**: نحافظ على فصل الهوية والعضويات والمؤسسات والمشروعات والأدوار، ثم نضيف فقط ما يحتاجه runtime الحقيقي ودورة الحياة والتفويض.

تمت مطابقة قاعدة ZOON الحية:
- 19 جدولاً في identity.
- جدول واحد في internal.
- 5 migrations مسجلة (001–005).
- لا توجد جداول مجال في platform/developer/connect/customer/chat/execution/memory/governance/billing حتى وقت المراجعة.
- لا توجد سجلات Tenant؛ لذلك تصحيح معنى ملكية Tenant يمكن إنجازه قبل onboarding العملاء.
- Migration 006 غير مطبقة.

هذه مراجعة للبنية، وليست ادعاءً بأن API أو Auth SSR أو Trusted ExecutionContext أصبحت مكتملة.

## 2. تصنيف الجداول الحالية

| الجدول | القرار | ما نحتفظ به | ما يحتاجه قبل الاعتماد التشغيلي |
|---|---|---|---|
| identity.users | PRESERVE | canonical internal human identity منفصلة عن Auth UUID | lifecycle transitions، deletion/retention، ومنع إنشاء identity غير موثوقة |
| identity.user_profiles | PRESERVE | profile غير سلطوي | ضبط الحقول الشخصية وسياسة حذفها وتحديثها |
| identity.auth_identities | PRESERVE / ADAPT | issuer + provider subject + unique Auth mapping | سياسة unlink/delete/relink، ومعالجة auth_user_id null دون orphan access |
| identity.organizations | PRESERVE | أنواع FREELANCER / DEVELOPER_COMPANY / CUSTOMER / PLATFORM | قواعد إنشاء النوع والتحقق من الملكية والتحويل/الإغلاق |
| identity.organization_ownerships | PRESERVE / ADAPT | ملكية متعددة مع primary owner | transaction تمنع انعدام المالك النشط؛ unique index الحالي يمنع أكثر من primary لكنه لا يضمن وجود واحد |
| identity.organization_memberships | PRESERVE / ADAPT | عضوية بشرية مستقلة عن Auth وعن tenant | version/CAS لتغيير الحالة وإبطال السياقات؛ تعريف lifecycle transitions |
| identity.organization_roles | PRESERVE | أدوار المؤسسة ومفاتيحها | منع التصعيد عبر role management وتحديد system/custom roles |
| identity.permission_catalog | PRESERVE | مفاتيح صلاحيات ثابتة مع scope | version/checksum للكتالوج ومنع wildcard/client-defined grants |
| identity.role_permissions | PRESERVE | composite FK يثبت تطابق role والـscope | مراجعة تغيير الصلاحيات وتدقيقه |
| identity.membership_role_assignments | ADAPT | ربط role بالعضوية نفسها وبالمؤسسة عبر composite FK | expiry/version/audit وtransaction لمنح/سحب الدور |
| identity.projects | PRESERVE / ADAPT | المشروع تابع لمؤسسة مع composite uniqueness | مطابقة عقد metadata مع I45؛ description وmetadata_version عند الحاجة إلى safe update |
| identity.project_memberships | PRESERVE / ADAPT | composite FK يمنع عضوية مشروع من مؤسسة أخرى | version/CAS وrole assignment lifecycle وauthorization tests |
| identity.tenants | ADAPT | tenant تابع لمؤسسة مالكة | تفسير organization_id على أنه Customer Organization، ورفض Developer Organization كمالك لبيئة عميل |
| identity.tenant_memberships | PRESERVE / ADAPT | يربط عضوية العميل بالـTenant وبنفس المؤسسة | version/CAS وlifecycle؛ لا يستنتج membership من علاقة الناشر |
| identity.service_principals | PRESERVE / ADAPT | فصل machine/workload principal عن الإنسان | binding/credential rotation/revocation وسياق tenant/project/deployment مستقل؛ لا تجعل organization_id nullable هو scope الوحيد |
| identity.platform_roles | PRESERVE | سلطة المنصة منفصلة عن عضوية المؤسسة | dual control وMFA/expiry/last-owner invariants |
| identity.platform_role_permissions | PRESERVE | role-permission scope مركب | permission catalogue versioning |
| identity.platform_role_assignments | PRESERVE / ADAPT | تعيينات Platform مستقلة مع expiry/revocation | proposal/approval transaction وMFA/audit/dual-control قبل endpoints الحساسة |
| identity.organization_invitations | PRESERVE / ADAPT | HMAC digest بدلاً من raw token، وربط role بنفس المؤسسة | atomic accept workflow وoutbox وreplay/expiry/identity binding tests |
| internal.platform_owner_bootstrap_events | PRESERVE — IMMUTABLE | one-time bootstrap evidence | لا يعاد تشغيل bootstrap؛ إجراءات succession/recovery منفصلة |

## 3. قرارات بنيوية إيجابية يجب عدم فقدها

1. Auth identity ليست هي canonical ZOON user؛ mapping عبر identity.auth_identities صحيح.
2. Freelancer وDeveloper Enterprise وCustomer وPlatform أنواع Organization ضمن هوية بشرية واحدة، لا Auth pools مختلفة.
3. Membership منفصلة عن Project Membership وTenant Membership.
4. Platform authority منفصلة عن Organization authority.
5. Composite FKs في role assignments وproject/tenant memberships تمنع عدة أخطاء cross-organization على مستوى PostgreSQL.
6. دعوات المؤسسات تخزن HMAC للرمز، لا الرمز الخام.
7. Schemas الداخلية غير مكشوفة افتراضياً، وanon/authenticated لا يحصلان على وصول مباشر.
8. Bootstrap الأول تم مرة واحدة ويجب الحفاظ على أثره وعدم إعادة تشغيله.

## 4. الفجوات التي تحتاج معالجة

### ID-01 — Versioned authorization context

كل تغيير عضوية أو role assignment أو tenant status أو project membership يجب أن يرفع version/epoch موثوقاً حتى لا يستمر ExecutionContext قديم بعد سحب الصلاحية. يمكن أن تكون النسخة على سجل العضوية مع epoch مستقل للمؤسسة/tenant عند الحاجة؛ لا نضيف أعمدة قبل تحديد كل invalidation event.

### ID-02 — Role assignment lifecycle

Membership role assignment الحالي لا يحتوي expires_at ولا سبباً/مرجع موافقة كافياً. نحتاج lifecycle واضحاً للمنح المؤقت والسحب، مع سجل قرار وتدقيق منفصل. لا يكفي UPDATE مباشر على role_id.

### ID-03 — Organization ownership invariant

الفهرس الجزئي يضمن at most one active primary owner، لكنه لا يضمن at least one. يجب فرض وجود مالك نشط من خلال transaction/service command محمي، مع lock على المؤسسة، واختبارات concurrency ونقل الملكية.

### ID-04 — Tenant ownership semantics

identity.tenants.organization_id يعني Customer Organization المالكة لبيئة العميل. لا يعني Publisher Organization ولا Integrator Organization. علاقة الناشر/المتكامل تحفظ في customer.tenant_provider_relationships لاحقاً، ولا تمنح وصولاً بذاتها. راجع قرار TEN-OWN-01.

### ID-05 — Tenant lifecycle

قيمة status الحالية ACTIVE/SUSPENDED/ARCHIVED أبسط من lifecycle المطلوب. يجب استخدام state machine وأوامر انتقال مع expected version وreason وidempotency وaudit/outbox، دون افتراض أن تغيير status وحده يكفي.

### ID-06 — Workload identity bindings

service_principals يحدد نوع principal لكنه لا يمثل وحده ربطه بعملية أو تثبيت أو connector أو worker queue. نحتاج جداول ربط ومنح محددة في المجالات المالكة، ولا نوسع جدول الهوية ليصبح مخزن كل الصلاحيات.

### ID-07 — Privileged DB access

Migration 001 تمنح service_role صلاحيات واسعة على identity. RLS لا يحد service_role لأنه يتجاوز RLS. لا يجوز استخدام هذا الدور كطبقة تفويض. Migration 006 المقترحة تنشئ NOLOGIN reader role محدودة الأعمدة والجداول لكنها لا توفر وحدها credential أو login أو context binding. يجب مراجعة runtime principal والـDSN وpooling وrotation قبل تطبيقها.

### ID-08 — Project metadata parity

I39A يسجل تعارضاً بين جدول projects والعقد الذي يتطلب description وmetadata_version. يجب تحديد API mutation contract أولاً ثم تضمين الأعمدة والفهرس المناسبين في migration تصحيحية، لا إضافة حقول لمجرد توقع الحاجة.

## 5. قرار RLS وGRANTS

- تبقى جداول identity داخل schema غير مكشوفة للـData API.
- لا تمنح anon أو authenticated صلاحيات مباشرة على جداول identity.
- RLS دفاع إضافي، لا بديل عن server-side authorization.
- لا تمنح service_role لأي تطبيق عميل أو Desktop أو Agent أو connector workload.
- لا تستخدم SECURITY DEFINER كاختصار لتجاوز صلاحيات أو RLS.
- أي runtime DB role جديد يجب أن يكون أقل صلاحية ممكنة، مع استعلامات ثابتة ومحددة subject-bound؛ لا واجهة SQL عامة.
- كل جدول جديد يحتاج سياسة grants وRLS واختبارات مستقلة، ولا يرث grants الواسعة تلقائياً دون مراجعة.

## 6. خطة استكمال Identity بالترتيب

| الترتيب | المهمة | الحالة | المخرج |
|---|---|---|---|
| 1 | تثبيت معنى Organization types وTenant owner | DECIDED | Customer owns tenant; provider relation separate |
| 2 | إنهاء SSR session adapter والتحقق من Auth subject | OPEN | Request-bound verified principal |
| 3 | canonical identity resolver + repository | PARTIAL | Auth subject → identity.users |
| 4 | Organization/Project/Tenant membership resolver | OPEN | Trusted scope, no caller authority |
| 5 | exact permission evaluation + context factory | PARTIAL | Short-lived ExecutionContext with scope/version |
| 6 | audit/outbox for membership and role mutations | OPEN | Atomic state + audit + outbox |
| 7 | apply/review DB role model for runtime | BLOCKED | Explicit approval and credential architecture |
| 8 | two-org/two-project/two-tenant isolation tests | OPEN | Negative tests and exact-HEAD CI evidence |

## 7. قرار Migration 007

لا تُنشأ Migration 007 كحزمة عامة لكل Identity improvements. تُجزأ التغييرات حسب العقد الذي يستهلكها:

- 007A: membership/version and role assignment lifecycle، فقط بعد تثبيت context invalidation semantics.
- 007B: project metadata parity، فقط بعد اعتماد API mutation contract.
- 007C: tenant lifecycle and provider relationship، قبل أول tenant onboarding، مع بقاء provider relationship في customer schema.
- 007D: audit/outbox foundations، قبل أول mutation حساس يتطلب atomic evidence.
- 007E: service-principal bindings، عند بدء Connect/Execution workload implementation.

يجب ألا تحتوي migration واحدة على كل المجالات. ولا يطبق أي جزء على مشروع ZOON الحي قبل مراجعة SQL وموافقة المستخدم.

## 8. معايير الإغلاق

- لا توجد هوية بشرية أو machine principal تُقبل من caller-supplied ID دون إثبات.
- Auth subject يربط بمستخدم ZOON canonical واحد وفق سياسة relink واضحة.
- عضوية Organization/Project/Tenant تحسم من سجلات موثوقة مع composite FK.
- role assignment لا يظل صالحاً بعد expiry/revocation أو version change.
- tenant owner دائماً Customer Organization.
- Publisher/Integrator relationship لا تخلق وصولاً.
- لا توجد privilege path تستخدم service_role كأنها authorization.
- كل تغييرات السلطة تسجل audit evidence، والعمليات متعددة الخطوات ذرية.
- اختبارات cross-org/project/tenant تفشل مغلقة.

## 9. عدم التنفيذ

لم تتغير الجداول أو RLS أو grants أو credentials أو Auth أو إعدادات المشروع الحي. لم تطبق Migration 006 أو أي Migration جديدة. هذه الوثيقة مراجعة للمخطط الموجود وتحديد للخطوة التالية.

## 10. المراجع

- docs/ZOON_DATABASE_BUILD_EXECUTION_BLUEPRINT_V1.md
- docs/ZOON_TENANT_OWNERSHIP_AND_PROVIDER_RELATIONSHIP_DECISION_V1.md
- docs/ZOON_B0_ARCHITECTURE_AND_DATABASE_READINESS_CLOSURE.md
- docs/ZOON_TRACK_A15_I39A_PHYSICAL_SCHEMA_REVIEW_AND_B2_MINIMUM_SLICE.md
- docs/ZOON_AUTH_ENTRY_AND_ONBOARDING_IMPLEMENTATION_PLAN.md
- docs/ZOON_SUPABASE_CREDENTIAL_BOUNDARY_AND_MIGRATION_PLAN.md
