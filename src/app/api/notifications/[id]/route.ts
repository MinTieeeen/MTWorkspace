import { NextRequest, NextResponse } from "next/server";
import { deleteNotification, setRead } from "@/lib/notifications/notify";
import { notFound, readJson, withNotifyUser } from "@/lib/notifications/route";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Đánh dấu đã đọc / chưa đọc: { read: boolean } */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return withNotifyUser(async (userId) => {
    const body = (await readJson(request)) as { read?: unknown } | null;
    const ok = await setRead(userId, id, body?.read !== false);
    return ok ? NextResponse.json({ ok: true }) : notFound();
  });
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return withNotifyUser(async (userId) => ((await deleteNotification(userId, id)) ? NextResponse.json({ ok: true }) : notFound()));
}
