import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SESSION_RENEW_BEFORE_MS,
  createSessionCookieValue,
  sessionCookieOptions,
  verifySessionCookieValue,
} from "@/lib/auth/session-token";

/**
 * Lớp chặn đầu tiên (chạy ở edge, không truy cập database):
 * - Không có phiên hợp lệ: trang → /login?next=…, API → 401 UNAUTHENTICATED.
 * - Phiên còn dưới 7 ngày: tự gia hạn thêm 30 ngày.
 * Route handler và layout vẫn kiểm tra lại (người dùng còn tồn tại trong database hay không).
 */
// Webhook của Telegram không có phiên đăng nhập: route tự kiểm tra mã bí mật
const PUBLIC_PATHS = ["/login", "/api/telegram/webhook"];
const PUBLIC_PREFIXES = ["/api/auth/"];

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.includes(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (isPublic(pathname)) return NextResponse.next();

  const claims = await verifySessionCookieValue(request.cookies.get(SESSION_COOKIE_NAME)?.value);

  if (!claims) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập để tiếp tục", code: "UNAUTHENTICATED" },
        { status: 401 }
      );
    }
    const url = new URL("/login", request.url);
    const next = pathname + search;
    if (next !== "/") url.searchParams.set("next", next);
    const res = NextResponse.redirect(url);
    // Cookie hỏng / hết hạn: xóa luôn cho sạch
    if (request.cookies.has(SESSION_COOKIE_NAME)) {
      res.cookies.set(SESSION_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    }
    return res;
  }

  // Cho layout biết đường dẫn hiện tại (để quay lại đúng trang nếu phải đăng nhập lại)
  const headers = new Headers(request.headers);
  headers.set("x-mt-path", pathname + search);
  const res = NextResponse.next({ request: { headers } });
  if (claims.exp - Date.now() < SESSION_RENEW_BEFORE_MS) {
    res.cookies.set(
      SESSION_COOKIE_NAME,
      await createSessionCookieValue(claims.userId),
      sessionCookieOptions()
    );
  }
  return res;
}

export const config = {
  // Bỏ qua tài nguyên tĩnh và file biểu tượng
  matcher: [
    "/((?!_next/static|_next/image|brand/|favicon\\.ico|icon\\.svg|apple-icon\\.png|manifest\\.webmanifest|robots\\.txt).*)",
  ],
};
