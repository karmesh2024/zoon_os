# تقرير التدقيق المعماري والتحقق من عقود التخزين (UX-02A.1)
## Zoon Enterprise AI OS — Unified Build Experience & Multi-Entity Persistence Audit

---

## 1. المقدمة وخلاصة التدقيق المعماري (Executive Architectural Summary)

بناءً على التوجيه المعماري الصارم، تم إجراء تدقيق شامل لكافة مسارات التخزين (Persistence Models)، ونقاط الاتصال البرمجية (API Routes)، والواجهات الاستوديو الحالية في منصة مطوري **Zoon Enterprise AI OS**.

### القاعدة المعمارية الحاكمة المعتمدة:
> **توحيد تجربة البناء (Unified Build UX) ≠ توحيد الكيان التخزيني في قاعدة البيانات (Unified Database Entity).**

- **ما هو معتمد ومطلوب:** توفير **مدخل موحد وتجربة بناء متسقة** تسأل المطور فور دخوله إلى الاستوديو: *"ماذا تريد أن تبني اليوم؟"* مع توفير مسارين لكل نوع:
  1. **المسار الإرشادي (Guided Builder):** تجربة سهلة خطوة بخطوة للنماذج الأولية والصياغة السريعة.
  2. **الاستوديو المتقدم (Advanced Studio):** تجربة هندسية متقدمة لضبط المعايير، الأكواد، مخططات DAG، وسياسات الحوكمة.
  - كِلا المسارين لنوع المكون نفسه يُنتجان ويعدلان **نفس السجل المرجعي الكنسي (Canonical Entity Record)** دون خلق سجلات متنافسة أو مضاربة.
- **ما تم رفضه برمجياً ومعمارياً:** **منع فرض كيان تخزيني أحادي (Single Monolithic Record)** على الأنواع الستة في قاعدة البيانات؛ لأن طبيعة الكيانات متباينة جوهرياً:
  - **الوكيل (Agent):** كائن ذو استقلالية وهوية ومحددات سلوكية ونماذج لغوية وسياسات حوكمة.
  - **الأداة (Tool):** عقد برمجي لتنفيذ كود محدد بمدخلات ومخرجات وموارد تشغيلية (Memory/Timeout/Runtime).
  - **المهارة (Skill):** تسلسل خطوات إجرائية قابلة لإعادة الاستخدام بين وكلاء متعددين.
  - **مسار العمل (Workflow):** مخطط تدفق تنفيذي تسلسلي أو متفرع (DAG) يربط الأدوات والوكلاء بنقاط موافقة بشرية.
  - **السرب (Swarm):** طوبولوجيا تعاون وتوزيع مهام وميثاق تبادل سياق بين عدة وكلاء أذكياء.
  - **الموصل (Connector):** محول تكامل مؤسسي يعرّف البروتوكول، ونقاط النهاية، والكائنات المدعومة، ومفصول فصلاً دستورياً صارماً عن وصول بيانات العميل الحقيقية الخاضعة لـ `BD-CONNECT`.
  - **مكمن المعرفة المشترك (Shared Project Knowledge Vault 🧠):** مخزن معرفي يتبع المشروع وليس الوكيل (`agent references knowledge ≠ agent owns knowledge`).

---

## 2. الإجابات الفنية الموثقة على الأسئلة الستة للوكيل الذكي (The 6 Agent Verification Answers)

