# ZOON OS — Component Registry P3-2
## Persistent Database Design & PostgreSQL 17 Verification (DRAFT — Not Applied to Supabase)

**المرجع:**
- **P1:** `1af23b82ad2384b62d9144fb98e4f6154d72d492`
- **P2:** `ac4197416838592e3496b254c1bd8dfd1817e3a4`
- **P3-1:** `6d8f7aded9f7ba356b60e4527848818eedfd2ac7`

**الحالة:** مسودة تصميم واختبارات معزولة على PostgreSQL 17 فقط. **لم يُطبّق أي SQL أو Migration أو GRANT أو RLS على Supabase البعيدة.**

---

## 1. مراجعة عقود P3-1 والتحقق من سلسلة الثقة (`VerifiedResolverContext`)

1. **مراجعة `VerifiedResolverContext` (ملاحظة المراجعة الأمنية):**
   - في `src/core/component-registry/registry-repository-contract.ts`، يحمي `VERIFIED_RESOLVER_CONTEXT_BRAND` (`Symbol` غير مُصدّر) بنية السياق من تمرير كائن JSON عادي بلا brand.
   - **حدّ الثقة الواضح:** الدالة `issueVerifiedResolverContextFromTrustedServerPrincipal(...)` **ليست آلية مصادقة بذاتها**؛ بل هي حدود تعاقدية تُستدعى فقط داخل خادم Zoon الموثوق **بعد** التحقق الفعلي من جلسة Supabase Auth وأدوار `identity.*` (كما في نمط `require-platform-permission.ts`).
   - **التوصية قبل P3-3:** عند تنفيذ `PgComponentRegistryRepository` في P3-3، يجب حصر استدعاء `issueVerifiedResolverContextFromTrustedServerPrincipal` في طبقة مصادقة `server-only` واحدة، وعدم تصديرها إلى Client Components أو Route Handlers غير محمية.
2. **فصل تشخيصات `CONTENT_INTEGRITY` عن `SIGNATURE_AND_TRUST`:**
   - مؤكد في `component-resolver.ts`: تلف JSON، مخالفة المخطط، اختلاف بصمة الحمولة، واختلاف `expectedDigest` تعيد `category: "CONTENT_INTEGRITY"`؛ بينما غياب التوقيع، فشل التوقيع/المرساة، رفض الثقة الإنتاجية، وتزوير `providerId` تعيد `category: "SIGNATURE_AND_TRUST"`.
3. **لا تعديل على P1 أو P2 أو P3-1:** لم يظهر عيب جوهري يمنع بناء P3-2.

---

## 2. إثبات توافق `request.jwt.claim.sub` / `auth.uid()` مع آلية الهوية الخادمية

تم التحقق مباشرة من المستودع:
- `src/lib/platform/platform-organization-registry-repository.ts:208` ينفّذ: `select set_config('request.jwt.claim.sub', $1, true)` داخل معاملة محلية.
- `src/lib/platform/organization-creation-repository.ts:162` ينفّذ النمط ذاته تمامًا.
- الهجرتان `010` و`011` واختبارات B1 (`tests/database/b1-organization-creation-migration.postgres17.sh`) تعرف `auth.uid()` كـ `nullif(current_setting('request.jwt.claim.sub', true), '')::uuid`، وتربطه دومًا بـ `identity.auth_identities.auth_user_id` (`email_verified = true`) و`identity.users.status = 'ACTIVE'`.
- **حدّ الثقة المعتمد:** GUC (`request.jwt.claim.sub`) لا يحمي ضد تسرب اعتماد حساب قاعدة البيانات نفسه؛ حماية `ZOON_*_DATABASE_URL` جزء من حدود الثقة الخادمية.

---

## 3. تصميم الجداول والقيود (`docs/sql-drafts/p3_2_component_registry.draft.sql`)

