# ZOON — Developer Artifact, Capability & Digital Employee Schema v1

**الحالة:** تصميم منطقي/فيزيائي مقترح — لا ينشئ جداول ولا يطبق DDL  
**الفرع:** security/track-a-zoon-independent-identity-2026-12-04  
**التاريخ:** 2026-12-08

## 1. القرار التنفيذي

Developer Platform هو مصنع الهندسة والنشر. Business Domain هو بيئة العميل التي تشتري وتقبل وتثبت وتشغل المنتج. المنتج التجاري الأساسي هو **Digital Employee**، بينما Capabilities وComponents وحدات قابلة لإعادة الاستخدام.

لا نعامل Agent أو Skill أو Tool على أنها المنتج التجاري بذاتها، ولا نربط تعريف المطور مباشرة ببيانات العميل أو اتصالاته.

الملكية:
- Developer Organization تملك مشروعات التطوير والـArtifacts والـReleases.
- ZOON Platform تملك التصديق والثقة والفهرسة المركزية وسياسات التوزيع.
- Customer Organization تملك الـTenant والـInstallation وإعدادات التشغيل وموافقات الاستخدام.
- Customer Connect owns customer connection configuration and grants; publisher cannot inherit them.

## 2. المصطلحات والحدود

| المفهوم | التعريف | المالك |
|---|---|---|
| Developer Project | مساحة تطوير داخل مؤسسة Freelancer أو Developer Enterprise | Developer Organization |
| Artifact | هوية مستقرة لوحدة قابلة للنشر | Developer Organization |
| Component | وحدة هندسية: Agent / Skill / Tool / Workflow / Swarm / Handler / Knowledge package | Developer Organization |
| Capability | عقد وظيفي يصف نتيجة أعمال ومدخلاتها ومخرجاتها ومخاطرها ونطاق البيانات والعمليات المطلوبة | Developer Organization؛ تصديقها ZOON |
| Digital Employee Product | الهوية التجارية والوظيفية للموظف الرقمي ومسؤولياته وKPIs | Developer Organization |
| Release | نسخة غير قابلة للتعديل باعتماديات ومراجع مثبتة وبصمة رقمية | Developer Organization |
| Certification | قرار ZOON مستقل حول سلامة/جودة/امتثال إصدار محدد | ZOON Platform |
| Registry Listing | سجل إتاحة الإصدار المعتمد للتوزيع والبحث | ZOON Platform |
| Installation | تثبيت إصدار محدد داخل Tenant العميل بإعدادات محلية | Customer Organization |
| Connector Grant | صلاحية تقنية منفصلة ومحددة لعملية ومورد وبيئة | Customer Organization / Governance |

## 3. النموذج المنطقي العام

```text
Developer Organization
  └─ Developer Project
       └─ Artifact (stable identity)
            ├─ Component Artifact
            ├─ Capability Artifact
            └─ Digital Employee Product Artifact
                 └─ Immutable Artifact Release
                      ├─ Manifest + Content Digest + Signature
                      ├─ Pinned Component/Capability Releases
                      ├─ Dependency Lock
                      └─ Test/Evaluation Evidence References
                              |
                              v
                    ZOON Certification Decision
                              |
                              v
                    ZOON Registry Listing
                              |
                     Customer Acceptance
                              |
                              v
Customer Organization ── Customer Tenant
                              └─ Installation (pinned release)
                                   ├─ customer configuration
                                   ├─ department assignment
                                   ├─ business policy
                                   └─ independent Connect grants
```

الـRelease لا يحمل إعدادات العميل أو أسراره. والـInstallation لا يغير محتوى الـRelease.

## 4. القرار البنيوي: Artifact/Release موحدان مع Specs typed

بدلاً من إنشاء جداول منفصلة متكررة لكل نوع Artifact، نستخدم هوية Artifact وإصداراً عاماً، ثم مواصفات typed مرتبطة بالإصدار.

### 4.1 developer.artifacts

