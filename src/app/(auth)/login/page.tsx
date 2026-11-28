import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginCard } from "@/components/auth/login-card";
import { getSessionUserId, isGoogleOAuthConfigured } from "@/lib/google-auth";
import { sanitizeNextPath } from "@/lib/auth/session-token";

export const metadata: Metadata = { title: "Đăng nhập" };
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const next = sanitizeNextPath(sp.next);

  // Đã đăng nhập (và người dùng còn tồn tại) thì vào thẳng trang cần đến
  if (await getSessionUserId().catch(() => null)) redirect(next);

  return (
    <LoginCard
      next={next}
      error={sp.error ?? null}
      configured={isGoogleOAuthConfigured()}
    />
  );
}
