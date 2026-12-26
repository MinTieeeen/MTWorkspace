// Giờ Việt Nam cho thông báo và bộ nhắc (thuần; không phụ thuộc múi giờ của máy chủ).

import { DAY_SHORT } from "@/lib/format";

const VN_OFFSET_MS = 7 * 3_600_000; // Việt Nam không đổi giờ mùa
export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;

/** Ngày hiện tại ở Việt Nam, dạng YYYY-MM-DD */
export const vnDate = (now: Date) => new Date(now.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);

/** Thời điểm (ms) của ngày + giờ Việt Nam; NaN khi thiếu hoặc sai dạng. Nhận cả "7:00" */
export function vnMs(isoDate: string, time: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || !/^\d{1,2}:\d{2}$/.test(time)) return NaN;
  return Date.parse(`${isoDate}T${time.padStart(5, "0")}:00+07:00`);
}

export const addDays = (isoDate: string, n: number) =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** Thứ theo quy ước myBK: 2 = Thứ 2 ... 7 = Thứ 7, 8 = CN */
export function bkDay(isoDate: string): number {
  const d = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
  return d === 0 ? 8 : d + 1;
}

/** "Thứ 5 15/01" */
export function dayLabel(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return "chưa có ngày";
  const [, m, d] = isoDate.split("-");
  return `${DAY_SHORT[bkDay(isoDate)]} ${d}/${m}`;
}

/** "BK.B6-110" → "B6-110"; "------" (chưa xếp) → null */
export function roomLabel(code: string | null | undefined): string | null {
  const c = (code ?? "").trim().replace(/^BK\./, "");
  return !c || /^-+$/.test(c) ? null : c;
}

/** "BK-CS2" → "CS2" */
export const campusLabel = (code: string | null | undefined) => (code ?? "").trim().replace(/^BK-/, "") || null;

/** "20261" → "HK1 26-27" */
export function semesterLabel(code: string): string {
  const y = Number(code.slice(0, 4));
  return code.length === 5 && y ? `HK${code[4]} ${String(y % 100).padStart(2, "0")}-${String((y + 1) % 100).padStart(2, "0")}` : code;
}
