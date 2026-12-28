'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { fetchWithZoonSession } from '@/lib/auth/fetch-with-zoon-session';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PlatformOrganizationMembersPanel } from '@/domains/mother-core/PlatformOrganizationMembersPanel';

type OrganizationType = 'FREELANCER' | 'DEVELOPER_COMPANY' | 'CUSTOMER' | 'PLATFORM';
type OrganizationStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';

interface OrganizationSummary {
  organization_id: string;
  slug: string;
  name: string;
  organization_type: OrganizationType;
  status: OrganizationStatus;
  primary_owner_user_id: string | null;
  primary_owner_display_name: string | null;
  created_at: string;
  updated_at: string;
}

interface OrganizationRoleDetail {
  role_key: string;
  name: string;
  is_system: boolean;
  permissions: string[];
}

interface OrganizationDetail extends OrganizationSummary {
  active_membership_count: number;
  roles: OrganizationRoleDetail[];
}

interface OrganizationListResponse {
  organizations: OrganizationSummary[];
  next_cursor: string | null;
}

type RegistryState =
  | { kind: 'loading' }
  | { kind: 'denied'; status: 401 | 403; message: string }
  | { kind: 'unavailable'; message: string }
  | { kind: 'empty' }
  | { kind: 'data'; organizations: OrganizationSummary[]; nextCursor: string | null };

type DetailState =
  | { kind: 'idle' }
  | { kind: 'loading'; organizationId: string }
  | { kind: 'denied'; message: string }
  | { kind: 'not_found'; message: string }
  | { kind: 'unavailable'; message: string }
  | { kind: 'data'; organization: OrganizationDetail };

function formatOrganizationType(type: OrganizationType): string {
  switch (type) {
    case 'DEVELOPER_COMPANY':
      return 'شركة تطوير';
    case 'FREELANCER':
      return 'مطور مستقل';
    case 'CUSTOMER':
      return 'عميل';
    case 'PLATFORM':
      return 'المنصة';
  }
}

function formatOrganizationStatus(status: OrganizationStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'نشطة';
    case 'SUSPENDED':
      return 'معلّقة';
    case 'CLOSED':
      return 'مغلقة';
  }
}

function shortenId(value: string): string {
  return value.length > 18 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 10);
}

function fetchOrganizationsPage(cursor: string | null): Promise<Response> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return fetchWithZoonSession(`/api/platform/organizations${query}`, {
    method: 'GET',
    cache: 'no-store',
    headers: { accept: 'application/json' },
  });
}

function fetchOrganizationDetail(organizationId: string): Promise<Response> {
  return fetchWithZoonSession(
    `/api/platform/organizations/${encodeURIComponent(organizationId)}`,
    {
      method: 'GET',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    }
  );
}

