"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getZoonBrowserClient } from "@/lib/supabase/zoon-browser";

function recoveryErrorMessage(code: string | null): string {
  if (code === "otp_expired") {
    return "رابط الاستعادة انتهت صلاحيته أو سبق استخدامه. اطلب رابطًا جديدًا وافتح أحدث رسالة مرة واحدة.";
  }
  if (code === "access_denied") {
    return "رفضت خدمة Zoon التحقق من رابط الاستعادة. اطلب رابطًا جديدًا، وتأكد من فتح أحدث رسالة.";
  }
  return "تعذر التحقق من رابط الاستعادة. اطلب رابطًا جديدًا وحاول مرة أخرى.";
}

export function PlatformPasswordRecovery() {
  const router = useRouter();
  const recoveryAttempt = useRef<Promise<void> | null>(null);
  const [ready, setReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    async function establishRecoverySession(): Promise<void> {
      const currentUrl = new URL(window.location.href);
      const query = currentUrl.searchParams;
      const fragment = new URLSearchParams(currentUrl.hash.replace(/^#/, ""));

      // Supabase can return errors in either the query string or URL fragment.
      const readParam = (key: string) => query.get(key) ?? fragment.get(key);
      const error = readParam("error");
      const errorCode = readParam("error_code");
      const code = query.get("code");
      const accessToken = readParam("access_token");
      const refreshToken = readParam("refresh_token");
      const recoveryType = readParam("type");

      // Remove one-time credentials and provider error details from browser history.
      if (currentUrl.search || currentUrl.hash) {
        window.history.replaceState(window.history.state, "", currentUrl.pathname);
      }

      if (error || errorCode) {
        throw new Error(recoveryErrorMessage(errorCode));
      }

      const supabase = getZoonBrowserClient();

      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          throw new Error("تعذر إكمال التحقق من رابط الاستعادة. افتح أحدث رابط في المتصفح نفسه الذي طلبت منه الاستعادة، أو اطلب رابطًا جديدًا.");
        }
      } else if (recoveryType === "recovery" && accessToken && refreshToken) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (sessionError) {
          throw new Error("تعذر إنشاء جلسة الاستعادة. اطلب رابطًا جديدًا وحاول مرة واحدة.");
        }
      } else {
        throw new Error("لم يتم العثور على بيانات تحقق صالحة في رابط الاستعادة. اطلب رابطًا جديدًا.");
      }

      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user) {
        throw new Error("لم تكتمل جلسة الاستعادة بصورة موثوقة. اطلب رابطًا جديدًا.");
      }
    }

    // Share one exchange promise across React Strict Mode effect replays.
    if (!recoveryAttempt.current) {
      recoveryAttempt.current = establishRecoverySession();
    }

    void recoveryAttempt.current.then(
      () => {
        if (active) setReady(true);
      },
      (error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "تعذر التحقق من رابط الاستعادة."
          );
        }
      }
    );

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    if (password.length < 12) {
      setErrorMessage("يجب أن تتكون كلمة المرور من 12 حرفًا على الأقل.");
      return;
    }
    if (password !== confirmation) {
      setErrorMessage("كلمتا المرور غير متطابقتين.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = getZoonBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMessage("تعذر تحديث كلمة المرور. اطلب رابط استعادة جديدًا إذا انتهت صلاحية الجلسة.");
        return;
      }

      await supabase.auth.signOut();
      router.replace("/sign-in?password-reset=success");
      router.refresh();
    } catch {
      setErrorMessage("تعذر إكمال تحديث كلمة المرور. حاول مرة أخرى.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-950 px-4 py-12 text-slate-100">
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center">
        <div className="mb-8 text-center">
          <p className="text-sm font-bold tracking-[0.25em] text-indigo-300">ZOON MOTHER CORE</p>
          <h1 className="mt-4 text-3xl font-black">تعيين كلمة مرور جديدة</h1>
          <p className="mt-3 text-sm leading-7 text-slate-400">
            أكمل التحقق من رابط Zoon ثم عيّن كلمة مرور جديدة لحسابك.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
          {!ready && !errorMessage ? (
            <p role="status" className="text-sm text-slate-300">جارٍ التحقق من رابط الاستعادة...</p>
          ) : null}

          {ready ? (
            <>
              <div>
                <label htmlFor="new-password" className="mb-2 block text-sm font-semibold">كلمة المرور الجديدة</label>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-left outline-none focus:border-indigo-400"
                  dir="ltr"
                />
              </div>
              <div>
                <label htmlFor="confirm-password" className="mb-2 block text-sm font-semibold">تأكيد كلمة المرور</label>
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  required
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-left outline-none focus:border-indigo-400"
                  dir="ltr"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting || !password || !confirmation}
                className="w-full rounded-xl bg-indigo-500 px-4 py-3 font-bold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? "جارٍ تحديث كلمة المرور..." : "حفظ كلمة المرور الجديدة"}
              </button>
            </>
          ) : null}

          {errorMessage ? (
            <p role="alert" className="rounded-xl border border-rose-900 bg-rose-950/60 px-4 py-3 text-sm leading-6 text-rose-200">
              {errorMessage}
            </p>
          ) : null}

          <p className="text-center text-xs leading-6 text-slate-500">
            هذه الصفحة لا تنشئ حسابات؛ إنها تحدّث كلمة مرور حساب Zoon موجود بعد التحقق من رابط الاستعادة.
          </p>
        </form>
      </div>
    </main>
  );
}