يمثل الهوية المستقرة وليس محتوى الإصدار.

حقول مبدئية:
- id UUID
- owner_organization_id
- origin_project_id (optional provenance for ORGANIZATION visibility; required for PROJECT visibility)
- visibility_scope: ORGANIZATION / PROJECT
- owner_organization_type (constrained to FREELANCER / DEVELOPER_COMPANY and tied to identity.organizations through composite FK)
- artifact_kind: COMPONENT / CAPABILITY / DIGITAL_EMPLOYEE
- slug
- display_name
- lifecycle_state
- created_by_user_id
- created_at / updated_at

لا يوجد حقل version في Artifact؛ الإصدارات تسجل حصرياً في artifact_releases.

قيود:
- composite FK يثبت أن origin_project_id تابع إلى owner_organization_id عند وجوده. الملكية تظل للمؤسسة؛ visibility_scope يحدد هل الوصول مؤسسي أم محصور بالمشروع. PROJECT visibility يتطلب origin_project_id وعضوية مشروع نشطة وصلاحية PROJECT-scoped. ORGANIZATION visibility يتطلب عضوية المؤسسة وصلاحية ORGANIZATION-scoped. المشاركة بين مشاريع المؤسسة تحتاج Project Artifact Binding منفصلاً لاحقاً.
- unique (owner_organization_id, artifact_kind, slug).
- owner organization يجب أن تكون FREELANCER أو DEVELOPER_COMPANY، ويثبت ذلك FK مركب على (id, organization_type) وليس UI فقط.
- لا يقبل CUSTOMER أو PLATFORM كمالك Developer Artifact عبر هذا المسار.
- لا يسمح بتغيير المالك بعد إنشاء Artifact؛ النقل عملية ownership transfer صريحة ومدققة.
- lifecycle_state على Artifact لا يعدل محتوى Release سابق.

### 4.2 developer.artifact_releases

يمثل الإصدار غير القابل للتعديل.

حقول مبدئية:
- id UUID
- artifact_id
- release_sequence + SemVer version string
- manifest_schema_version
- manifest_json canonicalized (RFC 8785 JCS)
- manifest_digest + package_digest (SHA-256، 32-byte values)
- signature_algorithm / signing_key_id / signature
- package_storage_key (opaque private immutable object key)
- source_revision + build_provenance_json
- runtime_compatibility_json
- created_by_user_id
- created_at

قيود:
- unique (artifact_id, version)
- لا UPDATE/DELETE من runtime roles؛ release row append-only مع trigger يمنع UPDATE/DELETE؛ التصحيح ينتج Release جديداً. لا نخزن mutable status أو latest pointer داخل Release.
- التحقق من digest على canonical manifest والـartifacts المرفقة، لا على JSON غير مستقر الترتيب.
- التوقيع لا يعني certification؛ التوقيع يثبت المصدر/سلامة الحزمة، والتصديق قرار منفصل.
- لا يسمح بـmutable latest pointer أن يغير Release مثبتاً في Product Release أو Installation أو Run.

### 4.3 مواصفات الإصدار Typed

جداول مقترحة، كل منها بمفتاح release_id فريد وFK إلى artifact_releases:
- developer.component_release_specs
- developer.capability_release_specs
- developer.digital_employee_release_specs

تضمن CHECK/trigger/service validation أن artifact_kind يطابق spec type؛ يفضل فرض ذلك بمفتاح مركب أو trigger محكم بعد اختبار قيود PostgreSQL، لا بمجرد تحقق UI.

Component spec يصف النوع والـIO contracts والـruntime requirements. Capability spec يصف business purpose وoperations/data scope/risk/approval/result contract. Digital Employee spec يصف:
- job identity and responsibilities
- role and KPIs
- department compatibility / business specialization
- supervisor/delegation behavior if any
- capability set
- memory policy declaration
- governance limits
- integration requirements as declarations only
- supported deployment/runtime profile

