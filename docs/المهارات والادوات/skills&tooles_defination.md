نعم، وهنا يوجد **فصل معماري مهم جدًا** حتى لا نبني C3.2 بطريقة خاطئة.

### 1. هل الـ Tools يجب أن تُبنى داخل الكود أم يمكن بناؤها من الواجهة؟

الجواب الصحيح في Zoon هو: **الاثنان، لكن كل واحد منهما له وظيفة مختلفة.**

نحن لا نريد أن تجعل الواجهة قادرة على كتابة كود تنفيذي حر، وفي الوقت نفسه لا نريد أن تكون كل أداة محصورة داخل TypeScript بحيث يحتاج المبرمج إلى تعديل الكور كل مرة.

الصورة الصحيحة هي:

```text
                BUSINESS / UI
                     │
                     ↓
             Tool Definition
                     │
          ┌──────────┴──────────┐
          │                     │
     DB Configuration      Platform Handler
          │                     │
          │               كود محصن داخلياً
          │                     │
          └──────────┬──────────┘
                     ↓
               Tool Gate
                     ↓
                  Execute
```

أي أن **تعريف الأداة يمكن أن يكون DB-driven ومن الواجهة**، بينما **التنفيذ الفعلي الآمن للمعالجة يظل داخل الكود المحصن**.

مثلاً Business Admin يستطيع من الواجهة إنشاء:

```text
Tool Name:
inventory_read

Description:
قراءة بيانات المخزون

Input Schema:
{
  warehouse_id: string,
  date: string
}

Allowed Agents:
inventory
accounting
```

ويُحفظ هذا في DB.

لكن الواجهة **لا تكتب**:

```typescript
async function inventoryRead(...) {
   // arbitrary code
}
```

ولا تستطيع أن تقول:

```text
handler = "execute arbitrary javascript"
```

بدون أن يكون هذا الـ Handler مسجلاً ومسموحاً به في Platform.

---

# 2. إذن ما معنى Tool Definition وTool Handler؟

هذه النقطة يجب تثبيتها دستوريًا.

لدينا:

```text
Tool
≠
Handler
```

### Tool Definition

هي **وصف الأداة**:

```text
name
display_name
description
input_schema
allowed agents
enabled
security classification
handler_id
```

وهذه مناسبة جدًا للـ DB والواجهة.

### Handler

هو **الكود الذي ينفذ العملية فعليًا**.

مثلاً:

```typescript
inventoryReadHandler()
```

وهذا يجب أن يبقى ضمن Platform Code الموثوق، وليس JavaScript يكتبه المستخدم من الـ UI.

لذلك يمكننا بناء **100 Tool في DB**، لكن قد تكون هذه الأدوات تستدعي مثلاً **20 Handler محصناً** مشتركاً.

مثال:

```text
Tool A: inventory_read
Tool B: attendance_read
Tool C: sales_read

        ↓
Handlers

inventoryHandler()
attendanceHandler()
salesHandler()
```

والـ Tool Definition هي التي تحدد:

```text
أي أداة؟
ما مدخلاتها؟
من يستطيع استخدامها؟
أي Handler مسجل ستستدعي؟
```

---

# 3. أما الـ Skills، فهنا يجب تصحيح الفكرة قليلاً

ما كتبته:

> SOP + Metadata + Instructions + Tool bindings

**نعم تقريبًا، لكن الـ Skill ليست "الحاكم التنفيذي" للأدوات بمعنى أنها لا تتجاوز الـ Tool Gate أو Policy.**

الأدق أن نقول:

> **Skill هي طبقة توجيه/معرفة إجرائية تنظّم كيف يستخدم الوكيل مجموعة من القدرات والأدوات لتحقيق هدف معين.**

مثلاً:

```text
Skill:
inventory-analysis
```

يمكن أن تحتوي:

```text
SOP
Instructions
Business Rules
Expected workflow
Tool bindings
Input expectations
Output expectations
```

فتصبح العلاقة:

```text
Agent
   ↓
Skill
   ↓
Tools
   ↓
Handlers
```

لكن **Skill لا تمنح صلاحية تنفيذ Tool من نفسها**.

---

# 4. من الحاكم على من؟

هذه أهم نقطة في المشروع كله.

أنا أوصي بتثبيت التسلسل التالي:

```text
               PLATFORM CONSTITUTION
                       │
                       ↓
                Security Policy
                       │
                       ↓
                Agent Role Policy
                       │
                       ↓
               Agent Assignment
                       │
                       ↓
                    Skill
                       │
                       ↓
                    Tool
                       │
                       ↓
                   Handler
                       │
                       ↓
                   Provider
```

لكن هناك فرق بين **الحكم الأمني** و**التوجيه التشغيلي**.

### أمنيًا

لا تستطيع Skill أن تقول:

```text
نفذ shell_command
```

إذا كان:

```text
ROLE_ABSOLUTE_FORBIDDEN
```

يمنعه.

إذن:

```text
Skill طلبت Tool
       ↓
Policy
       ↓
DENY
```

### تشغيليًا

الـ Skill تستطيع أن تقول:

```text
للقيام بتحليل المخزون:

1. اقرأ المخزون.
2. قارن الكميات.
3. احسب النقص.
4. أنشئ ملخصاً.
```

وهنا هي توجه **ترتيب استخدام الأدوات**.

---

# 5. مثال كامل

لنفترض أننا بنينا:

```text
Agent:
inventory_manager
```

ولدينا Skill:

