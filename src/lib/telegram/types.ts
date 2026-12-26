/** Trạng thái liên kết Telegram trả về cho client (không có chat.id) */
export interface TelegramLinkView {
  /** Máy chủ đã cấu hình bot */
  configured: boolean;
  status: "NONE" | "ACTIVE" | "BLOCKED";
  username: string | null;
  firstName: string | null;
  linkedAt: string | null;
}
