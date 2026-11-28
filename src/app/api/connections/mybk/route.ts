import { NextRequest, NextResponse } from "next/server";
import { listConnections } from "@/lib/connections/registry";
import {
  connectMyBk,
  disableMyBkBackgroundSync,
  disconnectMyBk,
  type MyBkConnectInput,
} from "@/lib/connections/mybk-connection";
import { withConnUser } from "@/lib/connections/route-utils";

export const dynamic = "force-dynamic";

/** POST: kết nối myBK (SSO hoặc token), trả về bảng điểm vừa đồng bộ */
export async function POST(request: NextRequest) {
  return withConnUser(async (userId) => {
    const body = ((await request.json().catch(() => null)) ?? {}) as MyBkConnectInput;
    return NextResponse.json(await connectMyBk(userId, body));
  });
}

/** PATCH { backgroundSync: false }: tắt đồng bộ nền (xóa mật khẩu đã lưu) */
export async function PATCH(request: NextRequest) {
  return withConnUser(async (userId) => {
    const body = (await request.json().catch(() => null)) as { backgroundSync?: unknown } | null;
    if (body?.backgroundSync !== false) {
      return NextResponse.json(
        { error: "Muốn bật đồng bộ nền, hãy đăng nhập lại myBK và chọn Đồng bộ nền", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }
    await disableMyBkBackgroundSync(userId);
    return NextResponse.json(await listConnections(userId));
  });
}

/** DELETE: ngắt kết nối myBK của chính người dùng */
export async function DELETE() {
  return withConnUser(async (userId) => {
    await disconnectMyBk(userId);
    return NextResponse.json(await listConnections(userId));
  });
}
