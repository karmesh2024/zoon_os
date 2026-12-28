'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { fetchWithZoonSession } from '@/lib/auth/fetch-with-zoon-session';
import { Button } from '@/components/ui/button';

type MembershipStatus = 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'LEFT' | 'REVOKED';

interface MemberRole {
  role_key: string;
  name: string;
  is_system: boolean;
  assigned_at: string;
}

interface OrganizationMember {
  membership_id: string;
  user_id: string;
  display_name: string | null;
  status: MembershipStatus;
  is_primary_owner: boolean;
  joined_at: string | null;
  ended_at: string | null;
  roles: MemberRole[];
}

interface MembersResponse {
  organization_id: string;
  members: OrganizationMember[];
  next_cursor: string | null;
}

type MembersState =
  | { kind: 'loading' }
  | { kind: 'denied'; status: 401 | 403; message: string }
  | { kind: 'unavailable'; message: string }
  | { kind: 'empty' }
  | { kind: 'data'; members: OrganizationMember[]; nextCursor: string | null };

function formatMembershipStatus(status: MembershipStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'نشطة';
    case 'INVITED':
      return 'مدعوة';
    case 'SUSPENDED':
      return 'معلّقة';
    case 'LEFT':
      return 'مغادرة';
    case 'REVOKED':
      return 'مسحوبة';
  }
}

function membershipStatusClass(status: MembershipStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
    case 'INVITED':
      return 'border-sky-500/30 bg-sky-500/10 text-sky-300';
    case 'SUSPENDED':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
    case 'LEFT':
    case 'REVOKED':
      return 'border-slate-600/50 bg-slate-800/80 text-slate-300';
  }
}

function shortenId(value: string): string {
  return value.length > 18 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 10);
}

function fetchMembersPage(
  organizationId: string,
  cursor: string | null
): Promise<Response> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return fetchWithZoonSession(
    `/api/platform/organizations/${encodeURIComponent(organizationId)}/members${query}`,
    {
      method: 'GET',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    }
  );
}

