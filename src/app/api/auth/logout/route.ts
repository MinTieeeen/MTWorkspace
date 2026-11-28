import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session-token";

/** Đăng xuất: chỉ xóa phiên workspace, KHÔNG gỡ các kết nối (Google, myBK, đồ án) */
export async function POST() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", { path: "/", maxAge: 0 });
  return response;
}
