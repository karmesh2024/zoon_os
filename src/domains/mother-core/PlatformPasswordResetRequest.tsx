"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { getZoonBrowserClient } from "@/lib/supabase/zoon-browser";

export function PlatformPasswordResetRequest() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || rateLimited) return;

    setMessage("");
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const supabase = getZoonBrowserClient();
      const redirectTo = new URL("/auth/recovery", window.location.origin).toString();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });

      if (error) {
        if (error.status === 429 || error.code === "over_email_send_rate_limit") {
          setRateLimited(true);
          setErrorMessage(
            "رفضت خدمة Zoon إرسال رسالة جديدة بسبب تجاوز حد الإرسال. أوقفنا المحاولة في هذه الصفحة لتجنب تكرار الطلبات؛ انتظر قبل المحاولة مجددًا."
          );
        } else {
          setErrorMessage("تعذر إرسال طلب الاستعادة. تحقق من إعداد Zoon Auth وحاول لاحقًا.");
        }
      } else {
        // Keep the response generic to avoid disclosing whether an email is registered.
        setMessage("إذا كان البريد مرتبطًا بحساب Zoon، فستصلك رسالة تحتوي على رابط آمن لإعادة تعيين كلمة المرور.");
      }
    } catch {
      setErrorMessage("تعذر الاتصال بخدمة Zoon Auth. تحقق من إعداد الاتصال وحاول لاحقًا.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-950 px-4 py-12 text-slate-100">
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center">
        <div className="mb-8 text-center">
          <p className="text-sm font-bold tracking-[0.25em] text-indigo-300">ZOON MOTHER CORE</p>
          <h1 className="mt-4 text-3xl font-black">استعادة كلمة المرور</h1>
          <p className="mt-3 text-sm leading-7 text-slate-400">
            أدخل بريد حساب Zoon الموجود لإرسال رابط استعادة آمن.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-semibold">البريد الإلكتروني</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-left outline-none focus:border-indigo-400"
              dir="ltr"
            />
          </div>

          {message ? <p role="status" className="rounded-xl border border-emerald-900 bg-emerald-950/50 px-4 py-3 text-sm leading-6 text-emerald-200">{message}</p> : null}
          {errorMessage ? <p role="alert" className="rounded-xl border border-rose-900 bg-rose-950/60 px-4 py-3 text-sm leading-6 text-rose-200">{errorMessage}</p> : null}

          <button
            type="submit"
            disabled={isSubmitting || rateLimited || !email.trim()}
            className="w-full rounded-xl bg-indigo-500 px-4 py-3 font-bold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting
              ? "جارٍ إرسال الطلب..."
              : rateLimited
                ? "تم إيقاف المحاولة مؤقتًا"
                : "إرسال رابط الاستعادة"}
          </button>

          <p className="text-center text-xs leading-6 text-slate-500">
            لا يوجد تسجيل ذاتي أو إنشاء حساب من هذه الصفحة.
          </p>
          <p className="text-center text-sm text-slate-400">
            <Link href="/sign-in" className="text-indigo-300 hover:text-indigo-200">العودة إلى تسجيل الدخول</Link>
          </p>
        </form>
      </div>
    </main>
  );
}