export function PlatformOrganizationMembersPanel({
  organizationId,
}: {
  organizationId: string;
}) {
  const [state, setState] = useState<MembersState>({ kind: 'loading' });
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const activeOrgRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);

  const applyResult = useCallback(
    (result: { ok: boolean; status: number; payload: unknown }) => {
      if (!result.ok) {
        if (result.status === 401) {
          setState({
            kind: 'denied',
            status: 401,
            message: 'يلزم تسجيل الدخول بحساب Zoon مخوّل لقراءة أعضاء المؤسسة.',
          });
          return;
        }
        if (result.status === 403) {
          setState({
            kind: 'denied',
            status: 403,
            message: 'لا تملك صلاحية قراءة أعضاء المؤسسة (platform.organizations.read).',
          });
          return;
        }
        if (result.status === 404) {
          setState({
            kind: 'unavailable',
            message: 'تعذر العثور على المؤسسة ضمن النطاق المصرح به.',
          });
          return;
        }
        setState({
          kind: 'unavailable',
          message: 'تعذر قراءة قائمة الأعضاء حالياً من الخادم. لم يتم عرض أي بيانات بديلة.',
        });
        return;
      }

      const data = result.payload as Partial<MembersResponse>;
      if (!Array.isArray(data.members)) {
        setState({
          kind: 'unavailable',
          message: 'استجابة قائمة الأعضاء غير صالحة. لم يتم عرض أي بيانات بديلة.',
        });
        return;
      }

      if (data.members.length === 0) {
        setState({ kind: 'empty' });
        return;
      }

      setState({
        kind: 'data',
        members: data.members,
        nextCursor: typeof data.next_cursor === 'string' ? data.next_cursor : null,
      });
    },
    []
  );

  useEffect(() => {
    let active = true;
    activeOrgRef.current = organizationId;
    inFlightRef.current = true;

    const load = async () => {
      setState({ kind: 'loading' });
      setLoadMoreError(null);
      try {
        const response = await fetchMembersPage(organizationId, null);
        const payload: unknown = await response.json().catch(() => ({}));
        if (!active || activeOrgRef.current !== organizationId) return;
        applyResult({ ok: response.ok, status: response.status, payload });
      } catch {
        if (!active || activeOrgRef.current !== organizationId) return;
        setState({
          kind: 'unavailable',
          message: 'تعذر الاتصال بخدمة أعضاء المؤسسة. لم يتم عرض أي بيانات بديلة.',
        });
      } finally {
        if (activeOrgRef.current === organizationId) {
          inFlightRef.current = false;
        }
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [organizationId, applyResult]);

  const reload = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoadMoreError(null);
    setState({ kind: 'loading' });
    try {
      const response = await fetchMembersPage(organizationId, null);
      const payload: unknown = await response.json().catch(() => ({}));
      if (activeOrgRef.current !== organizationId) return;
      applyResult({ ok: response.ok, status: response.status, payload });
    } catch {
      if (activeOrgRef.current !== organizationId) return;
      setState({
        kind: 'unavailable',
        message: 'تعذر الاتصال بخدمة أعضاء المؤسسة. لم يتم عرض أي بيانات بديلة.',
      });
    } finally {
      if (activeOrgRef.current === organizationId) {
        inFlightRef.current = false;
      }
    }
  }, [organizationId, applyResult]);

  const loadMore = useCallback(async () => {
    if (state.kind !== 'data' || !state.nextCursor || inFlightRef.current) return;
    inFlightRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const response = await fetchMembersPage(organizationId, state.nextCursor);
      const payload: unknown = await response.json().catch(() => ({}));
      if (activeOrgRef.current !== organizationId) return;
      if (!response.ok) {
        setLoadMoreError(
          response.status === 401 || response.status === 403
            ? 'لا تملك صلاحية تحميل المزيد من الأعضاء.'
            : 'تعذر تحميل بقية قائمة الأعضاء.'
        );
        return;
      }
      const data = payload as Partial<MembersResponse>;
      if (!Array.isArray(data.members)) {
        setLoadMoreError('استجابة بقية قائمة الأعضاء غير صالحة.');
        return;
      }
      setState((current) => {
        if (current.kind !== 'data') return current;
        const seen = new Set(current.members.map((m) => m.membership_id));
        const appended = data.members!.filter((m) => !seen.has(m.membership_id));
        return {
          kind: 'data',
          members: [...current.members, ...appended],
          nextCursor: typeof data.next_cursor === 'string' ? data.next_cursor : null,
        };
      });
    } catch {
      if (activeOrgRef.current !== organizationId) return;
      setLoadMoreError('تعذر الاتصال بخدمة أعضاء المؤسسة.');
    } finally {
      if (activeOrgRef.current === organizationId) {
        inFlightRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [organizationId, state]);

  return (
    <div className="space-y-2 border-t border-slate-800 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-slate-300">
          الأعضاء المسجّلون
          {state.kind === 'data' ? ` (${state.members.length})` : ''}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={state.kind === 'loading'}
          onClick={() => void reload()}
          className="h-7 border-slate-700 bg-slate-900 px-2.5 text-[11px] text-slate-100 hover:bg-slate-800 hover:text-white"
        >
          تحديث الأعضاء
        </Button>
      </div>

      {state.kind === 'loading' && (
        <p className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-center text-xs text-slate-400">
          جارٍ تحميل أعضاء المؤسسة…
        </p>
      )}

      {state.kind === 'denied' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 text-xs text-amber-200"
        >
          <span>{state.message}</span>
          {state.status === 401 && (
            <Link
              href="/sign-in"
              className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-500"
            >
              تسجيل الدخول بحساب Zoon
            </Link>
          )}
        </div>
      )}

      {state.kind === 'unavailable' && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-950/20 p-3 text-xs text-red-200"
        >
          {state.message}
        </div>
      )}

      {state.kind === 'empty' && (
        <p className="rounded-lg border border-dashed border-slate-700 p-3 text-center text-xs text-slate-500">
          لا توجد عضويات مسجّلة لهذه المؤسسة حالياً.
        </p>
      )}

      {state.kind === 'data' && (
        <div className="space-y-2">
          <ul className="space-y-2">
            {state.members.map((member) => (
              <li
                key={member.membership_id}
                className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-100">
                        {member.display_name?.trim() || shortenId(member.user_id)}
                      </span>
                      {member.is_primary_owner && (
                        <span className="rounded-full border border-indigo-500/40 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-200">
                          المالك الأساسي
                        </span>
                      )}
                    </div>
                    <p
                      dir="ltr"
                      className="break-all text-right font-mono text-[11px] text-slate-400"
                    >
                      {member.user_id}
                    </p>
                  </div>
                  <span
                    className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] ${membershipStatusClass(
                      member.status
                    )}`}
                  >
                    {formatMembershipStatus(member.status)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
                  <div>
                    <span className="text-slate-500">تاريخ الانضمام: </span>
                    <bdi dir="ltr" className="font-mono">
                      {formatDate(member.joined_at)}
                    </bdi>
                  </div>
                  <div>
                    <span className="text-slate-500">تاريخ الانتهاء: </span>
                    <bdi dir="ltr" className="font-mono">
                      {formatDate(member.ended_at)}
                    </bdi>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {member.roles.length === 0 ? (
                    <span className="text-[11px] text-slate-500">
                      لا توجد أدوار نشطة مسندة.
                    </span>
                  ) : (
                    member.roles.map((role) => (
                      <span
                        key={role.role_key}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-200"
                      >
                        <bdi dir="ltr" className="font-mono text-indigo-300">
                          {role.role_key}
                        </bdi>
                      </span>
                    ))
                  )}
                </div>
              </li>
            ))}
          </ul>

          {loadMoreError && (
            <p role="alert" className="text-[11px] text-amber-300">
              {loadMoreError}
            </p>
          )}

          {state.nextCursor && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loadingMore}
              onClick={() => void loadMore()}
              className="border-slate-700 bg-slate-900 text-xs text-slate-100 hover:bg-slate-800 hover:text-white"
            >
              {loadingMore ? 'جارٍ تحميل المزيد…' : 'تحميل المزيد من الأعضاء'}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
