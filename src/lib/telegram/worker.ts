// Bộ chạy nền Telegram: nhận tin của bot (long polling) và gửi hàng đợi thông báo. Khởi động từ instrumentation.ts.
// Chỉ một tiến trình được chạy (jobs/lease.ts): Telegram báo lỗi 409 nếu hai nơi cùng gọi getUpdates.

import { loop as baseLoop, startLeasedWorker, stopLeasedWorker } from "@/lib/jobs/lease";
import { prisma } from "@/lib/prisma";
import { ALLOWED_UPDATES, TelegramError, telegramApi, telegramConfig, webhookConfig, type TgUpdate } from "./api";
import { BOT_COMMANDS, handleUpdate } from "./bot";
import { deliverDue } from "./sender";

const LEASE = "telegram";
const SEND_EVERY_MS = 3_000;
const POLL_SECONDS = 25;

const describe = (e: unknown) => (e instanceof TelegramError ? `${e.code} ${e.message}` : e instanceof Error ? e.name : "lỗi lạ");

const loop = (name: string, signal: AbortSignal, step: () => Promise<number>) =>
  baseLoop(`telegram ${name}`, signal, step, {
    describe,
    retryAfterMs: (e) => (e instanceof TelegramError && e.retryAfter ? e.retryAfter * 1000 : undefined),
  });

async function pollOnce(holder: string, signal: AbortSignal): Promise<number> {
  const lease = await prisma.workerLease.findUnique({ where: { name: LEASE }, select: { cursor: true } });
  const updates = await telegramApi<TgUpdate[]>(
    "getUpdates",
    { timeout: POLL_SECONDS, allowed_updates: ALLOWED_UPDATES, ...(lease?.cursor ? { offset: Number(lease.cursor) } : {}) },
    { timeoutMs: (POLL_SECONDS + 10) * 1000, signal }
  ).catch(async (e) => {
    // Trước đó từng chạy chế độ webhook: phải gỡ thì mới polling được. Các tin đang chờ được giữ lại
    if (e instanceof TelegramError && e.code === 409 && /webhook/i.test(e.message)) await telegramApi("deleteWebhook");
    throw e;
  });
  for (const u of updates) {
    if (signal.aborted) return 0;
    try {
      await handleUpdate(u);
    } catch (e) {
      // Bỏ qua tin gây lỗi để không kẹt cả hàng; người dùng gửi lại được
      console.error("[telegram] không xử lý được tin:", describe(e));
    }
    // Lưu vị trí sau từng tin: khởi động lại không xử lý trùng
    await prisma.workerLease.updateMany({ where: { name: LEASE, holder }, data: { cursor: BigInt(u.update_id + 1) } });
  }
  return 0;
}

/** Báo Telegram địa chỉ nhận cập nhật; nhắc lại mỗi giờ phòng khi webhook bị gỡ từ nơi khác */
async function registerWebhook(url: string, secret: string): Promise<number> {
  await telegramApi("setWebhook", { url, secret_token: secret, allowed_updates: ALLOWED_UPDATES });
  return 60 * 60_000;
}

export function startTelegramWorker() {
  if (!telegramConfig()) return stopLeasedWorker(LEASE);
  startLeasedWorker(LEASE, async (signal, holder) => {
    const jobs = [loop("gửi tin", signal, async () => (await deliverDue(() => signal.aborted)) || SEND_EVERY_MS)];
    const hook = webhookConfig();
    if (hook && "error" in hook) {
      console.error(`[telegram] webhook: ${hook.error}. Chỉ gửi tin, không nhận lệnh và nút bấm`);
    } else {
      await telegramApi("setMyCommands", { commands: BOT_COMMANDS }).catch((e) => console.warn("[telegram] setMyCommands:", describe(e)));
      jobs.push(
        hook
          ? loop("webhook", signal, () => registerWebhook(hook.url, hook.secret))
          : loop("nhận tin", signal, () => pollOnce(holder, signal))
      );
    }
    await Promise.all(jobs);
  });
}
