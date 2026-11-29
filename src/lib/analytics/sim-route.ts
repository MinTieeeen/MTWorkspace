import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/require-user";
import { SimInputError } from "./sim-doc";
import { SimLimitError } from "./sim-repo";

/** Bọc handler mô phỏng: bắt buộc đăng nhập, lỗi nhập liệu trả đúng mã, lỗi khác không lộ chi tiết */
export async function withSimUser(fn: (userId: string) => Promise<NextResponse>): Promise<NextResponse> {
  const auth = await requireUserId();
  if (auth instanceof NextResponse) return auth;
  try {
    return await fn(auth.userId);
  } catch (error) {
    if (error instanceof SimInputError || error instanceof SimLimitError) {
      return NextResponse.json({ error: error.message, code: "INVALID" }, { status: error.status });
    }
    return NextResponse.json({ error: "Đã có lỗi xảy ra, vui lòng thử lại", code: "UNKNOWN" }, { status: 500 });
  }
}

export const simNotFound = () => NextResponse.json({ error: "Không tìm thấy đợt mô phỏng", code: "NOT_FOUND" }, { status: 404 });

export const readJson = (request: Request): Promise<unknown> => request.json().catch(() => null);