لا يحتوي Digital Employee spec على customer connector credentials أو tenant identifiers أو بيانات تشغيل العميل.

## 5. العلاقات واعتماديات الإصدار

### 5.1 developer.release_dependencies

علاقة إصدار بإصدار، وليست علاقة Artifact متغيرة.

حقول مبدئية:
- parent_release_id
- dependency_release_id
- dependency_type: COMPONENT / CAPABILITY / RUNTIME_CONTRACT / MODEL_PROFILE / POLICY_PACKAGE
- relationship: REQUIRED / OPTIONAL / RECOMMENDED
- version_constraint_at_authoring
- resolved_version
- resolved_digest
- contract_digest
- ordinal
- created_at

القرار الحاسم: الإصدار المنشور يخزن resolved dependency release IDs + digests. لا يُحل SemVer range وقت التشغيل. النطاقات مفيدة أثناء التطوير فقط؛ وقت النشر يجب تحويلها إلى dependency lock ثابت.

قيود:
- منع self-reference.
- unique parent/dependency/type.
- منع الدورات في dependency graph عبر publisher validation transaction/recursive graph check.
- فحص transitive closure وحدود العمق والحجم.
- كل dependency يجب أن تكون منشورة ومسموحاً بها، أو internal component داخل نفس release bundle وفق سياسة واضحة.
- تغيير dependency ينشئ Release جديداً ولا يغير Release موجوداً.

### 5.2 Capability implementation binding

Capability Artifact يحدد عقد العمل. تنفيذها قد يعتمد على عدة Component Releases. لا يكفي implementation_ref نص حر.

تمثيل مقترح:
- capability_release_id
- implementation_release_id
- binding_role
- input_mapping_contract
- output_mapping_contract
- required_permissions
- required_connector_operations (declarations, not grants)
- binding_digest

تُحفظ خرائط التحويل كعقد schema-validated، ولا يسمح بخرائط حرة تغير authority scope.

### 5.3 Digital Employee composition

Digital Employee Release يثبت مجموعة:
- Capability Releases المطلوبة/الاختيارية.
- Component Releases اللازمة للتنفيذ.
- Workflow/Swarm/Agent structure.
- role/delegation model.
- declared data and integration needs.
- policy and memory declarations.

ليس كل Digital Employee مطالباً بفريق متعدد الوكلاء. قد يكون Agent واحداً أو Supervisor مع متخصصين أو Workflow حتمياً أو مزيجاً منها.

## 6. Certification & Registry في ملكية ZOON

الجداول التالية في schema platform، ولا تجعل ZOON مالكاً لمنتج المطور:

### platform.certification_cases
- id
- artifact_release_id
- submitted_digest
- certification_profile/version
- submitted_by / submitted_at
- state: SUBMITTED / IN_REVIEW / APPROVED / REJECTED / WITHDRAWN

### platform.certification_decisions
- id
- certification_case_id
- artifact_release_id
- verified_digest
- decision
- reviewer_principal_id
- policy_version
- evidence_bundle_ref
- reason_code
- decided_at
- supersedes_decision_id

### platform.registry_listings
- id
- artifact_release_id
- certification_decision_id
- listing_state: LISTED / UNLISTED / SUSPENDED / REVOKED
- visibility
- published_at
- revoked_at

يجب أن يشير قرار التصديق إلى نفس release_id وdigest. لا يجوز إدراج Release غير مصدق عندما تكون فئة المنتج تتطلب التصديق. سحب listing لا يمحو release أو installation تاريخياً؛ يؤثر على التوزيع والتثبيتات الجديدة، بينما التثبيتات القائمة تخضع لسياسة revocation منفصلة.

التصديق لا يمنح صلاحية وصول إلى بيانات العميل، ولا يعفي من اختبار العميل أو موافقته.

## 7. دورة الحياة

### Artifact
DRAFT → ACTIVE / DEPRECATED → ARCHIVED

