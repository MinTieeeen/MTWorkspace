// Gọi Telegram Bot API. Không bao giờ đưa URL (chứa token) vào lỗi hay log.

export interface TgUpdate {
  update_id: number;
  message?: {
    text?: string;
    chat: { id: number; type: string };
    from?: { first_name?: string; username?: string };
  };
  /** Người dùng bấm nút trong tin; `message` có thể thiếu khi tin quá cũ */
  callback_query?: {
    id: string;
    data?: string;
    message?: { message_id: number; chat: { id: number; type: string } };
  };
}

/** Loại cập nhật bot nhận (dùng cho cả polling và webhook) */
export const ALLOWED_UPDATES = ["message", "callback_query"];

export class TelegramError extends Error {
  /** `code`: mã lỗi của Telegram; 0 = lỗi mạng / hết thời gian chờ */
  constructor(
    public readonly code: number,
    description: string,
    public readonly retryAfter?: number
  ) {
    super(description);
    this.name = "TelegramError";
  }
  /** Bot bị chặn, tài khoản bị xóa, hoặc cuộc trò chuyện không còn */
  get chatGone() {
    return this.code === 403 || (this.code === 400 && /chat not found/i.test(this.message));
  }
}

export function telegramConfig(): { token: string; username: string } | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const username = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "");
  return token && username ? { token, username } : null;
}

/** Chế độ nhận cập nhật. `webhook` là null khi đang polling; `error` khi bật webhook mà cấu hình chưa đủ */
export function webhookConfig(): { url: string; secret: string } | { error: string } | null {
  if (process.env.TELEGRAM_MODE?.trim().toLowerCase() !== "webhook") return null;
  const base = publicBase();
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ?? "";
  if (!base) return { error: "APP_PUBLIC_URL phải là địa chỉ https công khai" };
  // Telegram chỉ nhận A-Z a-z 0-9 _ - ; đòi ít nhất 16 ký tự để không dò được
  if (!/^[\w-]{16,256}$/.test(secret)) return { error: "TELEGRAM_WEBHOOK_SECRET phải có 16–256 ký tự A-Z, a-z, 0-9, _ hoặc -" };
  return { url: `${base}/api/telegram/webhook`, secret };
}

/** Địa chỉ công khai của workspace, không có / ở cuối; null khi chưa có hoặc không phải https (Telegram không nhận) */
export function publicBase(value: string | undefined = process.env.APP_PUBLIC_URL): string | null {
  const base = value?.trim().replace(/\/+$/, "");
  return base && /^https:\/\//.test(base) ? base : null;
}

export async function telegramApi<T>(
  method: string,
  body: Record<string, unknown> = {},
  opts: { timeoutMs?: number; signal?: AbortSignal } = {}
): Promise<T> {
  const cfg = telegramConfig();
  if (!cfg) throw new TelegramError(401, "Chưa cấu hình bot");
  const timeout = AbortSignal.timeout(opts.timeoutMs ?? 15_000);
  let status = 0;
  let data: { ok?: boolean; result?: T; error_code?: number; description?: string; parameters?: { retry_after?: number } } | null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${cfg.token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: opts.signal ? AbortSignal.any([timeout, opts.signal]) : timeout,
    });
    status = res.status;
    data = await res.json().catch(() => null);
  } catch {
    throw new TelegramError(0, "Lỗi mạng khi gọi Telegram");
  }
  if (!data?.ok) {
    throw new TelegramError(data?.error_code ?? status, data?.description ?? `HTTP ${status}`, data?.parameters?.retry_after);
  }
  return data.result as T;
}

export interface OutgoingMessage {
  text: string;
  silent?: boolean;
  buttons?: Button[][];
}

export type Button = { text: string; url: string } | { text: string; callback_data: string };

/** Gửi một tin HTML; trả về message_id */
export async function sendTelegram(chatId: string, m: OutgoingMessage): Promise<string> {
  const r = await telegramApi<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    parse_mode: "HTML",
    text: m.text,
    disable_notification: Boolean(m.silent),
    link_preview_options: { is_disabled: true },
    ...(m.buttons?.length ? { reply_markup: { inline_keyboard: m.buttons } } : {}),
  });
  return String(r.message_id);
}
