'use client';

import React, { FormEvent, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

type OrganizationType = 'FREELANCER' | 'DEVELOPER_COMPANY';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function makeSlug(name: string) {
  return name.normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '') || 'organization';
}

export function OrganizationCreationPreview() {
  const [name, setName] = useState('');
  const [organizationType, setOrganizationType] = useState<OrganizationType>('DEVELOPER_COMPANY');
  const [ownerId, setOwnerId] = useState('');
  const [slug, setSlug] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [checked, setChecked] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [createdOrganization, setCreatedOrganization] = useState<Record<string, unknown> | null>(null);

  const normalizedName = useMemo(() => name.normalize('NFKC').trim().replace(/\s+/g, ' '), [name]);
  const effectiveSlug = slug.trim() ? slug.trim().toLowerCase() : makeSlug(normalizedName);

  async function submitCreation() {
    if (!preview || submitting) return;
    setSubmitting(true);
    setServerMessage(null);
    setCreatedOrganization(null);
    try {
      const response = await fetch('/api/platform/organizations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(preview),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const code = typeof payload.code === 'string' ? payload.code : 'REQUEST_FAILED';
        setServerMessage(response.status === 503
          ? 'خدمة إنشاء المؤسسات غير مفعّلة بعد على الخادم. لم يتم حفظ أي بيانات. سيظل الطلب آمناً ولن نعرض نجاحاً وهمياً.'
          : `تعذر إنشاء المؤسسة (${code}). لم يتم اعتماد الطلب.`);
        return;
      }
      setCreatedOrganization(payload);
      setServerMessage('أكد الخادم إنشاء المؤسسة.');
    } catch {
      setServerMessage('تعذر الاتصال بالخادم. لم يتم تأكيد إنشاء المؤسسة؛ أعد المحاولة لاحقاً باستخدام مفتاح منع التكرار نفسه.');
    } finally {
      setSubmitting(false);
    }
  }

  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: string[] = [];
    if (normalizedName.length < 2 || normalizedName.length > 120) next.push('اسم المؤسسة مطلوب (من 2 إلى 120 حرفاً).');
    if (!UUID_PATTERN.test(ownerId.trim())) next.push('أدخل المعرّف القانوني للمستخدم في Zoon بصيغة UUID.');
    if (idempotencyKey.trim().length < 16 || idempotencyKey.trim().length > 128 || !/^[A-Za-z0-9._:-]+$/.test(idempotencyKey.trim())) next.push('مفتاح منع التكرار يجب أن يكون من 16 إلى 128 حرفاً وألا يحتوي مسافات.');
    if (effectiveSlug.length < 2 || effectiveSlug.length > 48 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(effectiveSlug)) next.push('صيغة slug غير صحيحة.');
    setErrors(next);
    setChecked(next.length === 0);
    setServerMessage(null);
    setCreatedOrganization(null);
  }

  const preview = checked ? {
    name: normalizedName,
    organizationType,
    initialOwnerUserId: ownerId.trim().toLowerCase(),
    idempotencyKey: idempotencyKey.trim(),
    slug: effectiveSlug,
  } : null;

  return (
    <main dir="rtl" className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-widest text-indigo-300">ZOON · MOTHER CORE · B1</p>
            <h1 className="mt-2 text-2xl md:text-3xl font-black">تأسيس مؤسسة مطورين</h1>
            <p className="mt-2 text-sm text-slate-400">واجهة تجهيز طلب إنشاء المؤسسة والمالك الأول.</p>
          </div>
          <Badge className="border border-amber-500/40 bg-amber-500/10 text-amber-300">متصل بالـ API — الإنشاء مشروط بتفعيل الخدمة</Badge>
        </div>

        <Card className="border-amber-500/30 bg-amber-950/20 text-amber-100">
          <CardContent className="p-4 text-sm leading-7">
            تم ربط الواجهة بنقطة API الفعلية. الخادم ما زال في وضع الإيقاف الآمن (503) حتى اكتمال الكاتب والمعاملة والتدقيق ومنع التكرار؛ لذلك لن يتم حفظ بيانات حالياً، ولن يظهر نجاح إلا عند استلام تأكيد صريح من الخادم.
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_.9fr]">
          <Card className="border-slate-800 bg-slate-900 text-slate-100">
            <CardHeader><CardTitle className="text-lg">بيانات المؤسسة</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={validate} className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-semibold">اسم المؤسسة</label>
                  <Input value={name} onChange={(event) => { setName(event.target.value); setChecked(false); }} placeholder="مثال: Acme Automation" className="border-slate-700 bg-slate-950" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold">نوع المؤسسة</label>
                  <select value={organizationType} onChange={(event) => { setOrganizationType(event.target.value as OrganizationType); setChecked(false); }} className="w-full rounded-md border border-slate-700 bg-slate-950 p-2.5 text-sm">
                    <option value="DEVELOPER_COMPANY">شركة تطوير برمجيات</option>
                    <option value="FREELANCER">مطور مستقل</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold">معرّف المالك الأول في Zoon</label>
                  <Input value={ownerId} onChange={(event) => { setOwnerId(event.target.value); setChecked(false); }} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" dir="ltr" className="border-slate-700 bg-slate-950 font-mono text-left" />
                  <p className="text-xs text-slate-500">هذا هو canonical identity user ID، وليس البريد الإلكتروني أو Auth UUID.</p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold">Slug (اختياري)</label>
                  <Input value={slug} onChange={(event) => { setSlug(event.target.value); setChecked(false); }} placeholder={makeSlug(normalizedName) || 'acme-automation'} dir="ltr" className="border-slate-700 bg-slate-950 font-mono text-left" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold">مفتاح منع التكرار (Idempotency)</label>
                  <Input value={idempotencyKey} onChange={(event) => { setIdempotencyKey(event.target.value); setChecked(false); }} placeholder="request-key-000001" dir="ltr" className="border-slate-700 bg-slate-950 font-mono text-left" />
                </div>
                {errors.length > 0 && (
                  <div role="alert" className="rounded-lg border border-red-500/30 bg-red-950/30 p-3 text-sm text-red-200">
                    <ul className="list-disc space-y-1 pr-5">{errors.map((error) => <li key={error}>{error}</li>)}</ul>
                  </div>
                )}
                <Button type="submit" className="w-full bg-indigo-600 font-bold hover:bg-indigo-500">التحقق ومعاينة الطلب</Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-900 text-slate-100">
            <CardHeader><CardTitle className="text-lg">معاينة الطلب الموحّد</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {preview ? (
                <>
                  <Badge className="border border-emerald-500/40 bg-emerald-500/10 text-emerald-300">اجتاز تحقق الواجهة فقط</Badge>
                  <pre dir="ltr" className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs leading-6 text-emerald-200">{JSON.stringify(preview, null, 2)}</pre>
                  <p className="text-xs leading-6 text-slate-400">التحقق هنا لا يثبت وجود المالك أو نشاطه، ولا يفحص الصلاحيات، ولا يحجز slug، ولا يكتب أي بيانات.</p>
                </>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-700 p-8 text-center text-sm leading-7 text-slate-500">
                  أدخل البيانات ثم اضغط «التحقق ومعاينة الطلب». ستظهر هنا الصيغة التي ستُرسل لاحقاً إلى خدمة الإنشاء.
                </div>
              )}
              {preview && (
                <Button type="button" disabled={submitting} onClick={submitCreation} className="w-full bg-emerald-700 font-bold hover:bg-emerald-600 disabled:opacity-60">
                  {submitting ? 'جارٍ إرسال الطلب...' : 'إرسال طلب الإنشاء إلى الخادم'}
                </Button>
              )}
              {serverMessage && (
                <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-950/30 p-3 text-sm leading-6 text-amber-200">{serverMessage}</div>
              )}
              {createdOrganization && (
                <pre dir="ltr" className="overflow-x-auto rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3 text-xs text-emerald-200">{JSON.stringify(createdOrganization, null, 2)}</pre>
              )}
              <div className="space-y-2 border-t border-slate-800 pt-4 text-xs text-slate-400">
                <p className="font-bold text-slate-300">ما الذي سيُنشأ بعد تفعيل الخدمة؟</p>
                <ul className="list-disc space-y-1 pr-5">
                  <li>سجل المؤسسة.</li>
                  <li>عضوية المالك الأول.</li>
                  <li>الملكية الأساسية.</li>
                  <li>قوالب الأدوار وتعيين دور المالك.</li>
                  <li>سجل التدقيق وإيصال منع التكرار داخل معاملة واحدة.</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
