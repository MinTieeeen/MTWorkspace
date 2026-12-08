import { NextResponse } from "next/server";
import { unreadCount } from "@/lib/notifications/notify";
import { withNotifyUser } from "@/lib/notifications/route";

export const dynamic = "force-dynamic";

export async function GET() {
  return withNotifyUser(async (userId) => NextResponse.json({ count: await unreadCount(userId) }));
}
