import { NextResponse } from "next/server";
import { withNotifyUser } from "@/lib/notifications/route";
import { createLinkUrl, getLinkView, unlinkUser } from "@/lib/telegram/link";

export const dynamic = "force-dynamic";

/** GET: trạng thái liên kết Telegram */
export async function GET() {
  return withNotifyUser(async (userId) => NextResponse.json(await getLinkView(userId)));
}

/** POST: tạo liên kết t.me dùng một lần (hết hạn sau 10 phút) */
export async function POST() {
  return withNotifyUser(async (userId) => {
    const link = await createLinkUrl(userId);
    return link
      ? NextResponse.json(link)
      : NextResponse.json({ error: "Máy chủ chưa cấu hình bot Telegram", code: "NOT_CONFIGURED" }, { status: 503 });
  });
}

/** DELETE: ngắt liên kết */
export async function DELETE() {
  return withNotifyUser(async (userId) => {
    await unlinkUser(userId);
    return NextResponse.json({ ok: true });
  });
}
