// So sánh thời khóa biểu giữa hai lần đồng bộ → T1 (TKB học kỳ mới), T2 (buổi học đổi), T3 (thêm / bỏ môn). Thuần.

import { DAY_SHORT } from "@/lib/format";
import { classStart, isScheduledRow, sessionDates, type ClassRow } from "./class-sessions";
import { mergeNotices, shortHash } from "./merge";
import type { NotifyInput } from "./notify";
import { pairRows } from "./pair-rows";
import { campusLabel, roomLabel, semesterLabel, vnDate } from "./vn-time";

export const classKey = (r: ClassRow) => `${r.semesterYearCode}|${r.subjectCode}|${r.classGroup ?? ""}`;
export const slotKey = (r: ClassRow) => `${classKey(r)}|${r.dayOfWeek}|${r.startLesson}`;

/** [35,36,37,40] → "35-37, 40" */
export function weekRanges(weeks: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < weeks.length; i++) {
    const from = weeks[i];
    while (weeks[i + 1] === weeks[i] + 1) i++;
    out.push(weeks[i] === from ? `${from}` : `${from}-${weeks[i]}`);
  }
  return out.join(", ") || "không còn buổi";
}

const slot = (r: ClassRow) =>
  isScheduledRow(r) ? `${DAY_SHORT[r.dayOfWeek]} ${r.startTime.padStart(5, "0")}` : "chưa xếp lịch";
const lessons = (r: ClassRow) => (isScheduledRow(r) ? `${r.startLesson}-${r.startLesson + r.numOfLesson - 1}` : "chưa xếp");
const room = (r: ClassRow) => [roomLabel(r.roomCode) ?? "chưa xếp", campusLabel(r.campusCode)].filter(Boolean).join(" ");

export function timetableEvents(opts: {
  before: ClassRow[];
  after: ClassRow[];
  deleted: ClassRow[];
  now: Date;
}): NotifyInput[] {
  const { before, after, deleted, now } = opts;
  const today = vnDate(now);
  const left = (r: ClassRow) => sessionDates(r).filter((s) => s.date >= today);
  // Học kỳ đã học xong: thay đổi không còn ý nghĩa
  const all = [...before, ...after];
  if (all.some(isScheduledRow) && !all.some((r) => left(r).length > 0)) return [];

  const subjects = (rows: ClassRow[]) => new Map(rows.map((r) => [r.subjectCode, r]));
  const current = subjects(after);

  if (before.length === 0) {
    if (after.length === 0) return [];
    const credits = [...current.keys()].reduce(
      (sum, code) => sum + Math.max(...after.filter((r) => r.subjectCode === code).map((r) => r.numOfCredits)),
      0
    );
    const sem = after[0].semesterYearCode;
    return [
      {
        type: "T1",
        title: `Đã có thời khóa biểu ${semesterLabel(sem)}`,
        body: `${current.size} môn, ${credits} tín chỉ: ${[...current.keys()].join(", ")}`,
        link: "/timetable",
        data: { semester: sem },
        dedupeKey: sem,
      },
    ];
  }

  const out: NotifyInput[] = [];
  const old = subjects(before);
  const { kept, added } = pairRows({ before, after, deleted, id: (r) => r.scheduleId, keys: [slotKey, classKey] });

  // Môn thêm / môn bỏ. Môn vắng tạm thời vẫn còn trong CSDL nên chỉ báo khi hàng cuối của môn bị xóa thật
  const goneIds = new Set(deleted.map((r) => r.scheduleId));
  const dropped = [...old].filter(
    ([code]) => !current.has(code) && before.filter((r) => r.subjectCode === code).every((r) => goneIds.has(r.scheduleId))
  );
  for (const [verb, list] of [["Thêm", [...current].filter(([code]) => !old.has(code))], ["Bỏ", dropped]] as const) {
    for (const [code, r] of list) {
      out.push({
        type: "T3",
        title: verb === "Thêm" ? `Thêm môn ${code} vào TKB` : `${code} không còn trong TKB`,
        body:
          verb === "Thêm"
            ? `${code} ${r.subjectNameVi}: được thêm vào TKB ${semesterLabel(r.semesterYearCode)}, ${slot(r)}`
            : `${code} ${r.subjectNameVi}: không còn trong TKB ${semesterLabel(r.semesterYearCode)}`,
        link: "/timetable",
        data: { course: code },
        dedupeKey: `${r.semesterYearCode}:${code}:${verb}:${today}`,
      });
    }
  }

  const change = (r: ClassRow, detail: string, next: ClassRow[]) => {
    const starts = next.flatMap((x) => left(x).slice(0, 1).map((s) => classStart(x, s.date))).filter((t) => t > now.getTime());
    out.push({
      type: "T2",
      title: `Buổi học ${r.subjectCode} thay đổi`,
      body: `${r.subjectCode} ${r.subjectNameVi} (${slot(r)}): ${detail}`,
      link: "/timetable",
      data: { course: r.subjectCode, ...(starts.length ? { eventAt: new Date(Math.min(...starts)).toISOString() } : {}) },
      dedupeKey: `${slotKey(r)}:${shortHash(detail)}:${today}`,
    });
  };

  for (const [a, b] of kept) {
    const weeksA = left(a).map((s) => s.week);
    const weeksB = left(b).map((s) => s.week);
    if (weeksA.length === 0 && weeksB.length === 0 && (isScheduledRow(a) || isScheduledRow(b))) continue;
    const diffs: string[] = [];
    const cmp = (label: string, f: (r: ClassRow) => string) => {
      if (f(a) !== f(b)) diffs.push(`${label} ${f(a)} → ${f(b)}`);
    };
    cmp("lịch", slot);
    cmp("tiết", lessons);
    cmp("phòng", room);
    // Chỉ so các tuần còn lại, và so theo tuần (đổi thứ đã nằm ở "lịch")
    if (weekRanges(weeksA) !== weekRanges(weeksB) && a.dayOfWeek === b.dayOfWeek && isScheduledRow(a) && isScheduledRow(b)) {
      diffs.push(`tuần học còn lại ${weekRanges(weeksA)} → ${weekRanges(weeksB)}`);
    }
    cmp("giảng viên", (r) => r.employeeName?.trim() || "chưa có");
    if (diffs.length) change(a, diffs.join("; "), [a, b]);
  }
  // Thêm / bớt một buổi của môn đang học
  for (const r of added) {
    if (old.has(r.subjectCode) && left(r).length) change(r, `thêm buổi, phòng ${room(r)}, tuần ${weekRanges(left(r).map((s) => s.week))}`, [r]);
  }
  const slots = new Set(after.map(slotKey));
  for (const r of before.filter((x) => goneIds.has(x.scheduleId) && !slots.has(slotKey(x)))) {
    if (current.has(r.subjectCode) && left(r).length) change(r, "buổi này không còn trên myBK", [r]);
  }
  return mergeNotices(out);
}