| الجدول | الغرض | أبرز القيود |
| :--- | :--- | :--- |
| **`developer.components`** | هوية المكوّن الثابتة (بلا نسخة وبلا مؤشر `latest`) | `UNIQUE (organization_id, component_type, component_key)`، FK إلى `identity.organizations`، الأنواع الخمسة فقط (`Agent \| Tool \| Skill \| Workflow \| Swarm`) |
| **`developer.component_releases`** | الإصدار غير القابل للتعديل بعد `VALIDATED` | Composite FK إلى `components`، `UNIQUE (organization_id, component_type, component_key, version)`، `canonical_payload_text` (`text` ≤ 256 KiB وليس `jsonb`) منفصل عن `content_storage_ref`، بصمات منفصلة (`legal_payload_digest`, `dependency_closure_digest`, `source_digest`, `artifact_digest`)، Trigger ثبات بعد `VALIDATED` ومنع `DELETE`/`TRUNCATE` |
| **`developer.component_release_transitions`** | سجل انتقالات `Append-Only` | `transition_id PK` (عدم التكرار عالميًا)، سلسلة مرتبطة بـ `release_id` و`organization_id`، Trigger يمنع `UPDATE`/`DELETE`/`TRUNCATE` |
| **`platform.signing_trust_anchors`** | مخزن دائم لمراسي الثقة ومراجع المفاتيح العامة | **بلا أي مفتاح خاص أو سر**، `UNIQUE (key_ref_id, key_version, environment)`، `public_key_fingerprint` بصيغة SHA-256، قيد ثبات الحقول التشفيرية بعد الإدراج، ومنع الحذف |
| **`platform.component_release_signatures`** | سجل التوقيعات التاريخي المنفصل عن الحمولة | `certification_id UNIQUE`، `UNIQUE (release_id, trust_anchor_id)` (يدعم تدوير المفاتيح والاحتفاظ بجميع التوقيعات القديمة)، `certification_envelope_text` (`text`) خارج الحمولة، Trigger يمنع `UPDATE`/`DELETE`/`TRUNCATE` |

*(إعادة استخدام قائمة دون تكرار: `identity.organizations`, `identity.users`, `identity.permission_catalog`, `governance.audit_events`, `internal.idempotency_receipts`.)*

---

## 4. سياسة تخزين الحمولة القانونية وحدود الحجم

- يُحفظ تمثيل `serializeCanonicalJsonV12` من P2 كعمود **`canonical_payload_text text`** (UTF-8 حرفيًا)، ويُحظر استخدام `jsonb` لإعادة بناء النص القانوني لأن `jsonb` قد يعيد ترتيب المفاتيح أو يغيّر تمثيل الأرقام.
- **حد الحجم المضمّن الصريح:** `262144` بايت (`256 KiB`).
- **الفصل بين المضمّن والخارجي:** `CHECK ((canonical_payload_text IS NOT NULL) <> (content_storage_ref IS NOT NULL))`. لا يُنفَّذ أي تخزين خارجي للحزم التنفيذية في P3-2.

---

## 5. الأدوار والصلاحيات المقترحة (لا تُطبّق على Supabase الآن)

| الدور | نوعه | الصلاحية داخل قاعدة البيانات |
| :--- | :--- | :--- |
| **`zoon_component_reader`** | `NOLOGIN`, `NOBYPASSRLS`, `NOSUPERUSER` | `SELECT` بأعمدة محددة فقط تحت RLS مقيدة بـ `request.jwt.claim.sub` و`rights_scope` ونطاق المؤسسة (`PRIVATE_ORG` للمؤسسة المالكة/المسموح بها فقط) |
| **`zoon_component_writer`** | `NOLOGIN`, `NOBYPASSRLS`, `NOSUPERUSER` | **صفر صلاحيات SQL مباشرة على أي جدول** (`NO SELECT/INSERT/UPDATE/DELETE`)؛ يملك فقط `EXECUTE` على دوال `SECURITY DEFINER` المحدودة |
| **`zoon_trust_anchor_admin`** | `NOLOGIN`, `NOBYPASSRLS`, `NOSUPERUSER` | منفصل عن الكاتب والمطور؛ يملك `EXECUTE` فقط على دوال إدارة مراسي الثقة في `platform.signing_trust_anchors` |

**مفاتيح الصلاحيات المقترحة لإضافتها إلى `identity.permission_catalog`:**
- **`ORGANIZATION` scope:** `developer.components.manage`, `developer.components.validate`, `developer.components.deprecate`, `developer.components.resolve`
- **`PLATFORM` scope:** `platform.components.sign`, `platform.components.publish`, `platform.components.revoke`, `platform.components.retire`, `platform.components.resolve`, `platform.trust_anchors.manage`

*(ملاحظة: صلاحية `platform.components.sign` مفصولة تمامًا عن `platform.components.publish`، وكلاهما منفصل عن تفويض الناشر المؤسسي.)*

---

## 6. قيود ما لم يُنفّذ في P3-2

- لم يُنفَّذ `PgComponentRegistryRepository` ولا `Resolve` الدائم (`P3-3`).
- لم يُطبَّق أي تغيير أو Migration أو GRANT أو RLS على Supabase البعيدة (`P3-4`).
- لا يوجد مزود KMS/HSM إنتاجي أو محقق أهلية تقاعد (`DEPRECATED -> RETIRED` تفشل مغلقًا في الدالة).
- لا تنفيذ لـ `P4` أو `EmployeeReleasePackage` (`P5`) أو `Runtime` (`P6`).