بناءً على فحص الأكواد في [AgentBuilderWizardModal.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/zoon-os/admin/AgentBuilderWizardModal.tsx)، و [route.ts (agent-builder)](file:///d:/karmesh_githup/zoon-os-full/src/app/api/admin/agent-builder/route.ts)، و [schema-validator.ts](file:///d:/karmesh_githup/zoon-os-full/src/core/ai-builder/schema-validator.ts)، و [route.ts (agents)](file:///d:/karmesh_githup/zoon-os-full/src/app/api/admin/agents/route.ts)، و [WorkspaceBuild.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/workspace/WorkspaceBuild.tsx):

### السؤال الأول: ما هي بالضبط الحمولة (Payload) التي يرسلها معالج الوكيل `AgentBuilderWizardModal`؟
- **المصدر في الكود:** [AgentBuilderWizardModal.tsx#L748-L768](file:///d:/karmesh_githup/zoon-os-full/src/components/zoon-os/admin/AgentBuilderWizardModal.tsx#L748-L768)
- **الهدف البرمجي:** طلب `POST` إلى `/api/admin/agent-builder`.
- **هيكل الحمولة الفعلية:**
```json
{
  "prompt": "وكيل ذكي معتمد لمعالجة وحوكمة البيانات...",
  "mode": "create",
  "form": {
    "role": "synthesizer",
    "requestedTools": ["financial_fetcher", "get_real_data"],
    "description": "نص الوصف والهدف التشغيلي",
    "displayName": "وكيل التدقيق والتحليل المالي",
    "agentKey": "financial_auditor_agent",
    "avatarEmoji": "💼",
    "avatarUrl": "https://... أو undefined",
    "agentColor": "#6366f1",
    "category": "finance",
    "defaultModel": "gemini-2.5-flash",
    "sop": "تعليمات وتوجيهات الوكيل الدستورية..."
  }
}
```
- **استدعاء تكميلي فوري لمصادر المعرفة:** [AgentBuilderWizardModal.tsx#L780-L784](file:///d:/karmesh_githup/zoon-os-full/src/components/zoon-os/admin/AgentBuilderWizardModal.tsx#L780-L784)
  يرسل طلباً ثانياً إلى `/api/admin/agents/${savedAgentKey}/knowledge`:
```json
{
  "sources": [
    {
      "source_type": "db_connector",
      "config": {
        "connection_id": "conn_id",
        "tables": [{ "name": "purchase_orders", "operations": ["read", "aggregate"] }]
      }
    }
  ],
  "replaceAll": true
}
```

---

### السؤال الثاني: ما الذي يحفظه `/api/admin/agent-builder` في قاعدة بيانات Supabase/PostgreSQL؟
- **المصدر في الكود:** [route.ts#L175-L181](file:///d:/karmesh_githup/zoon-os-full/src/app/api/admin/agent-builder/route.ts#L175-L181) يستدعي الدالة الكنسية `validateAndSaveAgent(finalConfig)` من [schema-validator.ts#L135-L198](file:///d:/karmesh_githup/zoon-os-full/src/core/ai-builder/schema-validator.ts#L135-L198).
- **العملية التخزينية المزدوجة (Two-Table Atomic Upsert):**
  1. **الجدول الأول: `zoon_agents`** (جدول التسجيل التشغيلي لنواة النظام):
     - الحقول المحفوظة: `agent_key`, `display_name`, `sop`, `skill_category`, `category`, `keywords`, `is_active`, `capabilities`, `allowed_tenant_scopes`, `priority`, `tool_allowlist`, `role`, `avatar_emoji`, `avatar_url`, `agent_color`, `default_model`.
     - طريقة الحفظ: `upsert` مع شرط التضارب `onConflict: 'agent_key'`. يتم استرجاع الـ UUID المولد (`assignedUuid = zoonAgent.id`).
  2. **الجدول الثاني: `agent_metadata_catalog`** (كتالوج البيانات الوصفية ومحددات الحوكمة):
     - الحقول المحفوظة: `id` (نفس الـ UUID من `zoon_agents`), `agent_key`, `display_name`, `description`, `role`, `maturity_level`, `status`, `avatar_emoji`, `avatar_url`, `agent_color`, `category`, `routing_keywords`, `routing_threshold`, `allowed_tools`, `forbidden_tools` (مدمجة مع القيود الجبرية `ROLE_ABSOLUTE_FORBIDDEN`), `guardrail_rules: { sop }`, `default_model`, `max_steps`, `show_in_store`, `source: 'ai_generated'`, `updated_at`.
     - طريقة الحفظ: `upsert` مع شرط التضارب `onConflict: 'agent_key'`.
  3. **إبطال الكاش الحي (Zero Redeploy Target):**
     - يتم استدعاء `routingDBLoader.invalidateCache()` لإتاحة الوكيل في الموجه الحي للنظام فوراً دون إعادة تشغيل الخادم.

---

### السؤال الثالث: هل يتم قبول، حفظ، وتصفية `project_id` أو `organization_id`؟
- **النتيجة القطعية للتدقيق:** **لا، يوجد انقطاع حالي بين طبقة الذاكرة وطبقة قاعدة البيانات.**
  - في واجهة البوابة [DeveloperPortalDashboard.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/DeveloperPortalDashboard.tsx)، يحتوي كائن `DeveloperCapabilityItem` على حقل `project_id?: string` ويتم فلترته محلياً عبر `capabilities.filter(c => c.project_id === projId)`.
  - في المقابل، معالج الوكلاء [AgentBuilderWizardModal.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/zoon-os/admin/AgentBuilderWizardModal.tsx) **لا يرسل `project_id` إطلاقاً** في حمولة الـ form.
  - ونقطة النهاية [route.ts](file:///d:/karmesh_githup/zoon-os-full/src/app/api/admin/agent-builder/route.ts) ومخطط [schema-validator.ts](file:///d:/karmesh_githup/zoon-os-full/src/core/ai-builder/schema-validator.ts) يفتقران إلى حقل `project_id`. الحقل المتاح حالياً هو `allowed_tenant_scopes` في جدول `zoon_agents` وتتم تهيئته افتراضياً بـ `['*']`.
  - كذلك نقطة جلب الوكلاء [route.ts (agents)](file:///d:/karmesh_githup/zoon-os-full/src/app/api/admin/agents/route.ts#L24-L44) تستعلم عن جميع الوكلاء بصيغة عامة:
    `supabase.from('zoon_agents').select('*').order('agent_key', { ascending: true })`
    دون تمرير معامل تصفية حسب المشروع.
- **التوصية الهندسية:** لضمان العزل التام للمشاريع في المرحلة القادمة، يجب ربط الوكلاء إما بحقل `project_id` صريح أو عبر نطاق المستأجر `allowed_tenant_scopes: [projectId]`، وتحديث واجهة الاستعلام لدعم الفلترة الاختيارية بـ `?projectId=...` مع الحفاظ على التوافق الخلفي.

---

### السؤال الرابع: كيف يسترجع استوديو `WorkspaceBuild` الوكلاء المسجلين؟
- **المصدر في الكود:** [WorkspaceBuild.tsx#L132-L155](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/workspace/WorkspaceBuild.tsx#L132-L155)
- **آلية العمل:**
  - ينفذ دالة `fetchLiveAgents()` عبر طلب `GET` إلى `/api/admin/agents`.
  - يقوم بتهيئة البيانات المسترجعة وتحويلها من سجلات قاعدة البيانات إلى واجهة `AgentItem`:
```typescript
const formatted: AgentItem[] = data.agents.map((a: any) => ({
  id: a.agent_id || a.id || a.agent_key,
  agent_key: a.agent_key,
  display_name: a.display_name,
  role: a.role,
  default_model: a.default_model,
  allowed_tools: a.tool_allowlist || a.allowed_tools || [],
  is_active: a.is_active,
  sop: a.sop,
  category: a.category || a.skill_category,
  avatar_emoji: a.avatar_emoji || '🤖',
  avatar_url: a.avatar_url,
  agent_color: a.agent_color || '#6366f1',
}));
```
  - يتم تخزين القائمة في حالة React (`agentsList`) وعرضها في شبكة بطاقات الوكلاء مع تفاصيل الدور، النموذج، الأدوات، وشارات الاختبار والحوكمة.

---

### السؤال الخامس: هل توجد آلية لتعديل وتحديث نفس سجل الوكيل الكنسي (Update/Edit Mechanism)؟
- **النتيجة القطعية للتدقيق:** **نعم، الآلية مدعومة ومفعلة بقوة في المعالج وقاعدة البيانات، لكنها كانت معزولة عن الاستوديو الآخر.**
  - **في قاعدة البيانات:** عملية الحفظ في جدول `zoon_agents` و `agent_metadata_catalog` تعتمد على `onConflict: 'agent_key'`. بالتالي، أي عملية حفظ بوكيل يحمل نفس الـ `agent_key` تقوم بتحديث الحقول القائمة في مكانها (In-Place Update) ولا تنشئ سجلاً مكرراً.
  - **في معالج الوكيل `AgentBuilderWizardModal`:** يستقبل خاصية `initialAgent?: any | null` [L64-L114](file:///d:/karmesh_githup/zoon-os-full/src/components/zoon-os/admin/AgentBuilderWizardModal.tsx#L64-L114). عند تمرير وكيل، يقوم المعالج فوراً بتعبئة كافة الحقول (الاسم، المعرف، النطاق، النموذج، الأدوات، والـ SOP)، ويجلب مصادر المعرفة المرتبطة من `/api/admin/agents/${initialAgent.agent_key}/knowledge`.
  - **في `WorkspaceBuild`:** زر "تعديل (Edit Wizard)" في كل بطاقة وكيل يفتح المعالج ممرراً كائن الوكيل:
    `onClick={() => { setWizardAgent(agent); setIsWizardOpen(true); }}`.
  - **سبب التشتت السابق:** النموذج المتواجد في `DeveloperPortalDashboard` (تحت تبويب `Capabilities & Tools`) كان يكتب في مصفوفة الذاكرة المؤقتة `capabilities` فقط دون الاتصال بـ `/api/admin/agents`. توحيد المدخل في UX-02A سيجعل كِلا الاستوديوين يتعاملان مع نفس السجل الكنسي في قاعدة البيانات.

---

### السؤال السادس: هل يدعم النظام الإصدارات (Versioning) والتبعيات (Dependencies)؟
- **النتيجة القطعية للتدقيق:**
  1. **الإصدارات (Versioning):**
     - يتوفر مسار برمجيات كامل ومستقل لإدارة إصدارات الوكيل في [/api/admin/agents/[agentKey]/versions/route.ts](file:///d:/karmesh_githup/zoon-os-full/src/app/api/admin/agents/%5BagentKey%5D/versions/route.ts).
     - يعتمد على جدول `agent_versions` في Supabase الذي يحفظ: `version_number`, `config_snapshot`, `change_summary`, `change_type`, `deployed_at`, `is_current`.
     - يدعم استرجاع تاريخ الإصدارات عبر `GET`، ويدعم التراجع الفوري عن التغييرات (Rollback) عبر `POST`.
     - في واجهة البوابة العامة، يمتلك المكون حقل `version` بصيغة SemVer (مثل `1.0.0`).
  2. **التبعيات (Dependencies):**
     - **تبعية الأدوات والمهارات:** يحفظ جدول `zoon_agents` مصفوفة الأدوات المسموحة في حقل `tool_allowlist`، ومصفوفة المعرفات الوظيفية في `capabilities`.
     - **تبعية مصادر المعرفة:** يتم ربط الوكيل بمصادر بياناته وقصر المعرفة عبر جدول وسيط مستعلم عبر `/api/admin/agents/[agentKey]/knowledge`.
     - **حوكمة التبعيات:** يفرض ملف [schema-validator.ts](file:///d:/karmesh_githup/zoon-os-full/src/core/ai-builder/schema-validator.ts) مصفوفة `ROLE_ABSOLUTE_FORBIDDEN` لتجريد الوكيل جبرياً من أي أدوات أو تبعيات لا تتوافق مع دوره الدستوري (مثل منع `code_execution` عن وكلاء جلب البيانات).

---

## 3. تدقيق بقية الأنواع الستة ونموذج التخزين لكل نوع (The 5 Other Types Audit)

| نوع المكون | الاستوديو الإرشادي (Guided) | الاستوديو المتقدم (Advanced) | مسار الـ API التخزيني | جدول قاعدة البيانات الكنسي | معايير العقد والبيانات |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Agent** (وكيل ذكي) | `AgentBuilderWizardModal` | `WorkspaceBuild` (قسم الوكلاء) + `AgentSystemConfig` | `/api/admin/agent-builder`<br>`/api/admin/agents` | `zoon_agents`<br>`agent_metadata_catalog`<br>`agent_versions` | Role, Model, Max Steps, SOP, Tool Allowlist, Knowledge Sources |
| **Tool** (أداة كودية تنفيذية) | `Type-Specific Capability Builder` (وضع Tool) | `WorkspaceBuild` (قسم الأدوات) + محرر الأكواد | `/api/zoon/functions` | `ai_skill_functions` | Runtime (Node/Python), Input JSON Schema, Output JSON Schema, Timeout, Memory |
| **Skill** (مهارة إجرائية) | `Type-Specific Capability Builder` (وضع Skill) | `WorkspaceBuild` (قسم المهارات) | `/api/zoon/skills` | `ai_skills`<br>`ai_skill_functions` | Purpose, Steps Pipeline, Error Strategy (Retry/Fallback) |
| **Workflow** (مسار عمل تراتبي) | `Type-Specific Capability Builder` (وضع Workflow) | `WorkspaceWorkflowStudio` (مخطط DAG متكامل) | `/api/zoon/pipelines` | `function_pipelines` | Trigger, Graph Nodes, Graph Edges, Execution Mode, V-11 Policy Equivalence |
| **Swarm** (سرب متعدد الوكلاء) | `Type-Specific Capability Builder` (وضع Swarm) | `WorkspaceSwarmStudio` (مصمم الأسراب الذكية) | `/api/admin/swarm-templates` | `swarm_templates` | Mission, Coordinator Ref, Agent Slots, DAG Edges, ArtifactSafetyScanner |
| **Connector** (موصل أنظمة) | `Type-Specific Capability Builder` (وضع Connector) | `WorkspaceConnections` (بوابة الربط بالساندبوكس) | `/api/admin/database/connections` | `zoon_database_connections`<br>+ `REGISTERED_CONNECTORS` | System Type, Protocol, devTestUrl, Operations, Business Objects *(معزول عن بيانات العملاء)* |

### تدقيق فاصل الأمان للموصلات (BD-CONNECT Isolation Boundary):
- **تعريف الموصل للمطور (Connector Definition):** يحدد فقط البروتوكول (REST/OData/SOAP)، ونوع النظام (SAP/Workday/PostgreSQL/Odoo)، ونقاط النهاية لساندبوكس التطوير (`devTestUrl`)، وعقود الكائنات. لا يحصل المطور هنا على أي مفاتيح أو بيانات لعملاء حقيقيين.
- **تفويض العميل المؤسسي (Customer Connection):** خاضع بالكامل لخدمة [customer-connection-service.ts](file:///d:/karmesh_githup/zoon-os-full/src/domains/bd-connect/customer-connection-service.ts) في مجال `BD-CONNECT`. يتم فيه تشفير المفاتيح، وطلب اعتماد العميل البشري، وإصدار شهادات `AuthorizationGrant` بنطاق محدد وبيئة مستقلة. لا يمكن لأي كود في استوديو المطور تعديل أو قراءة بيانات تفويض العميل.

---

## 4. مكمن المعرفة المشترك للمشروع (Shared Project Knowledge Vault 🧠)

كما تم رصده في المخطط التشغيلي والصورة المرفقة، مكمن المعرفة المشترك للمشروع يمثل ركيزة بنيوية محورية في Build Studio:

```mermaid
flowchart TD
    subgraph ProjectVault["مكمن المعرفة المشترك للمشروع (Shared Project Knowledge Vault)"]
        Docs["مستندات وسياسات (Documents)"]
        Datasets["مجموعات بيانات تدريبية (Datasets)"]
        Schemas["مخططات وهياكل (Schemas)"]
        Rules["قواعد وسياسات الأعمال (Business Rules)"]
        Examples["أمثلة سياقية (Few-shot Examples)"]
    end

    subgraph ProjectConsumers["المكونات المستفيدة داخل المشروع"]
        AgentA["وكيل المشتريات (Procurement Agent)"]
        AgentB["وكيل التدقيق المالي (Finance Agent)"]
        Skill1["مهارة تقييم المخاطر (Supplier Risk Skill)"]
        Swarm1["سرب تسوية الرواتب (Payroll Swarm)"]
    end

    ProjectVault -.->|"إشارة مرجعية (Reference Only)"| AgentA
    ProjectVault -.->|"إشارة مرجعية (Reference Only)"| AgentB
    ProjectVault -.->|"إشارة مرجعية (Reference Only)"| Skill1
    ProjectVault -.->|"إشارة مرجعية (Reference Only)"| Swarm1
```

### المبدأ الدستوري الحاكم:
> **`Agent references Knowledge ≠ Agent owns Knowledge`**
> (المعرفة تتبع المشروع وليس الوكيل. يستطيع الوكلاء الإشارة إلى المعرفة والاستعلام منها عبر متجهات RAG دون أن يمتلكوها بشكل حصري، مما يمنع التكرار ويتيح تقاسم المعرفة الموحدة عبر كافة الوكلاء والمهارات والأسراب في نفس المشروع).

- **مكون الواجهة:** [WorkspaceKnowledge.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/workspace/WorkspaceKnowledge.tsx)
- **مسارات الربط المدعومة:**
  1. الربط على مستوى الوكيل عبر `/api/admin/agents/[agentKey]/knowledge` لتحديد المصادر المفعلة لهذا الوكيل.
  2. الاستيعاب المؤسسي والفهرسة المتجهية عبر `/api/admin/phase2/knowledge` التي تتبع سياق المستأجر والمشروع.
  3. كتالوج قواعد البيانات وعلاقات الجداول عبر `/api/admin/database/catalog`.

---

## 5. مصفوفة إعادة استخدام الاستوديوهات الحالية (Studio Reuse Matrix)

لتحقيق متطلب **عدم حذف أو تكرار أي مكون قائم (Zero Component Deletion)** وضمان بقاء مساحة العمل المتكاملة [DeveloperProductWorkspace.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/workspace/DeveloperProductWorkspace.tsx) بكامل أدواتها الـ 19:

| الاستوديو الحالي | موقعه في الكود | دوره في التجربة الموحدة UX-02A | حالة الاستخدام |
| :--- | :--- | :--- | :--- |
| **AgentBuilderWizardModal** | [AgentBuilderWizardModal.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/zoon-os/admin/AgentBuilderWizardModal.tsx) | يُمثل **المرشد الإرشادي الذكي للوكلاء (Agent Guided Wizard)**. يُفتح لإنشاء وكيل جديد أو تعديل وكيل قائم في وضع الخطوات. | يُعاد استخدامه بالكامل دون تعديل نواة |
| **WorkspaceBuild (Agents)** | [WorkspaceBuild.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/workspace/WorkspaceBuild.tsx) | يُمثل **استوديو إدارة وتشغيل الوكلاء الحية (Live Agents Studio)**. يعرض شبكة الوكلاء، وحالتهم في قاعدة البيانات، وأزرار الاختبار والتعديل وسياسات الحوكمة. | يُعاد استخدامه مع تزويده بمرشح المشروع |
| **WorkspaceWorkflowStudio** | [WorkspaceWorkflowStudio.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/workspace/WorkspaceWorkflowStudio.tsx) | يُمثل **الاستوديو المتقدم لسلاسل العمل (Advanced Workflow Studio)** بمحرر DAG المرئي والمحاكي وفاحص السياسات V-11. | يُعاد استخدامه كاملاً كمحرر متقدم للمسارات |
| **WorkspaceSwarmStudio** | [WorkspaceSwarmStudio.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/workspace/WorkspaceSwarmStudio.tsx) | يُمثل **الاستوديو المتقدم للأسراب الذكية (Advanced Swarm Studio)** بربط الأدوار وتوزيع الوكلاء وفحص الأمان للأرتيفاكت. | يُعاد استخدامه كاملاً كمحرر متقدم للأسراب |
| **WorkspaceKnowledge** | [WorkspaceKnowledge.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/workspace/WorkspaceKnowledge.tsx) | يُمثل **قصر المعرفة المشترك للمشروع (Shared Knowledge Vault)** لعرض الفهرسة، مصادر RAG، ومجموعات البيانات. | يُعرض كتاب مستقل وجزء من بطاقات البناء |
| **Type-Specific Capability Builder** | [DeveloperPortalDashboard.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/DeveloperPortalDashboard.tsx) | يُمثل **المحرر المباشر للقدرات الكودية والأدوات والموصلات (Direct Code & Contract Builder)**. | يتم دمجه داخل واجهة اختيار المسار لـ Tool و Skill و Connector |
| **DeveloperProductWorkspace** | [DeveloperProductWorkspace.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/workspace/DeveloperProductWorkspace.tsx) | **مساحة عمل المطور المتكاملة (My Workspace)** وتضم كافة الأدوات الـ 19 دون أي نقصان. | محفوظة بالكامل ومتاحة بضغطة زر دائمة |

---

## 6. معمارية المدخل الموحد المقترح (UX-02A.2 Architecture Preview)

سيتم بناء مكون المدخل الموحد `UnifiedBuildStudioEntry.tsx` في مرحلة التنفيذ (UX-02A.2) ليحل محل التشتت الحالي عبر ثلاث طبقات رئيسية:

```mermaid
flowchart TD
    Entry["المدخل الموحد: ماذا تريد أن تبني اليوم؟ (Unified Build Hub)"]
    
    subgraph SixTypes["الأنواع الستة + قصر المعرفة"]
        T_Agent["🤖 وكيل ذكي (Agent)"]
        T_Tool["🔧 أداة كودية (Tool)"]
        T_Skill["🧩 مهارة تخصصية (Skill)"]
        T_Workflow["🔀 مسار عمل (Workflow)"]
        T_Swarm["🕸 سرب متعدد (Swarm)"]
        T_Connector["🔌 موصل أنظمة (Connector)"]
        T_Knowledge["🧠 قصر المعرفة (Knowledge Vault)"]
    end

    subgraph DualPath["مسار البناء المزدوج (Dual-Track Mode)"]
        Path_Guided["المسار الإرشادي خطوة بخطوة (Guided Wizard Track)"]
        Path_Advanced["الاستوديو المتقدم والمخططات البرمجية (Advanced Studio Track)"]
    end

    subgraph ExistingStudios["الاستوديوهات القائمة المعاد استخدامها"]
        S_AgentWizard["AgentBuilderWizardModal"]
        S_AgentStudio["WorkspaceBuild (Live Grid & Sandbox)"]
        S_CodeBuilder["Type-Specific Code Editor"]
        S_WorkflowDAG["WorkspaceWorkflowStudio (DAG & V-11)"]
        S_SwarmCanvas["WorkspaceSwarmStudio (Canvas & Roles)"]
        S_KVault["WorkspaceKnowledge (RAG & Documents)"]
    end

    Entry --> SixTypes
    SixTypes --> DualPath
    Path_Guided --> S_AgentWizard
    Path_Guided --> S_CodeBuilder
    Path_Advanced --> S_AgentStudio
    Path_Advanced --> S_WorkflowDAG
    Path_Advanced --> S_SwarmCanvas
    T_Knowledge --> S_KVault
```

### مزايا هذه المعمارية:
1. **للمطور المستقل أو المبتدئ:** مسار إرشادي واضح يوجهه باللغة الطبيعية والخيارات المسبقة لإنتاج وكيل أو أداة مكتملة.
2. **للمهندس المحترف أو فريق الشركات:** وصول مباشر لرسام الـ DAG، وفاحص السياسات، ومحرر الأكواد، وسياسات الحوكمة الدستورية دون خطوات إجبارية غير لازمة.
3. **وحدة السجل التخزيني:** أي وكيل يتم إنشاؤه عبر المعالج الإرشادي يظهر فوراً في استوديو الوكلاء المتقدم، وأي تعديل في الاستوديو المتقدم ينعكس تلقائياً على سجل المعالج، لأن كلاهما يتعامل مع نفس كائن `zoon_agents` و `agent_metadata_catalog`.
4. **عزل الموصلات عن بيانات العملاء:** يبقى موصل المطور محصوراً في عقد البروتوكول والساندبوكس، وتفويض العميل محصوراً في `BD-CONNECT`.
5. **مركزية قصر المعرفة:** المعرفة تبقى تابعة للمشروع وتُربط بالوكلاء والأسراب دون تكرار أو تبعثر.

---

## 7. الجاهزية الهندسية وخطة المرحلة القادمة UX-02A.2 (Next Steps)

- [x] **تدقيق واستيعاب نماذج التخزين لكافة الأنواع الستة وقصر المعرفة.**
- [x] **الإجابة التفصيلية على الأسئلة الستة بالبراهين ومواقع الأكواد.**
- [x] **إثبات سلامة النواة (Zero Core Mutation) ونجاح الاختبارات وتجميع TypeScript.**
- [ ] **الخطوة التالية (UX-02A.2):** تطوير المكون الموحد `UnifiedBuildStudioEntry.tsx` وتثبيته في `Build Studio - 03` في [DeveloperPortalDashboard.tsx](file:///d:/karmesh_githup/zoon-os-full/src/components/marketplace/DeveloperPortalDashboard.tsx)، وربطه بالاستوديوهات القائمة والمعالج دون أي فقد في الميزات الحالية أو المساس بـ `My Workspace`.
