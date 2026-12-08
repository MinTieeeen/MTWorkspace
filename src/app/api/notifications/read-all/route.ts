import { NextRequest, NextResponse } from "next/server";
import { readAll } from "@/lib/notifications/notify";
import { parseCategory, readJson, withNotifyUser } from "@/lib/notifications/route";

export const dynamic = "force-dynamic";

/** Đánh dấu đã đọc tất cả (hoặc theo `category`) */
export async function POST(request: NextRequest) {
  return withNotifyUser(async (userId) => {
    const body = (await readJson(request)) as { category?: string } | null;
    return NextResponse.json({ updated: await readAll(userId, parseCategory(body?.category ?? null)) });
  });
}
