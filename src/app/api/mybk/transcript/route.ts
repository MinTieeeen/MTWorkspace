import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/require-user";
import { errorResponse } from "@/lib/api-error";
import {
  backgroundRevalidateMyBkTranscript,
  getStoredMyBkTranscript,
} from "@/lib/mybk";

export async function GET(request: NextRequest) {
  const auth = await requireUserId();
  if (auth instanceof NextResponse) return auth;
  const revalidate = request.nextUrl.searchParams.get("revalidate") === "1";
  const force = request.nextUrl.searchParams.get("force") === "1";

  if (revalidate || force) {
    try {
      const fresh = await backgroundRevalidateMyBkTranscript(auth.userId, force);
      return NextResponse.json(fresh);
    } catch (error) {
      // Offline / bảo trì: trả dữ liệu đã lưu kèm cảnh báo + mã lỗi để giao diện báo đúng
      const fallback = await getStoredMyBkTranscript(auth.userId).catch(() => null);
      return errorResponse(error, fallback?.connected ? fallback : null);
    }
  }

  const payload = await getStoredMyBkTranscript(auth.userId);
  return NextResponse.json(payload);
}

export async function POST() {
  const auth = await requireUserId();
  if (auth instanceof NextResponse) return auth;
  try {
    const payload = await backgroundRevalidateMyBkTranscript(auth.userId, true);
    return NextResponse.json(payload);
  } catch (error) {
    // Đồng bộ lỗi: trả bảng điểm đã lưu trong CSDL kèm cảnh báo
    const fallback = await getStoredMyBkTranscript(auth.userId).catch(() => null);
    return errorResponse(error, fallback?.connected ? fallback : null);
  }
}
