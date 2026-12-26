// N0 (docs/NOTIFICATIONS_PLAN.md): kiểm tra Telegram Bot trước khi tích hợp.
// Không cần thư viện. Không bao giờ in token. Chạy:
//   node --env-file=.env scripts/telegram-n0.mjs <lệnh>
// Lệnh:
//   me        Thông tin bot (getMe), trạng thái webhook
//   setup     Đặt danh sách lệnh, mô tả bot (setMyCommands, setMyDescription, setMyShortDescription)
//   link      Tạo deep link liên kết thử, chờ người dùng bấm Start (getUpdates), lưu chat_id vào thư mục tạm
//   send      Gửi tin thử (HTML, escape ký tự đặc biệt, nút bấm, tin không chuông) tới chat đã liên kết
//   callback  Chờ người dùng bấm nút trong tin thử, trả lời callback
//   limits    Gửi 5 tin liên tiếp để xem giới hạn tốc độ / lỗi 429
//   forget    Xóa chat_id đã lưu tạm

import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const TOKEN = process.env.TELEGRAM_BOT_TOKEN?.trim();
const STATE = join(tmpdir(), "mtworkspace-telegram-n0.json");
const APP_URL = process.env.APP_PUBLIC_URL?.trim() || "";

if (!TOKEN) {
  console.error("Thiếu TELEGRAM_BOT_TOKEN trong .env (xem .env.example).");
  process.exit(1);
}

/** Gọi Bot API; lỗi chỉ in mã + mô tả của Telegram, không in URL (chứa token) */
async function api(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
  if (!data.ok) {
    const err = new Error(`${method}: ${data.error_code ?? res.status} ${data.description ?? ""}`.trim());
    err.code = data.error_code ?? res.status;
    err.retryAfter = data.parameters?.retry_after;
    throw err;
  }
  return data.result;
}

const loadState = () => (existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : {});
const saveState = (s) => writeFileSync(STATE, JSON.stringify(s), "utf8");
const mask = (id) => String(id).replace(/^(-?\d{2})\d+(\d{2})$/, "$1…$2");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Long polling trong `seconds` giây, trả các update thỏa `match` */
async function poll(seconds, match) {
  const until = Date.now() + seconds * 1000;
  let offset = loadState().offset;
  while (Date.now() < until) {
    const updates = await api("getUpdates", { offset, timeout: 25, allowed_updates: ["message", "callback_query"] });
    for (const u of updates) {
      offset = u.update_id + 1;
      saveState({ ...loadState(), offset });
      const hit = match(u);
      if (hit) return hit;
    }
  }
  return null;
}

async function cmdMe() {
  const me = await api("getMe");
  const wh = await api("getWebhookInfo");
  console.log("Bot:", `@${me.username}`, `(${me.first_name})`);
  console.log("Vào nhóm được:", me.can_join_groups, "· Đọc mọi tin trong nhóm:", me.can_read_all_group_messages);
  console.log("Webhook:", wh.url ? "ĐANG BẬT (polling sẽ lỗi 409)" : "không có (polling dùng được)", "· Cập nhật đang chờ:", wh.pending_update_count);
  const envName = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "");
  if (envName && envName !== me.username) console.log(`⚠️ TELEGRAM_BOT_USERNAME (${envName}) khác username thật (${me.username})`);
}

async function cmdSetup() {
  await api("setMyCommands", {
    commands: [
      { command: "today", description: "Lịch học hôm nay" },
      { command: "week", description: "Tóm tắt tuần này" },
      { command: "exams", description: "Lịch thi sắp tới" },
      { command: "grades", description: "Điểm mới nhất và điểm TBTL" },
      { command: "settings", description: "Cài đặt thông báo" },
      { command: "stop", description: "Ngắt liên kết, dừng nhận tin" },
    ],
  });
  await api("setMyShortDescription", { short_description: "Bot thông báo tự động của MTWorkspace: điểm, lịch thi, thời khóa biểu." });
  await api("setMyDescription", {
    description:
      "Đây là bot tự động của MTWorkspace. Bot gửi thông báo điểm mới, lịch thi và thời khóa biểu cho tài khoản workspace đã liên kết. " +
      "Để liên kết, vào Cài đặt › Thông báo trong workspace và bấm Kết nối Telegram. Gửi /stop để ngừng nhận tin.",
  });
  console.log("Đã đặt danh sách lệnh và mô tả bot.");
}

