import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/require-user";
import { ConnActionError } from "./registry";

/** Bọc handler: bắt buộc đăng nhập, lỗi thao tác trả đúng mã, lỗi khác không lộ chi tiết */
export async function withConnUser(
  fn: (userId: string) => Promise<NextResponse>
): Promise<NextResponse> {
  const auth = await requireUserId();
  if (auth instanceof NextResponse) return auth;
  try {
    return await fn(auth.userId);
  } catch (err) {
    if (err instanceof ConnActionError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Đã có lỗi xảy ra, vui lòng thử lại", code: "UNKNOWN" },
      { status: 500 }
    );
  }
}
