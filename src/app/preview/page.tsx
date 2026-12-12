'use client';

import Link from 'next/link';

const previewSections = [
  { id: 'mother-core', number: '01', title: 'Mother Core', subtitle: 'القيادة العليا للمنصة', description: 'نظرة عامة على الهوية المؤسسية، الحوكمة، المؤسسات، الصلاحيات، وسجل القرارات.', tone: 'from-indigo-500/20 to-violet-500/5', accent: 'text-indigo-300' },
  { id: 'developer', number: '02', title: 'Developer Platform', subtitle: 'منصة المطورين', description: 'مساحة شركات البرمجيات والمطورين لإدارة المنتجات والحزم والإصدارات والتكاملات.', tone: 'from-cyan-500/20 to-blue-500/5', accent: 'text-cyan-300' },
  { id: 'business', number: '03', title: 'Business Domain', subtitle: 'بيئة الأعمال المؤسسية', description: 'تصور للأقسام والموظفين الرقميين والسياسات وطلبات التنفيذ ومراجعة النتائج.', tone: 'from-emerald-500/20 to-teal-500/5', accent: 'text-emerald-300' },
  { id: 'execution', number: '04', title: 'Execution & Governance', subtitle: 'التنفيذ والحوكمة', description: 'عرض مفاهيمي لمسارات العمل والمهام والموافقات والأدلة وسجل التدقيق.', tone: 'from-amber-500/20 to-orange-500/5', accent: 'text-amber-300' },
] as const;

const previewMetrics = [
  { label: 'المؤسسات', value: '—', note: 'تظهر بعد ربط البيانات' },
  { label: 'المستخدمون', value: '—', note: 'بيانات حقيقية محمية' },
  { label: 'مسارات التنفيذ', value: '—', note: 'لا توجد عمليات في المعاينة' },
  { label: 'حالة المنصة', value: 'PREVIEW', note: 'عرض واجهات فقط' },
] as const;