async function cmdLink() {
  const me = await api("getMe");
  const wh = await api("getWebhookInfo");
  if (wh.url) throw new Error("Bot đang đặt webhook, polling không dùng được. Xóa bằng deleteWebhook trước.");
  const code = randomBytes(24).toString("base64url"); // 32 ký tự [A-Za-z0-9_-], giới hạn start là 64
  console.log("Mở liên kết này trên thiết bị có Telegram rồi bấm Start (chờ tối đa 3 phút):");
  console.log(`  https://t.me/${me.username}?start=${code}`);
  const hit = await poll(180, (u) => {
    const m = u.message;
    if (!m?.text?.startsWith("/start")) return null;
    if (m.chat.type !== "private") return null;
    const payload = m.text.split(/\s+/)[1] ?? "";
    return { chatId: m.chat.id, ok: payload === code, payload, name: m.from?.first_name, username: m.from?.username };
  });
  if (!hit) return console.log("Hết thời gian, chưa nhận được /start.");
  if (!hit.ok) {
    console.log(`Nhận /start nhưng mã không khớp (${hit.payload ? "sai mã" : "không có mã"}). Bot sẽ hướng dẫn lấy liên kết mới.`);
    await api("sendMessage", { chat_id: hit.chatId, text: "Liên kết không hợp lệ hoặc đã hết hạn. Vào Cài đặt › Thông báo trong MTWorkspace để lấy liên kết mới." });
    return;
  }
  saveState({ ...loadState(), chatId: hit.chatId });
  console.log(`Đã khớp mã. Chat ${mask(hit.chatId)} (${hit.name ?? ""}${hit.username ? " @" + hit.username : ""}) lưu tạm tại thư mục temp.`);
  await api("sendMessage", {
    chat_id: hit.chatId,
    parse_mode: "HTML",
    text:
      "✅ <b>Đã kết nối MTWorkspace</b>\n" +
      "Đây là bot tự động. Bạn sẽ nhận thông báo điểm mới, lịch thi và thời khóa biểu.\n" +
      "Gửi /stop để ngừng nhận tin.",
  });
}

function needChat() {
  const { chatId } = loadState();
  if (!chatId) {
    console.error("Chưa có chat đã liên kết. Chạy lệnh `link` trước.");
    process.exit(1);
  }
  return chatId;
}

async function cmdSend() {
  const chatId = needChat();
  const keyboard = [
    [
      { text: "Đã xem", callback_data: "n0:read" },
      { text: "Tắt loại này", callback_data: "n0:mute:G1" },
    ],
  ];
  if (/^https:\/\//.test(APP_URL)) keyboard.push([{ text: "Mở workspace", url: `${APP_URL}/academic-results` }]);
  const course = "Lập trình <C++> & Hệ thống"; // thử escape
  const r1 = await api("sendMessage", {
    chat_id: chatId,
    parse_mode: "HTML",
    text:
      `📊 <b>Có điểm mới</b>\n` +
      `<b>CO3001</b> ${esc(course)}: 8.7 (A)\n` +
      `Điểm TBTL: 3.52 → 3.53\n\n<i>(Tin thử N0, không phải điểm thật)</i>`,
    reply_markup: { inline_keyboard: keyboard },
    link_preview_options: { is_disabled: true },
  });
  const r2 = await api("sendMessage", {
    chat_id: chatId,
    text: "🔕 Tin thử gửi không chuông (disable_notification).",
    disable_notification: true,
  });
  console.log("Đã gửi 2 tin thử:", r1.message_id, r2.message_id, APP_URL ? "" : "(không có nút Mở workspace vì APP_PUBLIC_URL chưa đặt hoặc không phải https)");
}

async function cmdCallback() {
  needChat();
  console.log("Bấm nút 'Đã xem' hoặc 'Tắt loại này' trong tin thử (chờ tối đa 2 phút)…");
  const hit = await poll(120, (u) => (u.callback_query?.data?.startsWith("n0:") ? u.callback_query : null));
  if (!hit) return console.log("Hết thời gian, chưa có callback.");
  await api("answerCallbackQuery", { callback_query_id: hit.id, text: hit.data === "n0:read" ? "Đã đánh dấu đã xem" : "Đã tắt loại G1 (thử)" });
  console.log("Nhận callback:", hit.data, "· đã trả lời.");
}

async function cmdLimits() {
  const chatId = needChat();
  for (let i = 1; i <= 5; i++) {
    const t = Date.now();
    try {
      await api("sendMessage", { chat_id: chatId, text: `Tin thử tốc độ ${i}/5`, disable_notification: true });
      console.log(`Tin ${i}: ok (${Date.now() - t} ms)`);
    } catch (e) {
      console.log(`Tin ${i}: ${e.message}${e.retryAfter ? ` · retry_after ${e.retryAfter}s` : ""}`);
      if (e.retryAfter) await new Promise((r) => setTimeout(r, e.retryAfter * 1000));
    }
  }
}

const commands = {
  me: cmdMe,
  setup: cmdSetup,
  link: cmdLink,
  send: cmdSend,
  callback: cmdCallback,
  limits: cmdLimits,
  forget: async () => {
    if (existsSync(STATE)) rmSync(STATE);
    console.log("Đã xóa chat_id lưu tạm.");
  },
};

const name = process.argv[2];
if (!commands[name]) {
  console.log("Lệnh: me | setup | link | send | callback | limits | forget");
  process.exit(name ? 1 : 0);
}
commands[name]().catch((e) => {
  console.error("Lỗi:", e.message);
  if (e.code === 401) console.error("Token sai hoặc đã bị thu hồi.");
  if (e.code === 409) console.error("Xung đột: đang có webhook hoặc tiến trình khác gọi getUpdates.");
  if (e.code === 403) console.error("Người dùng đã chặn bot hoặc chưa bấm Start.");
  process.exit(1);
});
