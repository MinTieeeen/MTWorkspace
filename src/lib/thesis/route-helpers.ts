import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/google-auth";
import { canUseThesis } from "@/lib/features/eligibility";
import { unauthorizedResponse } from "./errors";

/** Tính năng không dành cho người dùng này: trả 404 như route không tồn tại (không nêu lý do) */
export function featureNotFound() {
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}
import { MeetingInputError } from "./meetings";

/** Bọc handler: bắt buộc đăng nhập, lỗi nhập liệu trả đúng mã, lỗi khác không lộ chi tiết */
export async function withUser(
  fn: (userId: string) => Promise<NextResponse>
): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorizedResponse();
  if (!(await canUseThesis(userId))) return featureNotFound();
  try {
    return await fn(userId);
  } catch (error) {
    if (error instanceof MeetingInputError) {
      return NextResponse.json({ error: error.message, code: "UNKNOWN" }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Đã có lỗi xảy ra, vui lòng thử lại", code: "UNKNOWN" },
      { status: 500 }
    );
  }
}

export async function readJson(request: Request): Promise<unknown> {
  return request.json().catch(() => null);
}
