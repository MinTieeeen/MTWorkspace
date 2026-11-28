// Trạng thái của một lần đăng nhập Google: lưu trong cookie ký HMAC, ngắn hạn.
// `state` gửi sang Google là nonce ngẫu nhiên; callback chỉ chấp nhận khi nonce khớp cookie.

import { openJson, sanitizeNextPath, sealJson } from "./session-token";
import { parseCapabilities, type GoogleCapability } from "@/lib/connections/scopes";

export const OAUTH_COOKIE_NAME = "mt_oauth";
const OAUTH_TTL_MS = 10 * 60 * 1000;

export type OAuthMode = "login" | "link";

export interface OAuthState {
  nonce: string;
  mode: OAuthMode;
  next: string;
  exp: number;
  /** Quyền xin thêm trong lần này (Gmail, Lịch) */
  caps: GoogleCapability[];
  /** Email gợi ý (cấp thêm quyền cho đúng tài khoản) */
  hint?: string;
  /** Lần này đã ép hiện màn đồng ý (tránh lặp vô hạn khi Google không trả refresh token) */
  consent?: boolean;
  /** Gợi ý tên miền HCMUT */
  hd?: boolean;
}

function randomNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function createOAuthState(
  mode: OAuthMode,
  next: string | null,
  extra: { caps?: GoogleCapability[]; hint?: string; consent?: boolean; hd?: boolean } = {}
) {
  const state: OAuthState = {
    nonce: randomNonce(),
    mode,
    next: sanitizeNextPath(next),
    exp: Date.now() + OAUTH_TTL_MS,
    caps: extra.caps ?? [],
    hint: extra.hint,
    consent: extra.consent,
    hd: extra.hd,
  };
  return { state, cookieValue: await sealJson(state) };
}

/** Kiểm tra cookie trạng thái với `state` Google trả về; sai / hết hạn thì null */
export async function readOAuthState(
  cookieValue: string | undefined,
  returnedState: string | null
): Promise<OAuthState | null> {
  const s = await openJson<OAuthState>(cookieValue);
  if (!s || !returnedState || s.nonce !== returnedState || s.exp < Date.now()) return null;
  return {
    ...s,
    next: sanitizeNextPath(s.next),
    mode: s.mode === "link" ? "link" : "login",
    caps: parseCapabilities((s.caps ?? []).join(",")),
  };
}

export function oauthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/api/auth",
    maxAge: OAUTH_TTL_MS / 1000,
    secure: process.env.NODE_ENV === "production",
  };
}

/** Chính sách đăng ký người dùng mới (AUTH_ALLOWED_EMAILS, AUTH_ALLOWED_DOMAINS; để trống = mở) */
export function isSignupAllowed(email: string): boolean {
  const list = (v: string | undefined) =>
    (v ?? "")
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
  const emails = list(process.env.AUTH_ALLOWED_EMAILS);
  const domains = list(process.env.AUTH_ALLOWED_DOMAINS).map((d) => d.replace(/^@/, ""));
  if (emails.length === 0 && domains.length === 0) return true;
  const e = email.toLowerCase();
  return emails.includes(e) || domains.some((d) => e.endsWith(`@${d}`));
}