### Release
CREATED → VALIDATED → SUBMITTED → CERTIFIED / REJECTED → PUBLISHED → SUPERSEDED / REVOKED

الحالة التشغيلية للإصدار تسجل كأحداث/قرارات منفصلة؛ صف Release ومحتواه لا يتغير بعد تثبيته.

### Customer Installation (في Customer schema لاحقاً)
REQUESTED → ACCEPTED → CONFIGURING → ACTIVE → SUSPENDED / UPDATE_PENDING → REVOKED / UNINSTALLED

تظل النسخة المثبتة pinned. Upgrade ينشئ طلب تغيير ويحتاج قبول العميل؛ لا يحدث auto-upgrade ولا تتغير in-flight runs.

## 8. حدود الأمن والتفويض

- الناشر لا يرى Customer Tenant أو بياناته أو اتصالاته لمجرد أنه Publisher.
- الناشر يعلن requirements فقط: connector type، operations، data classes، fields، region، retention. العميل يختار الاتصال ويصدر grants.
- Certification لا تساوي Customer acceptance.
- Subscription/Entitlement لا تساوي connector grant.
- Capability assignment لا تساوي permission على نظام خارجي.
- Agent/Skill binding لا يخلق صلاحية Tool تلقائياً.
- runtime يعيد التحقق قبل كل action من: installed release pin، capability assignment، tenant/department policy، caller/delegation authority، connector grant، resource scope، approval، budget and expiry.
- لا يمرر secrets إلى Artifact manifest أو model prompt أو Desktop.
- كل release build/test/certification evidence يحمل source/build/runtime/schema versions.

## 9. أين تحفظ الكيانات؟

| Schema | المسؤولية | أمثلة |
|---|---|---|
| identity | الأشخاص والمؤسسات والمشروعات والعضويات | organizations, projects |
| developer | مصدر المطور وArtifacts وReleases وDependency Locks | artifacts, artifact_releases, specs, dependencies |
| platform | التصديق والفهرسة والثقة والتوزيع | certification_cases, decisions, registry_listings |
| billing | الاشتراك والاستحقاق والقياس والفواتير | subscriptions, entitlements, usage ledger |
| customer | قبول العميل والتثبيت والتكوين والقسم والتعيين | product_acceptances, installations, assignments |
| connect | تعريفات الموصلات واتصالات العميل وgrants | connectors, customer_connections, grants |
| execution | runs/tasks/workflows/attempts/evidence | durable execution |
| memory | ذاكرة مشتقة ومقيدة بالمالك والسياسة | scoped memory records |

لا ننشئ foreign keys بين قواعد مستقلة؛ كل هذه schemas داخل قاعدة ZOON نفسها حالياً. لا ننشئ قاعدة لكل عميل.

## 10. سيناريو end-to-end

1. Developer Enterprise ينشئ Project.
2. ينشئ Component Artifact (Agent/Skill/Tool/Workflow) ويختبره.
3. ينشئ Capability Artifact بعقد typed يحدد النتيجة والبيانات والعمليات والمخاطر.
4. يربط Capability بإصدارات Components محددة.
5. ينشئ Digital Employee Product يحدد الوظيفة وKPIs والسياسات والقدرات المطلوبة.
6. Publisher pipeline يحل الاعتماديات ويثبت كل release ID/digest ويولد manifest canonical.
7. Sandbox/evaluator ينتج test evidence.
8. المطور يوقع Release ويرسله للتصديق.
9. Mother Core تتحقق من المصدر والبصمة والسياسات وتتخذ قرار certification.
10. يظهر الإصدار في Registry/Store إذا اجتاز النشر.
11. Customer Organization يقبل إصداراً محدداً وشروطه.
12. ينشئ العميل Installation في Tenant ويضبط القسم والـbusiness policies.
13. يضبط العميل Connect ويربط الأنظمة ويصدر grants.
14. يبدأ التشغيل بعد تحقق entitlement + installation + assignment + policy + connector grant.
15. عند صدور تحديث من المطور، يبقى الإصدار المثبت كما هو حتى يقبل العميل التحديث.

