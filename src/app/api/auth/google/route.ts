import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildGoogleAuthUrl, getSessionUserId, isGoogleOAuthConfigured } from "@/lib/google-auth";
import {
  OAUTH_COOKIE_NAME,
  createOAuthState,
  oauthCookieOptions,
  type OAuthMode,
} from "@/lib/auth/oauth-state";
import { sanitizeNextPath } from "@/lib/auth/session-token";
import { parseCapabilities } from "@/lib/connections/scopes";

/**
 * GET /api/auth/google?mode=login|link&next=/exams&hint=hcmut&scopes=gmail,calendar&account=<id>
 * - login: đăng nhập workspace (chỉ xin tên, email)
 * - link: liên kết thêm tài khoản Google vào người dùng đang đăng nhập
 * - scopes: xin thêm quyền (Gmail, Lịch); account: cấp cho đúng tài khoản đã liên kết
 * - hint=hcmut: gợi ý Google chỉ hiện tài khoản @hcmut.edu.vn
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const next = sanitizeNextPath(sp.get("next"));
  let mode: OAuthMode = sp.get("mode") === "link" ? "link" : "login";

  if (!isGoogleOAuthConfigured()) {
    const url = new URL("/login", request.url);
    url.searchParams.set("error", "config");
    return NextResponse.redirect(url);
  }

  const userId = await getSessionUserId();
  // Liên kết thêm / cấp quyền cần đang đăng nhập; không có phiên thì coi như đăng nhập
  if (mode === "link" && !userId) mode = "login";
  const caps = mode === "link" ? parseCapabilities(sp.get("scopes")) : [];

  // Cấp quyền cho một tài khoản cụ thể: gợi ý đúng email (chỉ tài khoản của chính người dùng)
  let loginHint: string | undefined;
  const accountId = sp.get("account");
  if (mode === "link" && userId && accountId) {
    const acc = await prisma.googleAccount.findFirst({
      where: { id: accountId, userId },
      select: { email: true },
    });
    loginHint = acc?.email;
  }
  const hd = sp.get("hint") === "hcmut";

  const { state, cookieValue } = await createOAuthState(mode, next, { caps, hint: loginHint, hd });
  const response = NextResponse.redirect(
    buildGoogleAuthUrl({
      state: state.nonce,
      hostedDomain: hd ? "hcmut.edu.vn" : undefined,
      capabilities: caps,
      loginHint,
    })
  );
  response.cookies.set(OAUTH_COOKIE_NAME, cookieValue, oauthCookieOptions());
  return response;
}
