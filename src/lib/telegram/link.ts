// Liên kết tài khoản workspace với một chat Telegram riêng tư.

import { createHash, createHmac, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { decryptCredential, encryptCredential } from "@/lib/auth/credential-crypto";
import { PUBLIC_DEV_SECRET, readSecret } from "@/lib/auth/secrets";
import { notify } from "@/lib/notifications/notify";
import { telegramConfig } from "./api";
import type { TelegramLinkView } from "./types";

const CODE_TTL_MS = 10 * 60_000;

const hashCode = (code: string) => createHash("sha256").update(code).digest("hex");
/** chat.id là số ngắn, băm thường dễ dò ngược nên dùng HMAC có khóa */
const hashChat = (chatId: string) =>
  createHmac("sha256", readSecret("CREDENTIAL_KEY", process.env.SESSION_SECRET || PUBLIC_DEV_SECRET))
    .update(`telegram-chat:${chatId}`)
    .digest("hex");

export async function getLinkView(userId: string): Promise<TelegramLinkView> {
  const link = await prisma.telegramLink.findUnique({ where: { userId } });
  return {
    configured: telegramConfig() !== null,
    status: !link ? "NONE" : link.status === "ACTIVE" ? "ACTIVE" : "BLOCKED",
    username: link?.username ?? null,
    firstName: link?.firstName ?? null,
    linkedAt: link?.linkedAt.toISOString() ?? null,
  };
}

/** Tạo deep link dùng một lần; mã cũ của người dùng hết hiệu lực. null khi chưa cấu hình bot */
export async function createLinkUrl(userId: string): Promise<{ url: string; expiresAt: string } | null> {
  const cfg = telegramConfig();
  if (!cfg) return null;
  const code = randomBytes(24).toString("base64url"); // 32 ký tự, tham số start cho tối đa 64
  const expiresAt = new Date(Date.now() + CODE_TTL_MS);
  await prisma.$transaction([
    prisma.telegramLinkCode.deleteMany({ where: { OR: [{ userId }, { expiresAt: { lt: new Date() } }] } }),
    prisma.telegramLinkCode.create({ data: { codeHash: hashCode(code), userId, expiresAt } }),
  ]);
  return { url: `https://t.me/${cfg.username}?start=${code}`, expiresAt: expiresAt.toISOString() };
}

/** Dùng mã từ /start. Trả về tên người dùng workspace, hoặc null khi mã sai / hết hạn / đã dùng */
export async function redeemCode(
  code: string,
  chat: { id: string; username?: string; firstName?: string }
): Promise<{ name: string } | null> {
  const codeHash = hashCode(code);
  const chatIdHash = hashChat(chat.id);
  const done = await prisma.$transaction(async (tx) => {
    const row = await tx.telegramLinkCode.findUnique({ where: { codeHash }, include: { user: { select: { name: true } } } });
    if (!row || row.expiresAt < new Date()) return null;
    // Xóa là bước giành quyền dùng mã: hai lượt cùng lúc thì chỉ một lượt xóa được
    if ((await tx.telegramLinkCode.deleteMany({ where: { codeHash } })).count === 0) return null;
    // Một chat chỉ gắn với một tài khoản workspace: liên kết mới thay liên kết cũ
    const previous = await tx.telegramLink.findFirst({ where: { chatIdHash, NOT: { userId: row.userId } }, select: { userId: true } });
    if (previous) await tx.telegramLink.delete({ where: { userId: previous.userId } });
    const data = {
      chatId: encryptCredential(chat.id),
      chatIdHash,
      username: chat.username ?? null,
      firstName: chat.firstName ?? null,
      status: "ACTIVE",
      linkedAt: new Date(),
    };
    await tx.telegramLink.upsert({ where: { userId: row.userId }, create: { userId: row.userId, ...data }, update: data });
    return { userId: row.userId, name: row.user.name, previous: previous?.userId ?? null, linkedAt: data.linkedAt };
  }, { maxWait: 10_000, timeout: 10_000 }); // máy đang tải nặng cũng không làm mất lượt bấm Start
  if (!done) return null;
  if (done.previous) await afterUnlink(done.previous, "Cuộc trò chuyện Telegram này vừa được liên kết với một tài khoản workspace khác.");
  await notify(done.userId, {
    type: "S2",
    title: "Đã kết nối Telegram",
    body: chat.username ? `Thông báo sẽ được gửi tới @${chat.username}.` : "Thông báo sẽ được gửi tới Telegram của bạn.",
    link: "/settings/notifications",
    dedupeKey: `linked:${done.linkedAt.getTime()}`,
    inAppOnly: true, // bot đã trả lời xác nhận
  });
  return { name: done.name };
}

/** Không còn chỗ gửi: bỏ các tin đang chờ, tin nào ẩn khỏi hộp thông báo thì cho hiện lại */
async function dropPending(userId: string) {
  const pending = { channel: "TELEGRAM", status: "PENDING" };
  await prisma.$transaction([
    prisma.notification.updateMany({ where: { userId, inApp: false, deliveries: { some: pending } }, data: { inApp: true } }),
    prisma.notificationDelivery.updateMany({ where: { ...pending, notification: { userId } }, data: { status: "SKIPPED" } }),
  ]);
}

async function afterUnlink(userId: string, body: string) {
  await dropPending(userId);
  await notify(userId, {
    type: "S2",
    title: "Đã ngắt kết nối Telegram",
    body,
    link: "/settings/notifications",
    dedupeKey: `unlinked:${Date.now()}`,
    inAppOnly: true,
  });
}

/** Ngắt từ trang cài đặt. Trả về false khi chưa liên kết */
export async function unlinkUser(userId: string): Promise<boolean> {
  await prisma.telegramLinkCode.deleteMany({ where: { userId } });
  const r = await prisma.telegramLink.deleteMany({ where: { userId } });
  if (r.count === 0) return false;
  await afterUnlink(userId, "Bạn sẽ không nhận tin qua Telegram nữa.");
  return true;
}

/** Người dùng workspace đang liên kết với chat này */
export async function userOfChat(chatId: string): Promise<string | null> {
  const link = await prisma.telegramLink.findUnique({ where: { chatIdHash: hashChat(chatId) }, select: { userId: true } });
  return link?.userId ?? null;
}

/** Ngắt bằng lệnh /stop trong bot */
export async function unlinkChat(chatId: string): Promise<boolean> {
  const userId = await userOfChat(chatId);
  return userId ? unlinkUser(userId) : false;
}

/** chat.id để gửi tin; null khi chưa liên kết, bị chặn, hoặc không giải mã được */
export async function activeChatId(userId: string): Promise<string | null> {
  const link = await prisma.telegramLink.findUnique({ where: { userId } });
  return link?.status === "ACTIVE" && link.chatId ? decryptCredential(link.chatId) : null;
}

/** Telegram báo không gửi được tới chat này nữa: xóa chat.id, dừng gửi, báo trong app */
export async function markBlocked(userId: string, chatId: string) {
  // Kèm chatIdHash: người dùng vừa liên kết lại chat khác thì không đụng tới
  const r = await prisma.telegramLink.updateMany({
    where: { userId, status: "ACTIVE", chatIdHash: hashChat(chatId) },
    data: { status: "BLOCKED", chatId: null, chatIdHash: null },
  });
  if (r.count === 0) return;
  await dropPending(userId);
  await notify(userId, {
    type: "S3",
    title: "Không gửi được tin Telegram",
    body: "Bot bị chặn hoặc cuộc trò chuyện không còn. Bỏ chặn bot rồi kết nối lại trong cài đặt thông báo.",
    link: "/settings/notifications",
    dedupeKey: `blocked:${Date.now()}`,
    inAppOnly: true,
  });
}
