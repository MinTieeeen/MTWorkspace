// So sánh lịch thi giữa hai lần đồng bộ → E1 (mới), E2 (đổi), E3 (mất), E6 (trùng giờ). Thuần.

import { mergeNotices } from "./merge";
import type { NotifyInput } from "./notify";
import { pairRows } from "./pair-rows";
import { MINUTE_MS, campusLabel, dayLabel, roomLabel, vnDate, vnMs } from "./vn-time";

export interface ExamRow {
  examId: number;
  semesterYearCode: string;
  subjectCode: string;
  subjectName: string;
  examType: string;
  /** YYYY-MM-DD, rỗng khi chưa xếp ngày */
  examDate: string;
  startTime: string;
  durationMinutes: number;
  campusCode: string | null;
  roomCode: string | null;
  seatOrder: number | null;
  examNote: string | null;
}

export const examKey = (e: ExamRow) => `${e.semesterYearCode}|${e.subjectCode}|${e.examType}`;
export const examStart = (e: ExamRow) => vnMs(e.examDate, e.startTime);
export const examEnd = (e: ExamRow) => examStart(e) + e.durationMinutes * MINUTE_MS;

const kind = (e: ExamRow) => (e.examType === "GK" ? "giữa kỳ" : e.examType === "CK" ? "cuối kỳ" : e.examType === "THILAI" ? "lại" : e.examType);

/** "B6-110, CS2, STT 23" */
export const examPlace = (e: ExamRow) =>
  [roomLabel(e.roomCode) ?? "chưa xếp phòng", campusLabel(e.campusCode), e.seatOrder ? `STT ${e.seatOrder}` : null].filter(Boolean).join(", ");

const when = (e: ExamRow) => (e.examDate ? `${e.startTime} ${dayLabel(e.examDate)}` : "chưa có ngày");

/** Các trường so sánh, theo dạng hiển thị */
const FIELDS: [label: string, value: (e: ExamRow) => string][] = [
  ["ngày", (e) => dayLabel(e.examDate)],
  ["giờ", (e) => e.startTime],
  ["thời lượng", (e) => `${e.durationMinutes} phút`],
  ["phòng", (e) => roomLabel(e.roomCode) ?? "chưa xếp"],
  ["cơ sở", (e) => campusLabel(e.campusCode) ?? "chưa rõ"],
  ["STT", (e) => (e.seatOrder ? String(e.seatOrder) : "chưa có")],
  ["ghi chú", (e) => e.examNote?.trim() || "không có"],
];

const notOver = (e: ExamRow, now: Date) => {
  const end = examEnd(e);
  return Number.isNaN(end) || end > now.getTime();
};

const eventAt = (...exams: ExamRow[]) => {
  const t = exams.map(examStart).filter((x) => !Number.isNaN(x));
  return t.length ? { eventAt: new Date(Math.min(...t)).toISOString() } : {};
};

/** Các cặp môn khác nhau có giờ thi giao nhau */
export function examClashes(exams: ExamRow[]): [ExamRow, ExamRow][] {
  const list = exams.filter((e) => !Number.isNaN(examStart(e))).sort((a, b) => examStart(a) - examStart(b) || a.examId - b.examId);
  return list.flatMap((a, i) =>
    list
      .slice(i + 1)
      .filter((b) => b.subjectCode !== a.subjectCode && examStart(b) < examEnd(a))
      .map((b): [ExamRow, ExamRow] => [a, b])
  );
}

export function examEvents(opts: { before: ExamRow[]; after: ExamRow[]; deleted: ExamRow[]; now: Date }): NotifyInput[] {
  const { before, after, deleted, now } = opts;
  const out: NotifyInput[] = [];
  const today = vnDate(now);
  const touched = new Set<number>();
  const { kept, added, removed } = pairRows({ before, after, deleted, id: (e) => e.examId, keys: [examKey] });

  for (const e of added.filter((x) => notOver(x, now))) {
    touched.add(e.examId);
    out.push({
      type: "E1",
      title: `Lịch thi ${kind(e)} ${e.subjectCode}`,
      body: `${e.subjectCode} ${e.subjectName}: thi ${kind(e)} ${when(e)}, ${examPlace(e)}`,
      link: "/exams",
      data: { course: e.subjectCode, examId: e.examId, ...eventAt(e) },
      dedupeKey: `${examKey(e)}:${e.examDate}:${e.startTime}:${today}`,
    });
  }

  for (const [old, e] of kept) {
    if (!notOver(old, now) && !notOver(e, now)) continue;
    const diffs = FIELDS.filter(([, f]) => f(old) !== f(e)).map(([label, f]) => `${label} ${f(old)} → ${f(e)}`);
    if (diffs.length === 0) continue;
    touched.add(e.examId);
    out.push({
      type: "E2",
      title: `Đổi lịch thi ${e.subjectCode}`,
      body: `${e.subjectCode} ${e.subjectName} (${kind(e)}): ${diffs.join("; ")}`,
      link: "/exams",
      data: { course: e.subjectCode, examId: e.examId, ...eventAt(old, e) },
      dedupeKey: `${examKey(e)}:${diffs.join(";")}:${today}`,
    });
  }

  for (const e of removed.filter((x) => notOver(x, now))) {
    out.push({
      type: "E3",
      title: `Lịch thi ${e.subjectCode} không còn trên myBK`,
      body: `${e.subjectCode} ${e.subjectName}: lịch thi ${kind(e)} ${when(e)} không còn trên myBK, hãy kiểm tra lại.`,
      link: "/exams",
      data: { course: e.subjectCode, ...eventAt(e) },
      dedupeKey: `${examKey(e)}:${e.examDate}:${today}`,
    });
  }

  // Chỉ báo cặp có ít nhất một môn vừa thêm / vừa đổi trong lần này
  for (const [a, b] of examClashes(after.filter((x) => notOver(x, now)))) {
    if (!touched.has(a.examId) && !touched.has(b.examId)) continue;
    const pair = [a, b].map((e) => `${examKey(e)}@${e.examDate} ${e.startTime}`).sort();
    out.push({
      type: "E6",
      title: `Trùng giờ thi: ${a.subjectCode} và ${b.subjectCode}`,
      body: `${a.subjectCode} (${a.startTime}) và ${b.subjectCode} (${b.startTime}) cùng thi ${dayLabel(b.examDate)}. Hãy liên hệ phòng đào tạo.`,
      link: "/exams",
      data: eventAt(a, b),
      dedupeKey: pair.join("&"),
    });
  }
  return mergeNotices(out);
}
