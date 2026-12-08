import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  buildGoogleAuthUrl,
  detectAccountType,
  exchangeCodeForTokens,
  fetchGoogleUserInfo,
  getSessionUserId,
} from "@/lib/google-auth";
import { googleCapabilities } from "@/lib/connections/scopes";
import {
  OAUTH_COOKIE_NAME,
  createOAuthState,
  isSignupAllowed,
  oauthCookieOptions,
  readOAuthState,
  type OAuthState,
} from "@/lib/auth/oauth-state";
import {
  SESSION_COOKIE_NAME,
  createSessionCookieValue,
  sessionCookieOptions,
} from "@/lib/auth/session-token";

/** Lỗi khi đăng nhập → về trang /login; lỗi khi liên kết thêm → về trang cũ kèm ?auth_error= */
function fail(request: NextRequest, state: OAuthState | null, code: string) {
  let url: URL;
  if (state?.mode === "link") {
    url = new URL(state.next, request.url);
    url.searchParams.set("auth_error", code);
  } else {
    url = new URL("/login", request.url);
    url.searchParams.set("error", code);
    if (state?.next && state.next !== "/") url.searchParams.set("next", state.next);
  }
  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_COOKIE_NAME, "", { ...oauthCookieOptions(), maxAge: 0 });
  return res;
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const state = await readOAuthState(
    request.cookies.get(OAUTH_COOKIE_NAME)?.value,
    sp.get("state")
  );
  // Không khớp nonce: có thể là yêu cầu giả mạo hoặc phiên đăng nhập đã quá 10 phút
  if (!state) return fail(request, null, "state");

  const code = sp.get("code");
  if (sp.get("error") || !code) return fail(request, state, "oauth_denied");

  try {
    const tokens = await exchangeCodeForTokens(code);
    const profile = await fetchGoogleUserInfo(tokens.access_token);
    const accountType = detectAccountType(profile.email);
    const expiresAt = BigInt(Date.now() + tokens.expires_in * 1000);

    const linkedAccount = await prisma.googleAccount.findUnique({
      where: { googleSub: profile.sub },
      select: { userId: true, refreshToken: true },
    });

    // Không có refresh token (Google chỉ cấp ở lần đồng ý đầu, vd sau khi xóa dữ liệu workspace):
    // xin lại một lần với màn đồng ý, nếu không phiên Google sẽ hết hạn sau khoảng 1 giờ.
    if (!tokens.refresh_token && !linkedAccount?.refreshToken && !state.consent) {
      const retry = await createOAuthState(state.mode, state.next, {
        caps: state.caps,
        hint: profile.email,
        consent: true,
        hd: state.hd,
      });
      const res = NextResponse.redirect(
        buildGoogleAuthUrl({
          state: retry.state.nonce,
          capabilities: state.caps,
          loginHint: profile.email,
          forceConsent: true,
        })
      );
      res.cookies.set(OAUTH_COOKIE_NAME, retry.cookieValue, oauthCookieOptions());
      return res;
    }

    let targetUserId: string | null = null;

    if (state.mode === "link") {
      // Liên kết thêm vào người dùng đang đăng nhập
      targetUserId = await getSessionUserId();
      if (!targetUserId) return fail(request, { ...state, mode: "login" }, "session_expired");
      if (linkedAccount && linkedAccount.userId !== targetUserId) {
        return fail(request, state, "account_in_use");
      }
    } else if (linkedAccount) {
      // Đăng nhập bằng một tài khoản Google đã liên kết: vào đúng người dùng sở hữu
      targetUserId = linkedAccount.userId;
    } else {
      // Tài khoản Google mới: chỉ tạo người dùng khi qua chính sách đăng ký
      const existingUser = await prisma.user.findUnique({
        where: { primaryEmail: profile.email },
        select: { id: true },
      });
      if (!existingUser && !isSignupAllowed(profile.email)) {
        return fail(request, state, "not_allowed");
      }
      const user = await prisma.user.upsert({
        where: { primaryEmail: profile.email },
        update: {
          name: profile.name || profile.email.split("@")[0],
          avatarUrl: profile.picture,
        },
        create: {
          name: profile.name || profile.email.split("@")[0],
          primaryEmail: profile.email,
          avatarUrl: profile.picture,
        },
      });
      targetUserId = user.id;
    }

    const existingAccountsCount = await prisma.googleAccount.count({
      where: { userId: targetUserId },
    });

    await prisma.googleAccount.upsert({
      where: { googleSub: profile.sub },
      update: {
        email: profile.email,
        displayName: profile.name,
        avatarUrl: profile.picture,
        accountType,
        accessToken: tokens.access_token,
        ...(tokens.refresh_token ? { refreshToken: tokens.refresh_token } : {}),
        expiresAt,
        scope: tokens.scope,
        lastSyncedAt: new Date(),
      },
      create: {
        userId: targetUserId,
        googleSub: profile.sub,
        email: profile.email,
        displayName: profile.name,
        avatarUrl: profile.picture,
        accountType,
        isPrimary: existingAccountsCount === 0,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresAt,
        scope: tokens.scope,
        lastSyncedAt: new Date(),
      },
    });

    // Đăng nhập lại Google HCMUT: cho hệ thống đồ án thử đăng nhập lại từ đầu
    if (accountType === "HCMUT") {
      await prisma.projectCseConnection.updateMany({
        where: { userId: targetUserId, authState: "NEEDS_REAUTH" },
        data: { authState: "OK", authFailCount: 0, lastError: null },
      });
    }

    const target = new URL(state.next, request.url);
    if (state.caps.length > 0) {
      // Người dùng có thể bỏ chọn quyền trên màn đồng ý của Google
      const granted = googleCapabilities(tokens.scope);
      const missing = state.caps.filter((c) => !granted.includes(c));
      if (missing.length > 0) target.searchParams.set("auth_error", "scope_denied");
      else target.searchParams.set("auth_ok", "scope_granted");
    } else if (state.mode === "link") {
      target.searchParams.set("auth_ok", "linked");
    }
    const response = NextResponse.redirect(target);
    response.cookies.set(
      SESSION_COOKIE_NAME,
      await createSessionCookieValue(targetUserId),
      sessionCookieOptions()
    );
    response.cookies.set(OAUTH_COOKIE_NAME, "", { ...oauthCookieOptions(), maxAge: 0 });
    return response;
  } catch (err) {
    console.error("Google OAuth callback error:", err instanceof Error ? err.message : err);
    return fail(request, state, "callback_failed");
  }
}
