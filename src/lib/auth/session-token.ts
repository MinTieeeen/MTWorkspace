// Ký / xác minh cookie phiên `mt_session` bằng Web Crypto (HMAC-SHA256).
// Chạy được cả ở middleware (edge) lẫn route handler (Node). Định dạng: base64url(JSON).base64url(sig)

import { PUBLIC_DEV_SECRET, readSecret } from "./secrets";

export const SESSION_COOKIE_NAME = "mt_session";
/** Thời hạn phiên */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 ngày
/** Còn ít hơn ngần này thì tự gia hạn khi người dùng còn hoạt động */
export const SESSION_RENEW_BEFORE_MS = 7 * 24 * 3600 * 1000;

export interface SessionClaims {
  userId: string;
  iat: number;
  exp: number;
}

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let keyCache: { secret: string; key: CryptoKey } | null = null;

async function hmacKey(): Promise<CryptoKey> {
  const secret = readSecret("SESSION_SECRET", PUBLIC_DEV_SECRET);
  if (keyCache?.secret === secret) return keyCache.key;
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
  keyCache = { secret, key };
  return key;
}

/** Ký một chuỗi bất kỳ (dùng chung cho cookie phiên và cookie trạng thái OAuth) */
export async function signValue(payload: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(), enc.encode(payload));
  return b64url(new Uint8Array(sig));
}

/** Đóng gói object JSON có chữ ký: `payload.signature` */
export async function sealJson(obj: unknown): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify(obj)));
  return `${payload}.${await signValue(payload)}`;
}

/** Mở gói đã ký; sai chữ ký hoặc hỏng thì null */
export async function openJson<T>(token: string | undefined | null): Promise<T | null> {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  try {
    const ok = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(),
      fromB64url(sig) as BufferSource,
      enc.encode(payload)
    );
    if (!ok) return null;
    return JSON.parse(new TextDecoder().decode(fromB64url(payload))) as T;
  } catch {
    return null;
  }
}

export async function createSessionCookieValue(userId: string): Promise<string> {
  const iat = Date.now();
  return sealJson({ userId, iat, exp: iat + SESSION_MAX_AGE_SECONDS * 1000 });
}

/** Xác minh chữ ký và hạn; token cũ chưa có `exp` thì tính từ `iat` */
export async function verifySessionCookieValue(
  token: string | undefined | null
): Promise<SessionClaims | null> {
  const c = await openJson<{ userId?: unknown; iat?: unknown; exp?: unknown }>(token);
  if (!c || typeof c.userId !== "string" || !c.userId) return null;
  const iat = typeof c.iat === "number" ? c.iat : 0;
  const exp =
    typeof c.exp === "number" ? c.exp : iat ? iat + SESSION_MAX_AGE_SECONDS * 1000 : 0;
  if (!exp || exp < Date.now()) return null;
  return { userId: c.userId, iat, exp };
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  };
}

/**
 * Chỉ nhận đường dẫn nội bộ để quay lại sau đăng nhập (chống chuyển hướng ra trang ngoài).
 * Bỏ qua /login và /api.
 */
export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next || typeof next !== "string") return "/";
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (/[\r\n]/.test(next)) return "/";
  try {
    const u = new URL(next, "http://local.invalid");
    if (u.origin !== "http://local.invalid") return "/";
    if (u.pathname === "/login" || u.pathname.startsWith("/api/")) return "/";
    return u.pathname + u.search + u.hash;
  } catch {
    return "/";
  }
}
