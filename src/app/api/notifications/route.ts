import { NextRequest, NextResponse } from "next/server";
import { listNotifications } from "@/lib/notifications/notify";
import { parseCategory, withNotifyUser } from "@/lib/notifications/route";

export const dynamic = "force-dynamic";

/** Danh sách thông báo: ?cursor&category&unread=1&limit */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  return withNotifyUser(async (userId) =>
    NextResponse.json(
      await listNotifications(userId, {
        cursor: q.get("cursor"),
        category: parseCategory(q.get("category")),
        unread: q.get("unread") === "1",
        limit: Number(q.get("limit")) || undefined,
      })
    )
  );
}
