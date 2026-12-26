// Gửi các NotificationDelivery đến hạn ra Telegram. Chỉ chạy trong tiến trình giữ khóa (worker.ts).

import { prisma } from "@/lib/prisma";
import { DEFAULT_SETTINGS } from "@/lib/notifications/types";
import { TelegramError, sendTelegram } from "./api";
import { activeChatId, markBlocked } from "./link";
import { ignoresQuietHours, isExpired, quietUntil, renderMessage } from "./message";

const RETRY_MINUTES = [1, 5, 30];
/** Telegram cho khoảng 1 tin/giây mỗi chat; gửi tuần tự nên cũng không chạm giới hạn 30 tin/giây toàn bot */
const PER_CHAT_GAP_MS = 1_100;

const lastSent = new Map<string, number>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Kết thúc không gửi được: tin chỉ dành cho Telegram thì hiện lại trong app để không mất */
async function giveUp(d: { id: string; notificationId: string }, status: "FAILED" | "SKIPPED", lastError: string) {
  await prisma.$transaction([
    prisma.notificationDelivery.update({ where: { id: d.id }, data: { status, lastError } }),
    prisma.notification.update({ where: { id: d.notificationId }, data: { inApp: true } }),
  ]);
}

/**
 * Gửi một lượt. Trả về số mili giây cần nghỉ trước lượt sau (0 = theo nhịp bình thường).
 * `stopped`: tiến trình không còn giữ khóa thì dừng giữa chừng.
 */
export async function deliverDue(stopped: () => boolean = () => false): Promise<number> {
  const due = await prisma.notificationDelivery.findMany({
    where: { channel: "TELEGRAM", status: "PENDING", nextAttemptAt: { lte: new Date() } },
    orderBy: { nextAttemptAt: "asc" },
    take: 20,
    include: { notification: true },
  });
  for (const d of due) {
    if (stopped()) return 0;
    const n = d.notification;
    const settings = (await prisma.notificationSettings.findUnique({ where: { userId: n.userId } })) ?? DEFAULT_SETTINGS;
    const now = new Date();
    if (isExpired(n, now)) {
      await prisma.notificationDelivery.update({ where: { id: d.id }, data: { status: "SKIPPED", lastError: "EXPIRED" } });
      continue;
    }
    const until = ignoresQuietHours(n, now) ? null : quietUntil(now, settings.quietStart, settings.quietEnd);
    if (until) {
      await prisma.notificationDelivery.update({ where: { id: d.id }, data: { nextAttemptAt: until } });
      continue;
    }
    const chatId = await activeChatId(n.userId);
    if (!chatId) {
      await giveUp(d, "SKIPPED", "NO_LINK");
      continue;
    }
    const wait = (lastSent.get(n.userId) ?? 0) + PER_CHAT_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastSent.set(n.userId, Date.now());

    try {
      const messageId = await sendTelegram(chatId, renderMessage(n, settings));
      await prisma.notificationDelivery.update({
        where: { id: d.id },
        data: { status: "SENT", sentAt: new Date(), providerMessageId: messageId, attempts: { increment: 1 }, lastError: null },
      });
    } catch (e) {
      if (!(e instanceof TelegramError)) throw e;
      const lastError = `${e.code} ${e.message}`.slice(0, 200);
      if (e.code === 429) {
        // Giới hạn áp cho cả bot: dừng lượt này, chờ đúng thời gian Telegram yêu cầu, không tính là một lần lỗi
        const ms = (e.retryAfter ?? 5) * 1000;
        await prisma.notificationDelivery.update({ where: { id: d.id }, data: { nextAttemptAt: new Date(Date.now() + ms), lastError } });
        return ms;
      }
      // Token sai / bị thu hồi: lỗi cấu hình, giữ nguyên hàng đợi (Telegram trả 404 khi token sai dạng)
      if (e.code === 401 || e.code === 404) {
        console.error("[telegram] token không hợp lệ, tạm dừng gửi");
        return 5 * 60_000;
      }
      if (e.chatGone) {
        await giveUp(d, "FAILED", lastError);
        await markBlocked(n.userId, chatId);
        continue;
      }
      const retry = e.code === 0 || e.code >= 500 ? RETRY_MINUTES[d.attempts] : undefined;
      if (retry === undefined) {
        await giveUp(d, "FAILED", lastError);
      } else {
        await prisma.notificationDelivery.update({
          where: { id: d.id },
          data: { attempts: { increment: 1 }, nextAttemptAt: new Date(Date.now() + retry * 60_000), lastError },
        });
      }
    }
  }
  return 0;
}
