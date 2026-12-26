import { NextResponse } from "next/server";
import { withNotifyUser } from "@/lib/notifications/route";
import { TelegramError, sendTelegram } from "@/lib/telegram/api";
import { activeChatId, markBlocked } from "@/lib/telegram/link";

export const dynamic = "force-dynamic";

const GAP_MS = 10_000;
const lastTest = new Map<string, number>();

const fail = (error: string, code: string, status: number) => NextResponse.json({ error, code }, { status });

/** POST: gửi ngay một tin thử (không qua hàng đợi, không xét giờ yên lặng) */
export async function POST() {
  return withNotifyUser(async (userId) => {
    const chatId = await activeChatId(userId);
    if (!chatId) return fail("Chưa kết nối Telegram", "NOT_LINKED", 409);
    if (Date.now() - (lastTest.get(userId) ?? 0) < GAP_MS) return fail("Vừa gửi rồi, đợi vài giây rồi thử lại", "TOO_FAST", 429);
    lastTest.set(userId, Date.now());
    try {
      await sendTelegram(chatId, { text: "🔔 <b>Tin thử từ MTWorkspace</b>\nTelegram đã sẵn sàng nhận thông báo." });
      return NextResponse.json({ ok: true });
    } catch (e) {
      if (!(e instanceof TelegramError)) throw e;
      if (e.chatGone) {
        await markBlocked(userId, chatId);
        return fail("Bot đang bị chặn. Bỏ chặn bot rồi kết nối lại.", "BLOCKED", 409);
      }
      return fail("Telegram chưa nhận được tin, thử lại sau", "SEND_FAILED", 502);
    }
  });
}
