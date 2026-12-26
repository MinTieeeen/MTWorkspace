// Dựng nội dung tin Telegram và tính giờ yên lặng (thuần, không đụng database).

import type { CourseGradeData } from "@/lib/notifications/grade-events";
import { isQuietAt } from "@/lib/notifications/quiet";
import type { SemesterGradeData } from "@/lib/notifications/term-events";
import type { NotificationCategory, SettingsView } from "@/lib/notifications/types";
import { semesterLabel } from "@/lib/notifications/vn-time";
import { publicBase, type Button, type OutgoingMessage } from "./api";

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const ICON: Record<NotificationCategory, string> = { GRADE: "📊", EXAM: "📝", TIMETABLE: "📅", SYSTEM: "⚙️" };

export interface RenderInput {
  id: string;
  type: string;
  category: string;
  severity: string;
  title: string;
  body: string;
  link: string | null;
  dataJson: unknown;
}

/** Việc của nút trong tin: đánh dấu đã xem, tắt / bật lại loại thông báo này trên Telegram */
export type NoticeAction = "seen" | "mute" | "unmute";

/** Nút dưới một tin theo trạng thái hiện tại (callback_data tối đa 64 byte) */
export function noticeButtons(
  n: { id: string; link: string | null; read: boolean; muted: boolean },
  publicUrl: string | undefined = process.env.APP_PUBLIC_URL
): Button[][] {
  const base = publicBase(publicUrl);
  const act = (text: string, action: NoticeAction): Button => ({ text, callback_data: `${action}:${n.id}` });
  return [
    // Telegram chỉ nhận nút dẫn tới địa chỉ công khai
    ...(base ? [[{ text: "Mở workspace", url: `${base}${n.link ?? "/notifications"}` }]] : []),
    [...(n.read ? [] : [act("Đã xem", "seen")]), n.muted ? act("Bật lại loại này", "unmute") : act("Tắt loại này", "mute")],
  ];
}

export function parseAction(data: string | undefined): { action: NoticeAction; id: string } | null {
  const m = /^(seen|mute|unmute):([a-z0-9]{1,40})$/i.exec(data ?? "");
  return m ? { action: m[1] as NoticeAction, id: m[2] } : null;
}

const MAX_TEXT = 4000; // Telegram cho tối đa 4096 ký tự

/** Ghép các dòng HTML thành một tin, bỏ bớt dòng cuối nếu quá dài (không cắt giữa thẻ HTML) */
export function joinLines(lines: string[]): string {
  let text = "";
  for (const [i, line] of lines.entries()) {
    if (text.length + line.length > MAX_TEXT) return `${text}\n… và ${lines.length - i} dòng khác`;
    text += (i ? "\n" : "") + line;
  }
  return text;
}

const RULE = "━━━━━━━━━━━━━━";
const creditsText = (n: number) => `${n} tín chỉ`;

/** Tin G1: một môn, từng cột điểm thành phần một dòng, điểm tổng kết ở cuối */
export function courseGradeLines(d: CourseGradeData): string[] {
  return [
    "📊 <b>ĐIỂM TỔNG KẾT MÔN</b>",
    "",
    `<b>${escapeHtml(d.name)}</b>`,
    escapeHtml([d.course, ...(d.credits > 0 ? [creditsText(d.credits)] : []), semesterLabel(d.semester)].join(" · ")),
    ...(d.components.length ? ["", "<b>Điểm thành phần</b>"] : []),
    ...d.components.map((c) => `• ${escapeHtml(c.label)}${c.weight ? ` (${c.weight}%)` : ""}: <b>${escapeHtml(c.result)}</b>`),
    "",
    RULE,
    `🎯 Tổng kết: <b>${escapeHtml(d.result)}</b>`,
    ...(d.failed ? ["", "⚠️ Không đạt, cần đăng ký học lại."] : []),
  ];
}

