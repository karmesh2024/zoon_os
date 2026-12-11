'use client';

import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

type OrganizationType = 'FREELANCER' | 'DEVELOPER_COMPANY';

interface DirectoryUser {
  user_id: string;
  status: 'ACTIVE';
  display_name: string | null;
}

interface DirectoryResponse {
  users: DirectoryUser[];
  next_cursor: string | null;
}

interface CreatedOrganization {
  organizationId: string;
  slug: string;
  name: string;
  organizationType: OrganizationType;
  initialOwnerUserId: string;
}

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

function shortenId(value: string) {
  return value.length > 18 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;
}

export function OrganizationCreationPreview() {
  const [name, setName] = useState('');
  const [organizationType, setOrganizationType] = useState<OrganizationType>('DEVELOPER_COMPANY');
  const [ownerId, setOwnerId] = useState('');
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([]);
  const [directoryCursor, setDirectoryCursor] = useState<string | null>(null);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryLoadingMore, setDirectoryLoadingMore] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [directoryReloadToken, setDirectoryReloadToken] = useState(0);
  const [slug, setSlug] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [checked, setChecked] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [createdOrganization, setCreatedOrganization] = useState<CreatedOrganization | null>(null);

  const normalizedName = useMemo(() => name.normalize('NFKC').trim().replace(/\s+/g, ' '), [name]);
  const effectiveSlug = slug.trim() ? slug.trim().toLowerCase() : makeSlug(normalizedName);
  const selectedOwner = directoryUsers.find((user) => user.user_id === ownerId) ?? null;

  useEffect(() => {
    let active = true;

    fetch('/api/platform/users/directory', {
      method: 'GET',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(response.status === 403
            ? 'لا تملك صلاحية قراءة دليل المستخدمين.'
            : response.status === 401
              ? 'سجّل الدخول بحساب Zoon مخوّل لقراءة دليل المستخدمين.'
              : 'دليل المستخدمين غير متاح. تحقق من إعداد قارئ قاعدة البيانات.');
        }
        return payload as DirectoryResponse;
      })
      .then((data) => {
        if (!active) return;
        if (!Array.isArray(data.users)) throw new Error('استجابة دليل المستخدمين غير صالحة.');
        setDirectoryUsers(data.users);
        setDirectoryCursor(typeof data.next_cursor === 'string' ? data.next_cursor : null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setDirectoryError(error instanceof Error ? error.message : 'تعذر تحميل دليل المستخدمين.');
      })
      .finally(() => {
        if (active) setDirectoryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [directoryReloadToken]);

  async function loadMoreUsers() {
    if (!directoryCursor || directoryLoadingMore) return;
    setDirectoryLoadingMore(true);
    setDirectoryError(null);
    try {
      const response = await fetch(
        `/api/platform/users/directory?cursor=${encodeURIComponent(directoryCursor)}`,
        { method: 'GET', cache: 'no-store', headers: { accept: 'application/json' } }
      );
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error('تعذر تحميل بقية دليل المستخدمين.');
      const data = payload as DirectoryResponse;
      if (!Array.isArray(data.users)) throw new Error('استجابة دليل المستخدمين غير صالحة.');
      setDirectoryUsers((current) => [...current, ...data.users]);
      setDirectoryCursor(typeof data.next_cursor === 'string' ? data.next_cursor : null);
    } catch (error) {
      setDirectoryError(error instanceof Error ? error.message : 'تعذر تحميل بقية المستخدمين.');
    } finally {
      setDirectoryLoadingMore(false);
    }
  }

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
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        const result = payload as { code?: unknown };
        const code = typeof result.code === 'string' ? result.code : 'REQUEST_FAILED';
        const messages: Record<string, string> = {
          IDEMPOTENCY_CONFLICT: 'مفتاح منع التكرار مستخدم لطلب مختلف. أنشئ مفتاحاً جديداً.',
          INITIAL_OWNER_NOT_ACTIVE: 'المستخدم المختار لم يعد نشطاً. حدّث دليل المستخدمين واختر مستخدماً نشطاً.',
          PLATFORM_AUTHORITY_REQUIRED: 'الحساب الحالي لا يملك صلاحية تنفيذ العملية.',
          ORGANIZATION_CREATION_UNAVAILABLE: 'خدمة الإنشاء غير متاحة حالياً. لم يتم تأكيد أي حفظ.',
        };
        setServerMessage(messages[code] ?? `تعذر إنشاء المؤسسة (${code}). لم يتم اعتماد الطلب.`);
        return;
      }
      const created = payload as CreatedOrganization;
      if (!UUID_PATTERN.test(created.organizationId ?? '') || !created.slug) {
        setServerMessage('وصل رد غير مكتمل من الخادم؛ لم نعرض تأكيداً غير موثوق.');
        return;
      }
      setCreatedOrganization(created);
      setServerMessage('تم إنشاء المؤسسة وتأكيد حفظها في قاعدة بيانات Zoon.');
    } catch {
      setServerMessage('تعذر الاتصال بالخادم. لم يتم تأكيد إنشاء المؤسسة؛ أعد المحاولة باستخدام مفتاح منع التكرار نفسه.');
    } finally {
      setSubmitting(false);
    }
  }

  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: string[] = [];
    if (normalizedName.length < 2 || normalizedName.length > 120) next.push('اسم المؤسسة مطلوب (من 2 إلى 120 حرفاً).');
    if (!UUID_PATTERN.test(ownerId) || !selectedOwner) next.push('اختر المالك الأول من دليل المستخدمين النشطين.');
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
    initialOwnerUserId: ownerId,
    idempotencyKey: idempotencyKey.trim(),
    slug: effectiveSlug,
  } : null;

  return (
    <main dir="rtl" className="min-h-screen bg-slate-950 p-4 text-slate-100 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-widest text-indigo-300">ZOON · MOTHER CORE · B1</p>
            <h1 className="mt-2 text-2xl font-black md:text-3xl">تأسيس مؤسسة مطورين</h1>
            <p className="mt-2 text-sm text-slate-400">تسجيل المؤسسة وربط مالكها الأول بهوية Zoon موثقة.</p>
          </div>
          <Badge className="border border-indigo-500/40 bg-indigo-500/10 text-indigo-200">نموذج متصل بخدمات Zoon</Badge>
        </header>

        <section className="grid gap-3 md:grid-cols-3">
          <Card className="border-slate-800 bg-slate-900 text-slate-100">
            <CardContent className="p-4">
              <p className="text-xs text-slate-400">مصدر المالك</p>
              <p className="mt-1 font-bold">دليل الهوية النشط</p>
              <p className="mt-1 text-xs text-slate-500">لا يقبل Auth UUID أو هوية يرسلها المتصفح كمرجع موثوق.</p>
            </CardContent>
          </Card>
          <Card className="border-slate-800 bg-slate-900 text-slate-100">
            <CardContent className="p-4">
              <p className="text-xs text-slate-400">حد المعاملة</p>
              <p className="mt-1 font-bold">إنشاء ذري واحد</p>
              <p className="mt-1 text-xs text-slate-500">المؤسسة والمالك والأدوار والتدقيق ومنع التكرار.</p>
            </CardContent>
          </Card>
          <Card className="border-slate-800 bg-slate-900 text-slate-100">
            <CardContent className="p-4">
              <p className="text-xs text-slate-400">حماية التكرار</p>
              <p className="mt-1 font-bold">Idempotency</p>
              <p className="mt-1 text-xs text-slate-500">إعادة الطلب لا تنشئ مؤسسة ثانية بالمفتاح نفسه.</p>
            </CardContent>
          </Card>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_.9fr]">
          <Card className="border-slate-800 bg-slate-900 text-slate-100">
            <CardHeader><CardTitle className="text-lg">بيانات المؤسسة والمالك</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={validate} className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="organization-name" className="text-sm font-semibold">اسم المؤسسة</label>
                  <Input id="organization-name" value={name} onChange={(event) => { setName(event.target.value); setChecked(false); }} placeholder="مثال: Acme Automation" className="border-slate-700 bg-slate-950" />
                  <p className="text-xs text-slate-500">من 2 إلى 120 حرفاً. سيتم توحيد المسافات والمحارف قبل الحفظ.</p>
                </div>
                <div className="space-y-2">
                  <label htmlFor="organization-type" className="text-sm font-semibold">نوع الكيان</label>
                  <select id="organization-type" value={organizationType} onChange={(event) => { setOrganizationType(event.target.value as OrganizationType); setChecked(false); }} className="w-full rounded-md border border-slate-700 bg-slate-950 p-2.5 text-sm">
                    <option value="DEVELOPER_COMPANY">شركة تطوير برمجيات</option>
                    <option value="FREELANCER">مطور مستقل</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="organization-owner" className="text-sm font-semibold">المالك الأول</label>
                    <span className="text-xs text-slate-500">{directoryLoading ? 'جارٍ تحميل الدليل…' : `${directoryUsers.length} مستخدم نشط محمّل`}</span>
                  </div>
                  <select id="organization-owner" value={ownerId} onChange={(event) => { setOwnerId(event.target.value); setChecked(false); }} disabled={directoryLoading || directoryUsers.length === 0} className="w-full rounded-md border border-slate-700 bg-slate-950 p-2.5 text-sm disabled:opacity-50">
                    <option value="">اختر مستخدماً نشطاً من دليل Zoon</option>
                    {directoryUsers.map((user) => (
                      <option key={user.user_id} value={user.user_id}>
                        {(user.display_name?.trim() || 'مستخدم بدون اسم') + ' · ' + shortenId(user.user_id)}
                      </option>
                    ))}
                  </select>
                  {directoryError && (
                    <div role="alert" className="space-y-2 text-xs leading-6 text-amber-300">
                      <p>{directoryError}</p>
                      <Button type="button" size="sm" variant="outline" disabled={directoryLoading} onClick={() => { setDirectoryError(null); setDirectoryLoading(true); setDirectoryReloadToken((value) => value + 1); }} className="border-slate-700">
                        إعادة تحميل دليل المستخدمين
                      </Button>
                    </div>
                  )}
                  {directoryCursor && (
                    <Button type="button" variant="outline" size="sm" disabled={directoryLoadingMore} onClick={loadMoreUsers} className="border-slate-700">
                      {directoryLoadingMore ? 'جارٍ تحميل المزيد…' : 'تحميل المزيد من المستخدمين'}
                    </Button>
                  )}
                  {selectedOwner && <p dir="ltr" className="break-all text-left font-mono text-xs text-slate-500">{selectedOwner.user_id}</p>}
                  <p className="text-xs text-slate-500">الاختيار من الدليل المعتمد فقط؛ الخادم يعيد التحقق من نشاط المالك قبل الإنشاء.</p>
                </div>
                <div className="space-y-2">
                  <label htmlFor="organization-slug" className="text-sm font-semibold">المعرّف المختصر (Slug — اختياري)</label>
                  <Input id="organization-slug" value={slug} onChange={(event) => { setSlug(event.target.value); setChecked(false); }} placeholder={makeSlug(normalizedName) || 'acme-automation'} dir="ltr" className="border-slate-700 bg-slate-950 font-mono text-left" />
                  <p className="text-xs text-slate-500">يُقترح تلقائياً من الاسم، وتُعالج تعارضات الحجز داخل قاعدة البيانات.</p>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="organization-idempotency" className="text-sm font-semibold">مفتاح منع التكرار</label>
                    <Button type="button" size="sm" variant="outline" className="border-slate-700" onClick={() => { setIdempotencyKey(globalThis.crypto.randomUUID()); setChecked(false); }}>
                      توليد مفتاح
                    </Button>
                  </div>
                  <Input id="organization-idempotency" value={idempotencyKey} onChange={(event) => { setIdempotencyKey(event.target.value); setChecked(false); }} placeholder="اضغط توليد مفتاح" dir="ltr" className="border-slate-700 bg-slate-950 font-mono text-left" />
                  <p className="text-xs text-slate-500">احتفظ بالمفتاح نفسه عند إعادة محاولة الطلب ذاته.</p>
                </div>
                {errors.length > 0 && (
                  <div role="alert" className="rounded-lg border border-red-500/30 bg-red-950/30 p-3 text-sm text-red-200">
                    <ul className="list-disc space-y-1 pr-5">{errors.map((error) => <li key={error}>{error}</li>)}</ul>
                  </div>
                )}
                <Button type="submit" disabled={directoryLoading || !selectedOwner} className="w-full bg-indigo-600 font-bold hover:bg-indigo-500 disabled:opacity-50">التحقق ومعاينة الطلب</Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-900 text-slate-100">
            <CardHeader><CardTitle className="text-lg">مراجعة واعتماد الطلب</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {preview ? (
                <>
                  <Badge className="border border-emerald-500/40 bg-emerald-500/10 text-emerald-300">اجتاز تحقق المدخلات</Badge>
                  <dl className="space-y-3 text-sm">
                    <div><dt className="text-xs text-slate-500">اسم المؤسسة</dt><dd className="mt-1 font-semibold">{preview.name}</dd></div>
                    <div><dt className="text-xs text-slate-500">نوع الكيان</dt><dd className="mt-1">{preview.organizationType === 'DEVELOPER_COMPANY' ? 'شركة تطوير برمجيات' : 'مطور مستقل'}</dd></div>
                    <div><dt className="text-xs text-slate-500">المالك الأول</dt><dd className="mt-1">{selectedOwner?.display_name || 'مستخدم بدون اسم'}</dd><dd dir="ltr" className="mt-1 break-all text-left font-mono text-xs text-slate-400">{preview.initialOwnerUserId}</dd></div>
                    <div><dt className="text-xs text-slate-500">Slug المقترح</dt><dd dir="ltr" className="mt-1 text-left font-mono">{preview.slug}</dd></div>
                    <div><dt className="text-xs text-slate-500">مفتاح منع التكرار</dt><dd dir="ltr" className="mt-1 break-all text-left font-mono text-xs">{preview.idempotencyKey}</dd></div>
                  </dl>
                  <section className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                    <p className="text-sm font-bold text-slate-200">الأدوار التي سيُنشئها النظام</p>
                    {organizationType === 'FREELANCER' ? (
                      <div className="mt-2">
                        <p className="text-sm">مالك مستقل <code className="text-xs text-indigo-300">FREELANCER_OWNER</code></p>
                        <p className="mt-1 text-xs leading-6 text-slate-500">إدارة المؤسسة والعضويات وقراءة الأصول والإصدارات.</p>
                      </div>
                    ) : (
                      <ul className="mt-2 space-y-2 text-sm">
                        <li><span className="font-semibold">مالك المطورين <code className="text-xs text-indigo-300">DEVELOPER_OWNER</code></span><p className="text-xs text-slate-500">إدارة المؤسسة والعضويات وقراءة الأصول والإصدارات.</p></li>
                        <li><span className="font-semibold">مدير المطورين <code className="text-xs text-indigo-300">DEVELOPER_ADMIN</code></span><p className="text-xs text-slate-500">إدارة المؤسسة والعضويات وقراءة الأصول والإصدارات، دون نقل الملكية.</p></li>
                        <li><span className="font-semibold">مهندس <code className="text-xs text-indigo-300">DEVELOPER_ENGINEER</code></span><p className="text-xs text-slate-500">قراءة الأصول فقط.</p></li>
                        <li><span className="font-semibold">ناشر <code className="text-xs text-indigo-300">DEVELOPER_PUBLISHER</code></span><p className="text-xs text-slate-500">قراءة الأصول والإصدارات فقط.</p></li>
                        <li><span className="font-semibold">مدقق <code className="text-xs text-indigo-300">DEVELOPER_AUDITOR</code></span><p className="text-xs text-slate-500">قراءة الأصول وأدلة الإصدارات فقط.</p></li>
                      </ul>
                    )}
                    <p className="mt-3 border-t border-slate-800 pt-2 text-xs leading-6 text-slate-500">لا يمنح أي دور هنا صلاحية النشر أو التوقيع أو التنفيذ أو النشر التشغيلي (Deploy) أو الموافقة.</p>
                  </section>
                  <p className="text-xs leading-6 text-slate-400">هذه معاينة للطلب فقط. الحفظ النهائي لا يحدث إلا بعد تحقق الخادم والصلاحيات وقبول معاملة PostgreSQL كاملة.</p>
                  <Button type="button" disabled={submitting} onClick={submitCreation} className="w-full bg-emerald-700 font-bold hover:bg-emerald-600 disabled:opacity-60">
                    {submitting ? 'جارٍ إنشاء المؤسسة…' : 'تأكيد وإنشاء المؤسسة'}
                  </Button>
                </>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-700 p-8 text-center text-sm leading-7 text-slate-500">
                  أكمل بيانات المؤسسة واختر مالكاً من دليل المستخدمين، ثم راجع الطلب قبل إرساله.
                </div>
              )}
              {serverMessage && (
                <div role="status" className={`rounded-lg border p-3 text-sm leading-6 ${createdOrganization ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-200' : 'border-amber-500/30 bg-amber-950/30 text-amber-200'}`}>{serverMessage}</div>
              )}
              {createdOrganization && (
                <section className="space-y-3 rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-4">
                  <p className="font-bold text-emerald-200">بيانات المؤسسة المنشأة</p>
                  <dl className="space-y-2 text-sm">
                    <div><dt className="text-xs text-emerald-300/70">الاسم</dt><dd>{createdOrganization.name}</dd></div>
                    <div><dt className="text-xs text-emerald-300/70">المعرّف</dt><dd dir="ltr" className="break-all text-left font-mono text-xs">{createdOrganization.organizationId}</dd></div>
                    <div><dt className="text-xs text-emerald-300/70">Slug</dt><dd dir="ltr" className="text-left font-mono">{createdOrganization.slug}</dd></div>
                    <div><dt className="text-xs text-emerald-300/70">نوع المؤسسة</dt><dd>{createdOrganization.organizationType}</dd></div>
                  </dl>
                </section>
              )}
              <div className="space-y-2 border-t border-slate-800 pt-4 text-xs leading-6 text-slate-400">
                <p className="font-bold text-slate-300">ما الذي تنفذه المعاملة الواحدة؟</p>
                <ul className="list-disc space-y-1 pr-5">
                  <li>سجل المؤسسة وحجز المعرّف المختصر.</li>
                  <li>عضوية المالك والملكية الأساسية النشطة.</li>
                  <li>قوالب الأدوار والصلاحيات المناسبة لنوع المؤسسة.</li>
                  <li>سجل التدقيق غير القابل للتعديل.</li>
                  <li>إيصال منع التكرار مع التراجع الكامل عند أي فشل.</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
