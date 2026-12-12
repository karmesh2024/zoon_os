"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getZoonBrowserClient } from "@/lib/supabase/zoon-browser";

export function PlatformSignIn() {
  const router = useRouter();
  const [passwordResetSuccess, setPasswordResetSuccess] = useState(false);

  useEffect(() => {
    setPasswordResetSuccess(new URLSearchParams(window.location.search).get("password-reset") === "success");
  }, []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const supabase = getZoonBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage("تعذر تسجيل الدخول. تحقق من البريد الإلكتروني وكلمة المرور، أو من إعداد Zoon Auth.");
        return;
      }

      router.replace("/mother-core/users");
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "تعذر الاتصال بخدمة تسجيل الدخول في Zoon."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-950 px-4 py-12 text-slate-100">
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center">
        <div className="mb-8 text-center">
          <p className="text-sm font-bold tracking-[0.25em] text-indigo-300">ZOON MOTHER CORE</p>
          <h1 className="mt-4 text-3xl font-black">تسجيل الدخول</h1>
          <p className="mt-3 text-sm leading-7 text-slate-400">
            دخول آمن بحساب Zoon المعتمد للوصول إلى إدارة المنصة.
          </p>
        </div>

        {passwordResetSuccess ? (
          <p role="status" className="mb-4 rounded-xl border border-emerald-900 bg-emerald-950/50 px-4 py-3 text-sm text-emerald-200">تم تحديث كلمة المرور. يمكنك تسجيل الدخول الآن.</p>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-semibold">البريد الإلكتروني</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-left outline-none focus:border-indigo-400"
              dir="ltr"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-semibold">كلمة المرور</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-left outline-none focus:border-indigo-400"
              dir="ltr"
            />
          </div>

          {errorMessage ? (
            <p role="alert" className="rounded-xl border border-rose-900 bg-rose-950/60 px-4 py-3 text-sm leading-6 text-rose-200">
              {errorMessage}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isSubmitting || !email.trim() || !password}
            className="w-full rounded-xl bg-indigo-500 px-4 py-3 font-bold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? "جارٍ التحقق..." : "دخول إلى Mother Core"}
          </button>

          <p className="text-center text-sm text-indigo-300">
            <Link href="/forgot-password" className="hover:text-indigo-200">نسيت كلمة المرور؟</Link>
          </p>

          <p className="text-center text-xs leading-6 text-slate-500">
            لا يوجد تسجيل ذاتي أو إنشاء حساب من هذه الصفحة. تستخدم فقط حسابات Zoon الموجودة.
          </p>
        </form>
      </div>
    </main>
  );
}