## 11. الترتيب المقترح للمigrations

لا تنفذ كل الجداول في migration واحدة. بعد إغلاق Identity Runtime وB3، يكون ترتيب الحزم:

| الحزمة | المحتوى | الاعتماد |
|---|---|---|
| DEV-DB-01 | developer.artifacts + artifact_releases + ownership FKs/immutability | identity organization/project membership |
| DEV-DB-02 | typed component/capability/employee release specs | DEV-DB-01 |
| DEV-DB-03 | release dependencies + capability implementation bindings + graph validation | DEV-DB-02 |
| DEV-DB-04 | certification cases/decisions + evidence refs | platform principal/audit |
| DEV-DB-05 | registry listings + publish/revoke workflow | DEV-DB-04 |
| CUST-DB-01 | customer acceptance + product installation pinned release | DEV-DB-05 + customer tenant ownership |
| BILL-DB-01 | subscription/entitlement and usage contracts | product/installation identifiers |
| CONNECT-DB-01 | customer connections + grants | B3 + customer installation |

كل migration تحتاج SQL review، FK/unique/check constraints، RLS/grants matrix، negative cross-org tests، immutable-release update/delete rejection tests، concurrency/idempotency tests، forward-repair strategy، وadvisor review.

## 12. قرارات لا نساوم عليها

1. Digital Employee هو المنتج التجاري الأساسي.
2. Capability عقد أعمال مستقل قابل لإعادة الاستخدام، وليس مجرد Tool أو prompt.
3. Artifact identity منفصلة عن immutable Release.
4. Product Release منفصل عن Customer Installation.
5. Dependencies pinned by exact release ID and digest.
6. Certification في ملكية ZOON؛ product ownership في ملكية Developer.
7. Customer acceptance والـEntitlement وConnector Grant قرارات منفصلة.
8. Customer owns tenant, configuration, grants and business data.
9. Developer never inherits customer data access.
10. No data migration from legacy prototype tables is assumed.
11. Existing code is a source of patterns and candidates, not a constraint on the target schema.

## 13. Tasks and acceptance

| Task | Priority | Status | Acceptance |
|---|---|---|---|
| DEV-DB-01 | P0 | DESIGN PROPOSED | Artifact/Release ERD and constraints approved |
| DEV-DB-02 | P0 | OPEN | Typed component/capability/product contracts and schemas |
| DEV-DB-03 | P0 | OPEN | Exact immutable dependency lock + cycle rejection |
| DEV-DB-04 | P0 | OPEN | Certification references exact release digest and reviewer authority |
| DEV-DB-05 | P0 | OPEN | Registry only lists valid certified release |
| DEV-DB-06 | P0 | OPEN | No customer credential/tenant leakage into developer package |
| DEV-DB-07 | P0 | OPEN | Cross-org and immutable-release negative tests |

## 14. تحديث تصميم DEV-DB-01

التفاصيل الفيزيائية والـDDL المقترح والقيود والفهارس ومصفوفة الصلاحيات والاختبارات موثقة في `docs/ZOON_DEV_DB_01_ARTIFACT_IDENTITY_RELEASE_DDL_DESIGN_V1.md`. تصميم الوصول الخادمي وRLS موثق في `docs/ZOON_DEVELOPER_RUNTIME_DB_ACCESS_AND_RLS_DESIGN_V1.md`. هذه الوثائق هي المرجع التفصيلي لـDEV-DB-01، وت supersede الحقول الأولية العامة أعلاه عند أي تعارض.

## 15. عدم التنفيذ

هذه الوثيقة لا تنشئ جداول ولا migrations ولا تمنح أي صلاحيات. لا تنقل البيانات التجريبية القديمة. لا تغير Remony أو Neon أو إعدادات ZOON الحية. لا تعتبر وجود الواجهات الحالية دليلاً على اكتمال هذه الدورة.
