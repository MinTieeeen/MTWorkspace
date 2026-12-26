// Nhịp đồng bộ ngầm theo mùa và thời điểm chạy kế tiếp (thuần). Xem docs/NOTIFICATIONS_PLAN.md mục 4.2.

import { sessionDates, type ClassRow } from "@/lib/notifications/class-sessions";
import { DAY_MS, MINUTE_MS, addDays, vnDate } from "@/lib/notifications/vn-time";

export type SyncJob = "transcript" | "exams" | "timetable";
export const SYNC_JOBS: SyncJob[] = ["timetable", "exams", "transcript"];

const HOUR_MS = 60 * MINUTE_MS;
/** Khoảng cách tối thiểu giữa hai lần chạy cùng việc, kể cả khi máy chủ khởi động lại liên tục */
const MIN_GAP_MS = 5 * MINUTE_MS;
const MAX_BACKOFF_MS = 6 * HOUR_MS;
/** Mùa nhập điểm kéo dài ngần này ngày sau môn thi cuối kỳ cuối cùng */
const GRADING_DAYS = 45;

export function cadenceMs(job: SyncJob, now: Date, data: { exams: { examDate: string; examType: string }[]; classes: ClassRow[] }): number {
  const today = vnDate(now);
  if (job === "transcript") {
    const finals = data.exams.filter((e) => e.examType === "CK" && e.examDate).map((e) => e.examDate).sort();
    // Xét từng đợt thi cuối kỳ: đang thi, hoặc thi xong chưa quá 45 ngày
    const grading = finals.some((d) => d <= today && today <= addDays(d, GRADING_DAYS));
    return grading ? 30 * MINUTE_MS : HOUR_MS;
  }
  if (job === "exams") {
    const near = data.exams.some((e) => e.examDate >= today && e.examDate <= addDays(today, 14));
    return near ? 2 * HOUR_MS : 6 * HOUR_MS;
  }
  // Hai tuần đầu học kỳ (và tuần ngay trước đó): lịch học hay thay đổi
  const firstDay = new Map<string, string>();
  for (const r of data.classes) {
    for (const { date } of sessionDates(r)) {
      const cur = firstDay.get(r.semesterYearCode);
      if (!cur || date < cur) firstDay.set(r.semesterYearCode, date);
    }
  }
  const starting = [...firstDay.values()].some((d) => today >= addDays(d, -7) && today < addDays(d, 14));
  return starting ? 3 * HOUR_MS : 12 * HOUR_MS;
}

/** Lệch giờ cố định theo người dùng + việc (0–10% nhịp), để không gọi myBK cùng lúc */
export function jitterMs(seed: string, cadence: number): number {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Math.round(((h % 1000) / 1000) * 0.1 * cadence);
}

export interface JobHistory {
  /** Lần bắt đầu gần nhất (mọi trạng thái) */
  lastStart: number | null;
  /** Dữ liệu được làm mới gần nhất, kể cả do người dùng mở trang */
  lastFresh: number | null;
  /** Số lần lỗi liên tiếp kể từ lần chạy tốt gần nhất, và lúc lỗi gần nhất */
  failures: number;
  lastFailure: number | null;
}

/** Lỗi: 15, 30, 60 phút ... tối đa 6 giờ */
export const backoffMs = (failures: number) => Math.min(MAX_BACKOFF_MS, 15 * MINUTE_MS * 2 ** Math.min(failures - 1, 10));

export function nextRunAt(h: JobHistory, cadence: number, jitter: number): number {
  const gap = h.lastStart === null ? 0 : h.lastStart + MIN_GAP_MS;
  if (h.failures > 0 && h.lastFailure !== null) return Math.max(gap, h.lastFailure + backoffMs(h.failures));
  return Math.max(gap, h.lastFresh === null ? 0 : h.lastFresh + cadence + jitter);
}

/** Lỗi liên tục quá ngần này thì báo người dùng (S4) */
export const STUCK_MS = DAY_MS;
