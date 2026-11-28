import { cookies } from "next/headers";
import { prisma } from "./prisma";
import {
  CAPABILITY_SCOPES,
  GOOGLE_BASE_SCOPES,
  hasCapability,
  type GoogleCapability,
} from "./connections/scopes";
import {
  SESSION_COOKIE_NAME,
  verifySessionCookieValue,
} from "./auth/session-token";

export {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from "./auth/session-token";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://www.googleapis.com/oauth2/v3/userinfo";

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
}

/**
 * userId của phiên hiện tại, hoặc null nếu không có / hết hạn / sai chữ ký /
 * người dùng không còn tồn tại (vd sau khi reset database).
 */
export async function getSessionUserId(): Promise<string | null> {
  const cookieStore = await cookies();
  const claims = await verifySessionCookieValue(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!claims) return null;
  const user = await prisma.user
    .findUnique({ where: { id: claims.userId }, select: { id: true } })
    .catch(() => null);
  return user?.id ?? null;
}

export interface GoogleAuthUrlOptions {
  /** Giá trị `state` (nonce chống giả mạo, xem /api/auth/google) */
  state: string;
  /** Gợi ý tên miền tài khoản, vd "hcmut.edu.vn" */
  hostedDomain?: string;
  /** Quyền cần thêm ngoài tên/email (xin tăng dần) */
  capabilities?: GoogleCapability[];
  /** Gợi ý tài khoản (email) khi cấp thêm quyền cho đúng tài khoản đã liên kết */
  loginHint?: string;
  /** Bắt Google hiện lại màn đồng ý để cấp refresh token (khi chưa có) */
  forceConsent?: boolean;
}

export function buildGoogleAuthUrl({
  state,
  hostedDomain,
  capabilities = [],
  loginHint,
  forceConsent = false,
}: GoogleAuthUrlOptions): string {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ||
    "http://localhost:3000/api/auth/google/callback";

  const scope = [...GOOGLE_BASE_SCOPES, ...capabilities.map((c) => CAPABILITY_SCOPES[c])].join(" ");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope,
    access_type: "offline",
    // Giữ các quyền đã cấp trước đó, chỉ hỏi thêm quyền mới
    include_granted_scopes: "true",
    state,
  });
  // Chỉ hiện màn đồng ý khi thật sự cần (cấp refresh token); bình thường chỉ chọn tài khoản
  const prompt = [forceConsent && "consent", !loginHint && "select_account"].filter(Boolean).join(" ");
  if (prompt) params.set("prompt", prompt);
  if (loginHint) params.set("login_hint", loginHint);
  if (hostedDomain) params.set("hd", hostedDomain);

  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
}

export interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
  token_type: string;
}

export async function exchangeCodeForTokens(
  code: string
): Promise<GoogleTokenResponse> {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ||
    "http://localhost:3000/api/auth/google/callback";

  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google token exchange failed: ${errText}`);
  }

  return response.json();
}

export interface GoogleUserInfo {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

export async function fetchGoogleUserInfo(
  accessToken: string
): Promise<GoogleUserInfo> {
  const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error("Failed to fetch Google user profile");
  }

  return response.json();
}

export function detectAccountType(email: string): "HCMUT" | "PERSONAL" {
  return email.toLowerCase().endsWith("@hcmut.edu.vn") ? "HCMUT" : "PERSONAL";
}

/**
 * Lấy access token của một tài khoản Google, CHỈ khi tài khoản thuộc về `userId`.
 * Trả về null nếu không tìm thấy hoặc thuộc người dùng khác. Dùng cho mọi `accountId` nhận từ client.
 */
export async function getOwnedAccessToken(
  userId: string,
  accountId: string
): Promise<string | null> {
  const owned = await prisma.googleAccount.findFirst({
    where: { id: accountId, userId },
    select: { id: true },
  });
  return owned ? getValidAccessToken(owned.id) : null;
}

/** Tài khoản Google của người dùng có đủ quyền `cap` hay không (null nếu không thuộc người dùng) */
export async function accountHasCapability(
  userId: string,
  accountId: string,
  cap: GoogleCapability
): Promise<boolean | null> {
  const acc = await prisma.googleAccount.findFirst({
    where: { id: accountId, userId },
    select: { scope: true },
  });
  return acc ? hasCapability(acc.scope, cap) : null;
}

/** Chỉ dùng với `accountId` đã kiểm tra quyền sở hữu (xem `getOwnedAccessToken`) */
export async function getValidAccessToken(accountId: string): Promise<string> {
  const account = await prisma.googleAccount.findUnique({
    where: { id: accountId },
  });

  if (!account) {
    throw new Error("Google account not found");
  }

  const now = BigInt(Date.now());
  const bufferMs = BigInt(60_000); // 1 minute buffer

  if (account.expiresAt && account.expiresAt - bufferMs > now) {
    return account.accessToken;
  }

  if (!account.refreshToken) {
    return account.accessToken;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";

  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: account.refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!response.ok) {
    return account.accessToken;
  }

  const refreshed: GoogleTokenResponse = await response.json();
  const nextExpiresAt = BigInt(Date.now() + refreshed.expires_in * 1000);

  await prisma.googleAccount.update({
    where: { id: account.id },
    data: {
      accessToken: refreshed.access_token,
      expiresAt: nextExpiresAt,
    },
  });

  return refreshed.access_token;
}
