import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { telegramConfig, webhookConfig, type TgUpdate } from "@/lib/telegram/api";
import { handleUpdate } from "@/lib/telegram/bot";

export const dynamic = "force-dynamic";

// Băm trước để hai chuỗi luôn cùng độ dài khi so sánh thời gian hằng
const digest = (s: string) => createHash("sha256").update(s).digest();

// Telegram gửi lại khi không nhận được trả lời kịp: nhớ các tin gần đây để không xử lý hai lần
const seen = new Set<number>();
function isRepeat(id: number): boolean {
  if (seen.has(id)) return true;
  seen.add(id);
  if (seen.size > 500) seen.delete(seen.values().next().value!);
  return false;
}

/** POST: Telegram gửi cập nhật (chỉ khi TELEGRAM_MODE=webhook). Không có phiên đăng nhập, xác thực bằng mã bí mật */
export async function POST(request: NextRequest) {
  const hook = webhookConfig();
  if (!hook || "error" in hook || !telegramConfig()) return new NextResponse(null, { status: 404 });
  const given = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!timingSafeEqual(digest(given), digest(hook.secret))) return new NextResponse(null, { status: 401 });

  const update = (await request.json().catch(() => null)) as TgUpdate | null;
  try {
    if (typeof update?.update_id === "number" && !isRepeat(update.update_id)) await handleUpdate(update);
  } catch (e) {
    // Vẫn trả 200: trả lỗi thì Telegram gửi lại mãi và kẹt các tin sau
    console.error("[telegram] không xử lý được tin:", e instanceof Error ? e.name : "lỗi lạ");
  }
  return NextResponse.json({ ok: true });
}
