import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/require-user";
import { NotificationInputError } from "./notify";
import { CATEGORIES, type NotificationCategory } from "./types";

/** Bọc handler thông báo: bắt buộc đăng nhập, lỗi nhập liệu trả 400, lỗi khác không lộ chi tiết */
export async function withNotifyUser(fn: (userId: string) => Promise<NextResponse>): Promise<NextResponse> {
  const auth = await requireUserId();
  if (auth instanceof NextResponse) return auth;
  try {
    return await fn(auth.userId);
  } catch (error) {
    if (error instanceof NotificationInputError) {
      return NextResponse.json({ error: error.message, code: "INVALID" }, { status: 400 });
    }
    return NextResponse.json({ error: "Đã có lỗi xảy ra, vui lòng thử lại", code: "UNKNOWN" }, { status: 500 });
  }
}

export const parseCategory = (x: string | null): NotificationCategory | null =>
  x && (CATEGORIES as string[]).includes(x) ? (x as NotificationCategory) : null;

export const notFound = () => NextResponse.json({ error: "Không tìm thấy thông báo", code: "NOT_FOUND" }, { status: 404 });

export const readJson = (request: Request): Promise<unknown> => request.json().catch(() => null);