```text
inventory_analysis
```

والـ Skill تقول:

```text
الهدف:
تحليل المخزون

Workflow:
1. inventory_read
2. inventory_compare
3. text_report
```

لدينا ثلاث أدوات:

```text
inventory_read
inventory_compare
text_report
```

ثم لكل Tool Handler:

```text
inventory_read
   → InventoryReadHandler

inventory_compare
   → InventoryCompareHandler

text_report
   → TextReportHandler
```

عند التشغيل:

```text
User Request
     ↓
Agent
     ↓
Skill
     ↓
"أحتاج inventory_read"
     ↓
Tool Gate
     ↓
هل Inventory Agent مخول؟
     ↓
هل هذه الأداة مسموحة؟
     ↓
هل الدور يسمح؟
     ↓
هل هناك Absolute Forbidden؟
     ↓
ALLOW
     ↓
Handler
     ↓
Database
```

إذن **Skill توجه، Tool تعرّف وتطلب التنفيذ، Policy تسمح أو تمنع، Handler ينفذ.**

---

# 6. والأهم: Skill لا يجب أن تصبح Workflow Engine بالخطأ

هناك خط رفيع هنا.

لو وضعنا داخل Skill:

```text
1. call tool A
2. call tool B
3. if result > 10 call tool C
4. loop 5 times
5. retry
```

فنحن بدأنا نحول Skill إلى **Pipeline/Workflow Engine**.

وهذا ليس بالضرورة خطأ، لكن عندها يجب أن يكون لدينا كيان منفصل:

```text
Skill
=
التوجيه والمعرفة الإجرائية

Workflow / Pipeline
=
التنفيذ الإجرائي الحتمي

Tool
=
قدرة تنفيذية منفردة

Handler
=
الكود المنفذ
```

وهذا في رأيي **أفضل معماريًا لـ Zoon**.

---

# 7. العلاقة التي أنصح بتثبيتها في C3.2

أقترح أن نعتمد هذه المعادلة:

```text
Agent
   ↓
Skill
   ↓
Tool Assignment
   ↓
Policy Evaluation
   ↓
Tool Gate
   ↓
Handler
   ↓
Provider / External System
```

والـ Workflow/Pipeline يكون طبقة مستقلة عند الحاجة:

```text
Agent
   ↓
Skill
   ↓
Workflow/Pipeline
   ├── Tool A
   ├── Tool B
   └── Tool C
```

وهذا مهم لأن عندنا أصلًا في مشروعك:

```text
Pipeline Engine
WorkflowBuilder
SOVEREIGN_HANDLER_LIBRARY
```

فلا ينبغي أن نضع وظائفها داخل Skill.

---

# 8. هل يمكن بناء Skill من الواجهة؟

**نعم، وبقوة.**

بل هذا جزء أساسي من هدف C3.

من الواجهة:

```text
Create Skill
 ├─ Name
 ├─ Description
 ├─ SOP
 ├─ Business Instructions
 ├─ Allowed Agents
 ├─ Allowed Tools
 └─ Output Expectations
```

وتُحفظ في DB.

لكن:

```text
Handler Code
```

يبقى في Platform.

---

# 9. هل يمكن بناء Tool من الواجهة؟

**نعم، ولكن Tool Definition فقط.**

مثلاً:

```text
Create Tool

Name: attendance_read
Description: قراءة سجلات الحضور
Input Schema: ...
Handler: attendance_read_handler
Allowed Agents: ...
```

ويُحفظ في DB.

لكن:

```text
attendance_read_handler
```

يجب أن يكون:

```text
Platform-registered Handler
```

ومحصنًا.

---

# 10. وهذا يجيب على السؤال الأهم

أنت لا تريد نظامًا:

```text
كل شيء في Code ❌
```

ولا:

```text
كل شيء يكتبه المستخدم في DB ويُنفذ ككود ❌
```

بل:

```text
Business-configurable
        +
Platform-secured
```

أي:

```text
                 ┌──────────────────────┐
                 │      BUSINESS        │
                 │                      │
                 │ Agents               │
                 │ Skills               │
                 │ Tool Definitions     │
                 │ Assignments          │
                 │ Routing              │
                 │ Swarms               │
                 └──────────┬───────────┘
                            ↓
                           DB
                            ↓
                 ┌──────────────────────┐
                 │     SECURE CORE      │
                 │                      │
                 │ Policy               │
                 │ Tool Gate            │
                 │ Handlers             │
                 │ Providers            │
                 │ Runtime              │
                 └──────────────────────┘
```

وهذا هو بالضبط الاتجاه الصحيح لـ **Agent Builder الذي نريد الوصول إليه**.

### الخلاصة المعمارية

**Skill ليست أداة، وليست Handler، وليست صلاحية.**

هي:

> **طبقة إرشاد إجرائي/دلالي تربط هدف الوكيل بالطريقة التي ينبغي أن يستخدم بها القدرات والأدوات.**

أما:

**Tool** = قدرة تنفيذية محددة + Schema + Policy Metadata + Handler Reference.

**Handler** = الكود الحقيقي المحصن.

**Policy/Tool Gate** = السلطة الأمنية النهائية.

**Pipeline/Workflow** = التنفيذ الإجرائي المركب عندما نحتاج ترتيبًا حتميًا متعدد الخطوات.

وأرى أن **هذا الفصل يجب أن يكون من أول الأشياء التي نثبتها رسميًا في C3.2 قبل أن يكتب المبرمجون أي كود جديد**.
