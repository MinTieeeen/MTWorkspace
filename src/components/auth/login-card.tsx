"use client";

import { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/layout/logo";

const ERRORS: Record<string, string> = {
  config: "Hệ thống chưa cấu hình đăng nhập Google.",
  state: "Phiên đăng nhập đã quá hạn, vui lòng thử lại.",
  oauth_denied: "Bạn đã hủy đăng nhập.",
  not_allowed: "Tài khoản này chưa được cấp quyền sử dụng.",
  callback_failed: "Đăng nhập không thành công, vui lòng thử lại.",
  session_expired: "Phiên làm việc đã hết hạn, hãy đăng nhập lại.",
};

function GoogleG({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

export function LoginCard({
  next,
  error,
  configured,
}: {
  next: string;
  error: string | null;
  configured: boolean;
}) {
  const [pending, setPending] = useState(false);
  const message = !configured ? ERRORS.config : error ? ERRORS[error] ?? ERRORS.callback_failed : null;

  const signIn = () => {
    if (!configured || pending) return;
    setPending(true);
    const sp = new URLSearchParams({ mode: "login" });
    if (next !== "/") sp.set("next", next);
    window.location.assign(`/api/auth/google?${sp.toString()}`);
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <main className="mt-page w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <BrandLogo />
        </div>

        <section className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
          <h1 className="text-center font-display text-xl font-bold tracking-tight text-foreground">
            Đăng nhập
          </h1>

          {message && (
            <div
              role="alert"
              className="mt-5 flex gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger-fg animate-in fade-in duration-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          <button
            type="button"
            onClick={signIn}
            disabled={!configured || pending}
            className="mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-xl border bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-muted/50 disabled:pointer-events-none disabled:opacity-60"
          >
            {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : <GoogleG className="h-5 w-5" />}
            Đăng nhập bằng Google
          </button>
        </section>
      </main>
    </div>
  );
}
