import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/google-auth";

/** Mã lỗi khi chưa có (hoặc đã hết) phiên đăng nhập workspace */
export const UNAUTHENTICATED = "UNAUTHENTICATED";

export function unauthenticatedResponse() {
  return NextResponse.json(
    { error: "Bạn cần đăng nhập để tiếp tục", code: UNAUTHENTICATED },
    { status: 401 }
  );
}

/**
 * Dùng ở đầu mọi route handler cần đăng nhập:
 *
 *   const auth = await requireUserId();
 *   if (auth instanceof NextResponse) return auth;
 *   // auth.userId
 */
export async function requireUserId(): Promise<{ userId: string } | NextResponse> {
  const userId = await getSessionUserId();
  return userId ? { userId } : unauthenticatedResponse();
}
