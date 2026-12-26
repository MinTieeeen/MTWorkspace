// Xử lý cập nhật gửi tới bot: lệnh và nút bấm. Chỉ trong chat riêng tư.

import { prisma } from "@/lib/prisma";
import { resolvePreference, setRead, setTelegramEnabled } from "@/lib/notifications/notify";
import { NOTIFICATION_TYPES, isNotificationType } from "@/lib/notifications/types";
import { TelegramError, publicBase, sendTelegram, telegramApi, type OutgoingMessage, type TgUpdate } from "./api";
import { redeemCode, unlinkChat, userOfChat } from "./link";
import { escapeHtml, noticeButtons, parseAction } from "./message";
import { answerQuery } from "./replies";

/** Danh sách lệnh hiện trong menu của bot (đăng ký khi bộ chạy nền khởi động) */
export const BOT_COMMANDS = [
  { command: "today", description: "Lịch học và lịch thi hôm nay" },
  { command: "week", description: "Lịch 7 ngày tới" },
  { command: "exams", description: "Các lịch thi sắp tới" },
  { command: "grades", description: "Điểm học kỳ gần nhất, điểm TBTL" },
  { command: "settings", description: "Chọn loại thông báo muốn nhận" },
  { command: "stop", description: "Ngắt liên kết, dừng nhận tin" },
];

const HOW_TO_LINK = "Vào Cài đặt › Thông báo trong MTWorkspace và bấm Kết nối Telegram để lấy liên kết mới.";
const NOT_LINKED = "Cuộc trò chuyện này chưa liên kết với tài khoản nào.";

async function reply(chatId: string, m: string | OutgoingMessage) {
  try {
    await sendTelegram(chatId, typeof m === "string" ? { text: m } : m);
  } catch (e) {
    // Không trả lời được (bị chặn, lỗi mạng) thì bỏ qua: việc chính đã ghi vào database
    if (!(e instanceof TelegramError)) throw e;
    console.warn("[telegram] không trả lời được:", e.code);
  }
}

function settingsMessage(): OutgoingMessage {
  const base = publicBase();
  return {
    text: "Chọn loại thông báo, giờ yên lặng và thời gian nhắc trong Cài đặt › Thông báo của MTWorkspace.",
    buttons: base ? [[{ text: "Mở cài đặt", url: `${base}/settings/notifications` }]] : undefined,
  };
}

async function handleButton(q: NonNullable<TgUpdate["callback_query"]>): Promise<void> {
  // Phải trả lời mọi lượt bấm, nếu không nút cứ quay chờ. Lượt bấm quá cũ thì Telegram từ chối: bỏ qua
  const answer = (text?: string) =>
    telegramApi("answerCallbackQuery", { callback_query_id: q.id, ...(text ? { text } : {}) }).catch((e) => {
      if (!(e instanceof TelegramError)) throw e;
    });

  const parsed = parseAction(q.data);
  if (!parsed || q.message?.chat.type !== "private") return void (await answer());
  const chatId = String(q.message.chat.id);
  const userId = await userOfChat(chatId);
  if (!userId) return void (await answer(NOT_LINKED));
  // Chỉ thao tác trên thông báo của chính người đang liên kết với chat này
  const n = await prisma.notification.findFirst({ where: { id: parsed.id, userId } });
  if (!n || !isNotificationType(n.type)) return void (await answer("Thông báo này không còn trong workspace."));

  const label = NOTIFICATION_TYPES[n.type].label;
  if (parsed.action === "seen") {
    if (!n.readAt) await setRead(userId, n.id, true);
    await answer("Đã đánh dấu đã xem");
  } else {
    const on = parsed.action === "unmute";
    await setTelegramEnabled(userId, n.type, on);
    await answer(on ? `Đã bật lại "${label}" trên Telegram` : `Đã tắt "${label}" trên Telegram`);
  }

  const muted = !(await resolvePreference(userId, n.type)).telegram;
  const read = parsed.action === "seen" || n.readAt !== null;
  try {
    await telegramApi("editMessageReplyMarkup", {
      chat_id: chatId,
      message_id: q.message.message_id,
      reply_markup: { inline_keyboard: noticeButtons({ id: n.id, link: n.link, read, muted }) },
    });
  } catch (e) {
    // Bấm hai lần liền (nút không đổi) hoặc tin đã bị xóa: không sao
    if (!(e instanceof TelegramError)) throw e;
  }
}

export async function handleUpdate(u: TgUpdate): Promise<void> {
  if (u.callback_query) return handleButton(u.callback_query);
  const m = u.message;
  if (!m?.text || m.chat.type !== "private") return;
  const cmd = /^\/([a-z_]+)(?:@\w+)?(?:\s+(\S+))?/i.exec(m.text);
  if (!cmd) return;
  const chatId = String(m.chat.id);
  const name = cmd[1].toLowerCase();

  switch (name) {
    case "start": {
      const linked = cmd[2]
        ? await redeemCode(cmd[2], { id: chatId, username: m.from?.username, firstName: m.from?.first_name })
        : null;
      if (linked) {
        return reply(
          chatId,
          `✅ <b>Đã kết nối MTWorkspace</b>\nTài khoản: ${escapeHtml(linked.name)}\n\n` +
            "Đây là bot tự động. Bạn sẽ nhận các loại thông báo đã bật trong Cài đặt › Thông báo.\n" +
            "Gửi /today để xem lịch hôm nay, /stop để ngừng nhận tin."
        );
      }
      return reply(chatId, `${cmd[2] ? "Liên kết không hợp lệ hoặc đã hết hạn." : "Đây là bot thông báo tự động của MTWorkspace."}\n${HOW_TO_LINK}`);
    }
    case "stop":
      return reply(
        chatId,
        (await unlinkChat(chatId)) ? `Đã ngắt liên kết. Bạn sẽ không nhận tin nữa.\nMuốn nhận lại: ${HOW_TO_LINK}` : NOT_LINKED
      );
    case "settings":
      return reply(chatId, settingsMessage());
    case "today":
    case "week":
    case "exams":
    case "grades": {
      const userId = await userOfChat(chatId);
      return reply(chatId, userId ? await answerQuery(name, userId) : `${NOT_LINKED}\n${HOW_TO_LINK}`);
    }
    default:
      return reply(chatId, `Bot chưa hỗ trợ lệnh này. Các lệnh có sẵn:\n${BOT_COMMANDS.map((c) => `/${c.command} – ${c.description}`).join("\n")}`);
  }
}