/** Tin G5 và lệnh /grades: mỗi môn một khối, GPA và điểm TBTL ở cuối */
export function semesterGradeLines(d: SemesterGradeData): string[] {
  const summary = [
    ...(Number(d.gpa) > 0 ? [`🎯 GPA học kỳ: <b>${escapeHtml(d.gpa!)}</b>`] : []),
    ...(d.total ? [`🎓 Điểm TBTL: <b>${escapeHtml(d.total)}</b>`] : []),
  ];
  return [
    `📚 <b>BẢNG ĐIỂM ${escapeHtml(semesterLabel(d.semester))}</b>`,
    ...d.courses.flatMap((c, i) => [
      "",
      `${i + 1}. <b>${escapeHtml(c.name)}</b>`,
      escapeHtml([c.course, ...(c.credits > 0 ? [creditsText(c.credits)] : [])].join(" · ")),
      `Điểm: <b>${escapeHtml(c.result)}</b>`,
    ]),
    ...(summary.length ? ["", RULE, ...summary] : []),
  ];
}

export function renderMessage(
  n: RenderInput,
  s: Pick<SettingsView, "hideScores" | "silentLowPriority">,
  publicUrl: string | undefined = process.env.APP_PUBLIC_URL
): OutgoingMessage {
  let lines = [`${ICON[n.category as NotificationCategory] ?? "🔔"} <b>${escapeHtml(n.title)}</b>`, escapeHtml(n.body)];
  if (n.category === "GRADE") {
    const d = (n.dataJson ?? {}) as Partial<CourseGradeData & SemesterGradeData>;
    if (s.hideScores) {
      // Tiêu đề cũng chứa điểm nên thay toàn bộ
      const what = d.course ? `điểm tổng kết ${d.course}` : d.semester ? `đủ điểm ${semesterLabel(d.semester)}` : "cập nhật điểm";
      lines = [`📊 <b>Đã có ${escapeHtml(what)}</b>`, "", "Mở workspace để xem chi tiết."];
    } else if (n.type === "G1" && d.components) {
      lines = courseGradeLines(d as CourseGradeData);
    } else if (n.type === "G5" && d.courses) {
      lines = semesterGradeLines(d as SemesterGradeData);
    }
  }
  return {
    text: joinLines(lines),
    silent: n.severity === "low" && s.silentLowPriority,
    buttons: noticeButtons({ id: n.id, link: n.link, read: false, muted: false }, publicUrl),
  };
}

const VN_OFFSET_MS = 7 * 3_600_000; // Việt Nam không đổi giờ mùa
const DAY_MS = 86_400_000;

/** Đang trong giờ yên lặng (giờ Việt Nam) thì trả về lúc kết thúc, ngược lại null. Bắt đầu = kết thúc là tắt. */
export function quietUntil(now: Date, start: string, end: string): Date | null {
  const local = now.getTime() + VN_OFFSET_MS;
  const time = new Date(local).toISOString().slice(11, 16);
  if (!isQuietAt(time, start, end)) return null;
  const midnight = local - (local % DAY_MS);
  const [h, m] = end.split(":").map(Number);
  // Khoảng qua nửa đêm và đang ở phần tối: kết thúc vào sáng hôm sau
  const endDay = time >= start && start > end ? midnight + DAY_MS : midnight;
  return new Date(endDay + (h * 60 + m) * 60_000 - VN_OFFSET_MS);
}

const URGENT_MS = 12 * 3_600_000;
const timeOf = (data: unknown, field: string) => {
  const v = (data as Record<string, unknown> | null)?.[field];
  return typeof v === "string" ? Date.parse(v) : NaN;
};

/** Tin mức cao về sự kiện diễn ra trong 12 giờ tới: gửi cả trong giờ yên lặng */
export function ignoresQuietHours(n: Pick<RenderInput, "severity" | "dataJson">, now: Date): boolean {
  const left = timeOf(n.dataJson, "eventAt") - now.getTime();
  return n.severity === "high" && left > 0 && left <= URGENT_MS;
}

/** Tin nhắc đã qua giờ sự kiện: gửi nữa chỉ gây nhầm */
export const isExpired = (n: Pick<RenderInput, "dataJson">, now: Date) => timeOf(n.dataJson, "expiresAt") <= now.getTime();