export function PlatformOrganizationRegistry() {
  const [registryState, setRegistryState] = useState<RegistryState>({ kind: 'loading' });
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [detailState, setDetailState] = useState<DetailState>({ kind: 'idle' });
  const listInFlight = useRef(false);
  const detailInFlightId = useRef<string | null>(null);
  const initialLoadPromise = useRef<Promise<{ ok: boolean; status: number; payload: unknown }> | null>(null);

  const applyListResult = useCallback(
    (result: { ok: boolean; status: number; payload: unknown }) => {
      if (!result.ok) {
        if (result.status === 401) {
          setRegistryState({
            kind: 'denied',
            status: 401,
            message: 'يلزم تسجيل الدخول بحساب Zoon مخوّل لقراءة سجل المؤسسات.',
          });
          return;
        }
        if (result.status === 403) {
          setRegistryState({
            kind: 'denied',
            status: 403,
            message: 'لا تملك صلاحية قراءة سجل المؤسسات (platform.organizations.read).',
          });
          return;
        }
        setRegistryState({
          kind: 'unavailable',
          message:
            'سجل المؤسسات غير متاح حالياً من الخادم. تأكد من تهيئة قارئ المؤسسات (ZOON_ORG_READER_DATABASE_URL) وصلاحياته في قاعدة البيانات.',
        });
        return;
      }

      const data = result.payload as Partial<OrganizationListResponse>;
      if (!Array.isArray(data.organizations)) {
        setRegistryState({
          kind: 'unavailable',
          message: 'استجابة سجل المؤسسات غير صالحة. لم يتم عرض أي بيانات بديلة.',
        });
        return;
      }

      if (data.organizations.length === 0) {
        setRegistryState({ kind: 'empty' });
        return;
      }

      setRegistryState({
        kind: 'data',
        organizations: data.organizations,
        nextCursor: typeof data.next_cursor === 'string' ? data.next_cursor : null,
      });
    },
    []
  );

  useEffect(() => {
    let active = true;
    if (!initialLoadPromise.current) {
      listInFlight.current = true;
      initialLoadPromise.current = fetchOrganizationsPage(null)
        .then(async (response) => {
          const payload: unknown = await response.json().catch(() => ({}));
          return { ok: response.ok, status: response.status, payload };
        })
        .catch(() => ({ ok: false, status: 503, payload: {} }))
        .finally(() => {
          listInFlight.current = false;
        });
    }

    initialLoadPromise.current.then((result) => {
      if (!active) return;
      applyListResult(result);
    });

    return () => {
      active = false;
    };
  }, [applyListResult]);

  const reloadList = useCallback(async () => {
    if (listInFlight.current) return;
    listInFlight.current = true;
    setLoadMoreError(null);
    setRegistryState({ kind: 'loading' });
    setSelectedOrgId(null);
    setDetailState({ kind: 'idle' });
    try {
      const response = await fetchOrganizationsPage(null);
      const payload: unknown = await response.json().catch(() => ({}));
      applyListResult({ ok: response.ok, status: response.status, payload });
    } catch {
      setRegistryState({
        kind: 'unavailable',
        message: 'تعذر الاتصال بخدمة سجل المؤسسات. لم يتم عرض أي بيانات بديلة.',
      });
    } finally {
      listInFlight.current = false;
    }
  }, [applyListResult]);

  const loadMore = useCallback(async () => {
    if (registryState.kind !== 'data' || !registryState.nextCursor || listInFlight.current) {
      return;
    }
    listInFlight.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const response = await fetchOrganizationsPage(registryState.nextCursor);
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        setLoadMoreError(
          response.status === 401 || response.status === 403
            ? 'لا تملك صلاحية تحميل المزيد من المؤسسات.'
            : 'تعذر تحميل بقية سجل المؤسسات.'
        );
        return;
      }
      const data = payload as Partial<OrganizationListResponse>;
      if (!Array.isArray(data.organizations)) {
        setLoadMoreError('استجابة بقية سجل المؤسسات غير صالحة.');
        return;
      }
      setRegistryState((current) => {
        if (current.kind !== 'data') return current;
        const existingIds = new Set(current.organizations.map((org) => org.organization_id));
        const appended = data.organizations!.filter(
          (org) => !existingIds.has(org.organization_id)
        );
        return {
          kind: 'data',
          organizations: [...current.organizations, ...appended],
          nextCursor: typeof data.next_cursor === 'string' ? data.next_cursor : null,
        };
      });
    } catch {
      setLoadMoreError('تعذر الاتصال بخدمة سجل المؤسسات.');
    } finally {
      listInFlight.current = false;
      setLoadingMore(false);
    }
  }, [registryState]);

  const openDetails = useCallback(async (organizationId: string) => {
    if (detailInFlightId.current === organizationId) return;
    detailInFlightId.current = organizationId;
    setSelectedOrgId(organizationId);
    setDetailState({ kind: 'loading', organizationId });

    try {
      const response = await fetchOrganizationDetail(organizationId);
      const payload: unknown = await response.json().catch(() => ({}));
      if (detailInFlightId.current !== organizationId) return;

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setDetailState({
            kind: 'denied',
            message: 'غير مصرح لك بقراءة تفاصيل هذه المؤسسة.',
          });
          return;
        }
        if (response.status === 404) {
          setDetailState({
            kind: 'not_found',
            message: 'لم يُعثر على المؤسسة ضمن النطاق المصرح به.',
          });
          return;
        }
        setDetailState({
          kind: 'unavailable',
          message: 'تفاصيل المؤسسة غير متاحة حالياً من الخادم.',
        });
        return;
      }

      const data = payload as Partial<OrganizationDetail>;
      if (!data.organization_id || !Array.isArray(data.roles)) {
        setDetailState({
          kind: 'unavailable',
          message: 'استجابة تفاصيل المؤسسة غير صالحة.',
        });
        return;
      }

      setDetailState({
        kind: 'data',
        organization: data as OrganizationDetail,
      });
    } catch {
      if (detailInFlightId.current !== organizationId) return;
      setDetailState({
        kind: 'unavailable',
        message: 'تعذر الاتصال بخدمة تفاصيل المؤسسة.',
      });
    } finally {
      if (detailInFlightId.current === organizationId) {
        detailInFlightId.current = null;
      }
    }
  }, []);

  return (
    <section dir="rtl" className="mx-auto max-w-6xl space-y-4 px-4 pt-6 text-slate-100 md:px-8 md:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-widest text-emerald-300">ZOON · MOTHER CORE · B2</p>
          <h2 className="mt-1 text-xl font-black md:text-2xl">سجل المؤسسات المسجّلة</h2>
          <p className="mt-1 text-sm text-slate-400">
            قراءة خادمية حقيقية عبر مستودع معزول وصلاحية{' '}
            <bdi dir="ltr" className="font-mono text-xs text-slate-300">
              platform.organizations.read
            </bdi>
            .
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={registryState.kind === 'loading'}
          onClick={() => void reloadList()}
          className="border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800"
        >
          تحديث السجل
        </Button>
      </div>

      {registryState.kind === 'loading' && (
        <Card className="border-slate-800 bg-slate-900 text-slate-100">
          <CardContent className="p-8 text-center text-sm text-slate-400">
            جارٍ تحميل قائمة المؤسسات من الخادم…
          </CardContent>
        </Card>
      )}

      {registryState.kind === 'denied' && (
        <Card role="alert" className="border-amber-500/30 bg-amber-950/20 text-amber-200">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm leading-7">
            <span>{registryState.message}</span>
            {registryState.status === 401 && (
              <Link
                href="/sign-in"
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
              >
                تسجيل الدخول بحساب Zoon
              </Link>
            )}
          </CardContent>
        </Card>
      )}

      {registryState.kind === 'unavailable' && (
        <Card role="alert" className="border-red-500/30 bg-red-950/20 text-red-200">
          <CardContent className="space-y-1 p-5 text-sm leading-7">
            <p className="font-bold">خدمة قراءة المؤسسات غير متاحة (Fail-Closed)</p>
            <p className="text-red-200/80">{registryState.message}</p>
          </CardContent>
        </Card>
      )}

      {registryState.kind === 'empty' && (
        <Card className="border-slate-800 bg-slate-900 text-slate-100">
          <CardContent className="p-8 text-center text-sm text-slate-400">
            لا توجد مؤسسات مسجّلة حالياً في نطاق القراءة المعتمد.
          </CardContent>
        </Card>
      )}

      {registryState.kind === 'data' && (
        <div className="grid gap-6 lg:grid-cols-[1.15fr_.85fr]">
          <Card className="border-slate-800 bg-slate-900 text-slate-100">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">المؤسسات ({registryState.organizations.length})</CardTitle>
              <Badge className="border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
                بيانات حقيقية
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 p-0 pb-4">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-right text-sm">
                  <thead className="bg-slate-950/70 text-xs text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-semibold">الاسم</th>
                      <th className="px-4 py-3 font-semibold">النوع</th>
                      <th className="px-4 py-3 font-semibold">Slug</th>
                      <th className="px-4 py-3 font-semibold">المالك الأساسي</th>
                      <th className="px-4 py-3 font-semibold">الحالة</th>
                      <th className="px-4 py-3 font-semibold">إجراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {registryState.organizations.map((org) => {
                      const isSelected = selectedOrgId === org.organization_id;
                      return (
                        <tr
                          key={org.organization_id}
                          className={`border-t border-slate-800 ${isSelected ? 'bg-indigo-950/30' : ''}`}
                        >
                          <td className="px-4 py-3 font-semibold">{org.name}</td>
                          <td className="px-4 py-3 text-slate-300">
                            {formatOrganizationType(org.organization_type)}
                          </td>
                          <td dir="ltr" className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs text-slate-300">
                            {org.slug}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-300">
                            {org.primary_owner_display_name?.trim() ||
                              (org.primary_owner_user_id ? shortenId(org.primary_owner_user_id) : '—')}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-300">
                              {formatOrganizationStatus(org.status)}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void openDetails(org.organization_id)}
                              className={`whitespace-nowrap border-slate-700 bg-slate-900 text-xs text-slate-100 hover:bg-slate-800 hover:text-white ${
                                isSelected ? 'border-indigo-500/60 bg-indigo-950/60 text-indigo-100 hover:bg-indigo-900/60' : ''
                              }`}
                            >
                              عرض التفاصيل
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {loadMoreError && (
                <p role="alert" className="px-4 text-xs text-amber-300">
                  {loadMoreError}
                </p>
              )}
              {registryState.nextCursor && (
                <div className="px-4">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loadingMore}
                    onClick={() => void loadMore()}
                    className="border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white"
                  >
                    {loadingMore ? 'جارٍ تحميل المزيد…' : 'تحميل المزيد من المؤسسات'}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-900 text-slate-100">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">تفاصيل المؤسسة</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {detailState.kind === 'idle' && (
                <p className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-xs leading-6 text-slate-500">
                  اختر مؤسسة من القائمة لعرض تفاصيلها الكاملة وأدوارها المسجّلة.
                </p>
              )}

              {detailState.kind === 'loading' && (
                <p className="p-6 text-center text-xs text-slate-400">
                  جارٍ تحميل تفاصيل المؤسسة…
                </p>
              )}

              {(detailState.kind === 'denied' ||
                detailState.kind === 'not_found' ||
                detailState.kind === 'unavailable') && (
                <div
                  role="alert"
                  className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-4 text-xs leading-6 text-amber-200"
                >
                  {detailState.message}
                </div>
              )}

              {detailState.kind === 'data' && (
                <div className="space-y-4">
                  <dl className="space-y-2.5 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">الاسم</dt>
                      <dd className="mt-0.5 font-bold">{detailState.organization.name}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">المعرّف</dt>
                      <dd dir="ltr" className="mt-0.5 break-all text-right font-mono text-xs text-slate-300">
                        {detailState.organization.organization_id}
                      </dd>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <dt className="text-xs text-slate-500">النوع</dt>
                        <dd className="mt-0.5">
                          {formatOrganizationType(detailState.organization.organization_type)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">العضويات النشطة</dt>
                        <dd className="mt-0.5 font-bold">
                          {detailState.organization.active_membership_count}
                        </dd>
                      </div>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Slug</dt>
                      <dd dir="ltr" className="mt-0.5 text-right font-mono text-xs text-slate-300">
                        {detailState.organization.slug}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">المالك الأساسي</dt>
                      <dd className="mt-0.5">
                        {detailState.organization.primary_owner_display_name?.trim() || '—'}
                      </dd>
                      {detailState.organization.primary_owner_user_id && (
                        <dd dir="ltr" className="mt-0.5 break-all text-right font-mono text-xs text-slate-400">
                          {detailState.organization.primary_owner_user_id}
                        </dd>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs text-slate-400">
                      <div>
                        <dt className="text-slate-500">تاريخ الإنشاء</dt>
                        <dd dir="ltr" className="mt-0.5 text-right font-mono">
                          {formatDate(detailState.organization.created_at)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">آخر تحديث</dt>
                        <dd dir="ltr" className="mt-0.5 text-right font-mono">
                          {formatDate(detailState.organization.updated_at)}
                        </dd>
                      </div>
                    </div>
                  </dl>

                  <div className="space-y-2 border-t border-slate-800 pt-3">
                    <p className="text-xs font-bold text-slate-300">
                      الأدوار المسجّلة ({detailState.organization.roles.length})
                    </p>
                    {detailState.organization.roles.length === 0 ? (
                      <p className="text-xs text-slate-500">لا توجد أدوار مسجّلة.</p>
                    ) : (
                      <ul className="space-y-2">
                        {detailState.organization.roles.map((role) => (
                          <li
                            key={role.role_key}
                            className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-200">{role.name}</span>
                              <code dir="ltr" className="text-[11px] text-indigo-300">
                                {role.role_key}
                              </code>
                            </div>
                            {role.permissions.length > 0 && (
                              <p dir="ltr" className="mt-1.5 text-left font-mono text-[11px] text-slate-400">
                                {role.permissions.join(', ')}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <PlatformOrganizationMembersPanel
                    organizationId={detailState.organization.organization_id}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </section>
  );
}
