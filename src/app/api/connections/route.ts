import { NextResponse } from "next/server";
import { listConnections } from "@/lib/connections/registry";
import { withConnUser } from "@/lib/connections/route-utils";

export const dynamic = "force-dynamic";

/** GET /api/connections: người dùng + trạng thái mọi kết nối (chỉ đọc database) */
export async function GET() {
  return withConnUser(async (userId) => {
    const payload = await listConnections(userId);
    if (!payload) {
      return NextResponse.json(
        { error: "Bạn cần đăng nhập để tiếp tục", code: "UNAUTHENTICATED" },
        { status: 401 }
      );
    }
    return NextResponse.json(payload);
  });
}