export default function PreviewPage() {
  return (
    <main dir="rtl" className="min-h-screen overflow-hidden bg-[#070b18] text-slate-100">
      <div className="pointer-events-none fixed inset-0 opacity-40" aria-hidden="true">
        <div className="absolute -right-40 -top-40 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl" />
        <div className="absolute -bottom-48 -left-32 h-[32rem] w-[32rem] rounded-full bg-cyan-500/10 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <Link href="/preview" className="flex items-center gap-3" aria-label="Zoon Preview home">
            <span className="grid h-11 w-11 place-items-center rounded-2xl border border-indigo-300/20 bg-indigo-400/10 text-lg font-black text-indigo-200">Z</span>
            <span>
              <span className="block text-lg font-black tracking-[0.18em]">ZOON</span>
              <span className="block text-[10px] font-semibold tracking-[0.22em] text-slate-400">ENTERPRISE AGENT EXECUTION OS</span>
            </span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-amber-300/10 px-3 py-1.5 text-xs font-bold text-amber-200">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
              وضع المعاينة — دون تسجيل دخول
            </span>
            <Link href="/sign-in" className="rounded-xl border border-white/15 px-4 py-2 text-sm font-bold text-slate-200 transition hover:border-indigo-300/50 hover:bg-white/5">
              تسجيل الدخول
            </Link>
          </div>
        </header>

        <section className="grid gap-10 py-14 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:py-20">
          <div>
            <p className="mb-4 text-xs font-black tracking-[0.24em] text-indigo-300">THE CONTROL PLANE FOR DIGITAL WORK</p>
            <h1 className="max-w-3xl text-4xl font-black leading-tight sm:text-5xl lg:text-6xl">
              منصة واحدة لإدارة
              <span className="block bg-gradient-to-l from-cyan-200 via-indigo-200 to-violet-300 bg-clip-text text-transparent">العمل الرقمي وتنفيذه</span>
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-slate-300 sm:text-lg">
              Zoon تربط الحوكمة والفرق الرقمية والمطورين ومسارات التنفيذ ضمن بنية مؤسسية موحدة، مع إبقاء القرار والصلاحيات والأدلة تحت سيطرة المؤسسة.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#modules" className="rounded-xl bg-indigo-500 px-5 py-3 text-sm font-black text-white shadow-lg shadow-indigo-950/40 transition hover:bg-indigo-400">
                استكشف مكونات المنصة
              </a>
              <a href="#security" className="rounded-xl border border-white/15 px-5 py-3 text-sm font-bold text-slate-200 transition hover:bg-white/5">
                حدود وضع المعاينة
              </a>
            </div>
          </div>

          <div className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-5 shadow-2xl shadow-black/30 backdrop-blur">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <p className="text-xs font-bold text-slate-400">PLATFORM OVERVIEW</p>
                <h2 className="mt-1 text-lg font-black">لوحة المنصة</h2>
              </div>
              <span className="rounded-lg border border-amber-300/20 bg-amber-300/10 px-2.5 py-1 text-[10px] font-black tracking-wider text-amber-200">STATIC PREVIEW</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {previewMetrics.map((metric) => (
                <div key={metric.label} className="rounded-2xl border border-white/10 bg-[#0c1327] p-4">
                  <p className="text-xs font-semibold text-slate-400">{metric.label}</p>
                  <p className="mt-3 text-2xl font-black tracking-wide text-white">{metric.value}</p>
                  <p className="mt-1 text-[10px] leading-5 text-slate-500">{metric.note}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-2xl border border-indigo-300/15 bg-indigo-400/[0.07] p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-indigo-100">بنية موحدة — Modular Monolith</span>
                <span className="text-xs text-emerald-300">●</span>
              </div>
              <p className="mt-2 text-xs leading-6 text-slate-400">نواة مركزية، نطاقات أعمال مستقلة منطقيًا، وحدود صلاحيات واضحة — دون تفكيك إلى Microservices.</p>
            </div>
          </div>
        </section>

        <section id="modules" className="scroll-mt-8 py-8">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-black tracking-[0.2em] text-indigo-300">PLATFORM MODULES</p>
              <h2 className="mt-2 text-2xl font-black sm:text-3xl">مكونات Zoon</h2>
            </div>
            <p className="max-w-xl text-sm leading-7 text-slate-400">هذه بطاقات تعريفية للواجهات والمسؤوليات. لا تتصل ببيانات تشغيلية ولا تنفذ إجراءات.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {previewSections.map((section) => (
              <article key={section.id} id={section.id} className={`rounded-3xl border border-white/10 bg-gradient-to-br ${section.tone} p-6 transition hover:border-white/20`}>
                <div className="flex items-start justify-between gap-4">
                  <span className={`text-xs font-black tracking-[0.2em] ${section.accent}`}>{section.number} / MODULE</span>
                  <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[10px] font-bold text-slate-300">واجهة تصورية</span>
                </div>
                <h3 className="mt-7 text-xl font-black" dir="ltr">{section.title}</h3>
                <p className="mt-1 text-sm font-bold text-slate-300">{section.subtitle}</p>
                <p className="mt-4 max-w-xl text-sm leading-7 text-slate-400">{section.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="security" className="my-12 rounded-3xl border border-emerald-300/15 bg-emerald-300/[0.05] p-6 sm:p-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-start">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-emerald-200/20 bg-emerald-200/10 text-xl text-emerald-200" aria-hidden="true">盾</div>
            <div className="flex-1">
              <h2 className="text-xl font-black text-emerald-100">المعاينة لا تمنح أي صلاحيات</h2>
              <p className="mt-3 max-w-4xl text-sm leading-7 text-slate-300">
                هذه الصفحة تعرض محتوى ثابتًا فقط. لا تستعلم عن المستخدمين أو المؤسسات، ولا تستدعي واجهات API، ولا تنشئ أو تعدّل أو توافق أو تشغّل أي شيء. تبقى صفحات Mother Core التشغيلية وواجهات API محمية بالمصادقة والصلاحيات كما هي.
              </p>
              <div className="mt-5 flex flex-wrap gap-2 text-xs font-bold">
                <span className="rounded-lg border border-emerald-200/15 bg-black/20 px-3 py-2 text-emerald-100">لا توجد بيانات حقيقية</span>
                <span className="rounded-lg border border-emerald-200/15 bg-black/20 px-3 py-2 text-emerald-100">لا توجد عمليات كتابة</span>
                <span className="rounded-lg border border-emerald-200/15 bg-black/20 px-3 py-2 text-emerald-100">لا توجد صلاحيات إدارية</span>
              </div>
            </div>
          </div>
        </section>

        <footer className="flex flex-col justify-between gap-3 border-t border-white/10 py-7 text-xs text-slate-500 sm:flex-row">
          <span>© Zoon OS — Preview Environment</span>
          <span>المعاينة منفصلة عن بيئة التشغيل والبيانات المعتمدة.</span>
        </footer>
      </div>
    </main>
  );
}
