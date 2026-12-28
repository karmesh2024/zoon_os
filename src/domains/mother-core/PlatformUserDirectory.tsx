'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { fetchWithZoonSession } from '@/lib/auth/fetch-with-zoon-session';

interface DirectoryUser {
  user_id: string;
  status: 'ACTIVE';
  display_name: string | null;
}

interface DirectoryResponse {
  users: DirectoryUser[];
  next_cursor: string | null;
}

function getDirectoryError(status: number): string {
  if (status === 401) return 'يلزم تسجيل الدخول بحساب Zoon مخوّل.';
  if (status === 403) return 'لا تملك الصلاحيات اللازمة لعرض دليل المستخدمين.';
  return 'دليل المستخدمين غير متاح حالياً. تحقق من إعداد قارئ قاعدة البيانات وصلاحياته.';
}

function fetchDirectoryPage(pageCursor: string | null): Promise<Response> {
  const query = pageCursor ? `?cursor=${encodeURIComponent(pageCursor)}` : '';
  return fetchWithZoonSession(`/api/platform/users/directory${query}`, {
    method: 'GET',
    cache: 'no-store',
    headers: { accept: 'application/json' },
  });
}

export function PlatformUserDirectory() {
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [previousCursors, setPreviousCursors] = useState<Array<string | null>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const requestInFlight = useRef(false);
  const initialPagePromise = useRef<Promise<{ ok: boolean; status: number; payload: unknown }> | null>(null);

  const loadPage = useCallback(async (pageCursor: string | null) => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setLoading(true);
    setError(null);
    setAuthRequired(false);
    try {
      const response = await fetchDirectoryPage(pageCursor);
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        setAuthRequired(response.status === 401);
        setError(getDirectoryError(response.status));
        setUsers([]);
        setNextCursor(null);
        return;
      }
      const data = payload as DirectoryResponse;
      if (!Array.isArray(data.users)) {
        throw new Error('INVALID_DIRECTORY_RESPONSE');
      }
      setUsers(data.users);
      setNextCursor(typeof data.next_cursor === 'string' ? data.next_cursor : null);
      setCursor(pageCursor);
    } catch {
      setUsers([]);
      setNextCursor(null);
      setError('تعذر الاتصال بدليل المستخدمين. حاول مرة أخرى.');
    } finally {
      requestInFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!initialPagePromise.current) {
      requestInFlight.current = true;
      initialPagePromise.current = fetchDirectoryPage(null)
        .then(async (response) => {
          const payload: unknown = await response.json().catch(() => ({}));
          return { ok: response.ok, status: response.status, payload };
        })
        .finally(() => {
          requestInFlight.current = false;
        });
    }

    initialPagePromise.current
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setAuthRequired(result.status === 401);
          setError(getDirectoryError(result.status));
          setUsers([]);
          setNextCursor(null);
          return;
        }
        const data = result.payload as DirectoryResponse;
        if (!Array.isArray(data.users)) {
          throw new Error('INVALID_DIRECTORY_RESPONSE');
        }
        setAuthRequired(false);
        setUsers(data.users);
        setNextCursor(typeof data.next_cursor === 'string' ? data.next_cursor : null);
        setCursor(null);
      })
      .catch(() => {
        if (!active) return;
        setUsers([]);
        setNextCursor(null);
        setError('تعذر الاتصال بدليل المستخدمين. حاول مرة أخرى.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main dir="rtl" className="min-h-screen bg-slate-950 p-4 text-slate-100 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-widest text-indigo-300">ZOON · MOTHER CORE · B1</p>
            <h1 className="mt-2 text-2xl font-black md:text-3xl">دليل مستخدمي المنصة</h1>
            <p className="mt-2 text-sm text-slate-400">عرض سجلات الهوية النشطة فقط، دون بيانات تسجيل الدخول أو البريد الإلكتروني.</p>
          </div>
          <button type="button" onClick={() => void loadPage(cursor)} disabled={loading} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-bold hover:bg-slate-800 disabled:opacity-50">
            تحديث القائمة
          </button>
        </header>

        {error && (
          <section role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 text-sm leading-7 text-amber-200">
            <span>{error}</span>
            {authRequired && (
              <Link
                href="/sign-in"
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
              >
                تسجيل الدخول بحساب Zoon
              </Link>
            )}
          </section>
        )}

        <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
            <h2 className="font-bold">المستخدمون النشطون</h2>
            <span className="text-xs text-slate-400">{loading ? 'جارٍ التحميل…' : `${users.length} مستخدم في الصفحة`}</span>
          </div>
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-400">جارٍ تحميل دليل المستخدمين من الخادم…</div>
          ) : error ? (
            <div className="p-10 text-center text-sm text-slate-500">لا توجد بيانات تجريبية بديلة. ستظهر السجلات بعد إتاحة المصدر المعتمد.</div>
          ) : users.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">لا توجد سجلات نشطة في هذه الصفحة.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-right text-sm">
                <thead className="bg-slate-950/70 text-xs text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-semibold">الاسم الظاهر</th>
                    <th className="px-4 py-3 font-semibold">المعرّف القانوني</th>
                    <th className="px-4 py-3 font-semibold">الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.user_id} className="border-t border-slate-800">
                      <td className="px-4 py-3">{user.display_name?.trim() || '—'}</td>
                      <td dir="ltr" className="px-4 py-3 text-left font-mono text-xs text-slate-400">{user.user_id}</td>
                      <td className="px-4 py-3"><span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300">نشط</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <footer className="flex items-center justify-between border-t border-slate-800 px-4 py-3">
            <div className="flex gap-2">
              <button type="button" onClick={() => { setPreviousCursors([]); void loadPage(null); }} disabled={loading || cursor === null} className="rounded-md px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-30">الصفحة الأولى</button>
              <button type="button" onClick={() => { const previous = previousCursors[previousCursors.length - 1]; if (previousCursors.length > 0) { setPreviousCursors((items) => items.slice(0, -1)); void loadPage(previous ?? null); } }} disabled={loading || previousCursors.length === 0} className="rounded-md px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-30">السابق</button>
            </div>
            <button type="button" onClick={() => { if (nextCursor) { setPreviousCursors((items) => [...items, cursor]); void loadPage(nextCursor); } }} disabled={loading || !nextCursor} className="rounded-md bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-30">التالي</button>
          </footer>
        </section>
      </div>
    </main>
  );
}
