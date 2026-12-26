// Các nhắc theo giờ E4, E5, T4, T5, T6 tại một thời điểm (thuần; không gọi myBK, không đụng database).
// Mỗi nhắc có một khoảng thời gian hiệu lực nên máy chủ tắt vài phút vẫn nhắc bù; dedupeKey bảo đảm chỉ một lần.
// Nội dung dùng giờ tuyệt đối ("07:00"), vì tin có thể đến trễ do giờ yên lặng hoặc lỗi mạng.

import { classStart, sessionsOn, type ClassRow } from "./class-sessions";
import { examPlace, examStart, type ExamRow } from "./exam-events";
import type { NotifyInput } from "./notify";
import { MINUTE_MS, addDays, bkDay, campusLabel, dayLabel, roomLabel, vnDate, vnMs } from "./vn-time";

const EVENING = "20:00";
/** Nhắc bù tóm tắt buổi sáng trong vòng ngần này */
const DIGEST_WINDOW_MS = 3 * 60 * MINUTE_MS;
const CLASS_GROUP_MS = 30 * MINUTE_MS;

export interface ReminderInput {
  now: Date;
  exams: { row: ExamRow; gone: boolean }[];
  classes: ClassRow[];
  morningDigestAt: string;
  examLeadMinutes: number;
  classLeadMinutes: number;
}

const iso = (ms: number) => new Date(ms).toISOString();
const checkAgain = (gone: boolean) => (gone ? " (không còn thấy trên myBK, hãy kiểm tra lại)" : "");
const classPlace = (r: ClassRow) => [roomLabel(r.roomCode) ?? "chưa xếp phòng", campusLabel(r.campusCode)].filter(Boolean).join(", ");
const hhmm = (t: string) => t.padStart(5, "0");
const classLine = (r: ClassRow) => `${hhmm(r.startTime)} ${r.subjectCode} ${r.subjectNameVi}, ${classPlace(r)}`;

export function dueReminders(o: ReminderInput): NotifyInput[] {
  const now = o.now.getTime();
  const today = vnDate(o.now);
  const out: NotifyInput[] = [];
  const examsOn = (date: string) =>
    o.exams.filter(({ row }) => row.examDate === date && !Number.isNaN(examStart(row))).sort((a, b) => examStart(a.row) - examStart(b.row));
  const examLine = ({ row, gone }: ReminderInput["exams"][number]) =>
    `${row.startTime} ${row.subjectCode} ${row.subjectName}, ${examPlace(row)}${checkAgain(gone)}`;

  // E4: 20:00 tối hôm trước
  const tomorrow = addDays(today, 1);
  const nextExams = examsOn(tomorrow);
  if (nextExams.length > 0 && now >= vnMs(today, EVENING)) {
    const many = nextExams.length > 1;
    out.push({
      type: "E4",
      title: many ? `${nextExams.length} môn thi ${dayLabel(tomorrow)}` : `Thi ${nextExams[0].row.subjectCode} ${dayLabel(tomorrow)}`,
      body: nextExams.map((e) => (many ? "• " : "") + examLine(e)).join("\n"),
      link: "/exams",
      data: { expiresAt: iso(examStart(nextExams[nextExams.length - 1].row)) },
      dedupeKey: tomorrow,
    });
  }

  // E5: trước giờ thi (có thể rơi vào ngày hôm trước nếu đặt thời gian nhắc dài)
  for (const e of [...examsOn(today), ...nextExams]) {
    const start = examStart(e.row);
    if (now < start - o.examLeadMinutes * MINUTE_MS || now >= start) continue;
    out.push({
      type: "E5",
      title: `Sắp thi ${e.row.subjectCode} lúc ${e.row.startTime}`,
      body: `${e.row.subjectName}, ${dayLabel(e.row.examDate)}, ${examPlace(e.row)}${checkAgain(e.gone)}`,
      link: "/exams",
      data: { course: e.row.subjectCode, eventAt: iso(start), expiresAt: iso(start) },
      dedupeKey: `${e.row.semesterYearCode}:${e.row.subjectCode}:${e.row.examType}:${iso(start)}`,
    });
  }

  // T4: tóm tắt buổi sáng, chỉ ngày có lịch
  const classesToday = sessionsOn(o.classes, today);
  const digest = vnMs(today, o.morningDigestAt);
  if (now >= digest && now < digest + DIGEST_WINDOW_MS) {
    const items = [
      ...classesToday.map((r) => ({ at: classStart(r, today), line: classLine(r) })),
      ...examsOn(today).map((e) => ({ at: examStart(e.row), line: `${examLine(e)} (thi)` })),
    ].sort((a, b) => a.at - b.at);
    const last = items[items.length - 1];
    if (last && last.at > now) {
      out.push({
        type: "T4",
        title: `Lịch hôm nay, ${dayLabel(today)}`,
        body: items.map((i) => `• ${i.line}`).join("\n"),
        link: "/timetable",
        data: { expiresAt: iso(last.at) },
        dedupeKey: today,
      });
    }
  }

  // T5: trước giờ học; các lớp bắt đầu trong vòng 30 phút gộp thành một tin
  for (const date of [today, tomorrow]) {
    const groups: ClassRow[][] = [];
    for (const r of date === today ? classesToday : sessionsOn(o.classes, date)) {
      const g = groups[groups.length - 1];
      if (g && classStart(r, date) - classStart(g[0], date) < CLASS_GROUP_MS) g.push(r);
      else groups.push([r]);
    }
    for (const g of groups) {
      const start = classStart(g[0], date);
      if (now < start - o.classLeadMinutes * MINUTE_MS || now >= start) continue;
      out.push({
        type: "T5",
        title: `${hhmm(g[0].startTime)} học ${g.map((r) => r.subjectCode).join(", ")}`,
        body: g.length > 1 ? g.map((r) => `• ${classLine(r)}`).join("\n") : `${g[0].subjectNameVi}, ${classPlace(g[0])}`,
        link: "/timetable",
        data: { eventAt: iso(start), expiresAt: iso(start) },
        dedupeKey: iso(start),
      });
    }
  }

  // T6: tối Chủ nhật, cho tuần sau
  if (bkDay(today) === 8 && now >= vnMs(today, EVENING)) {
    const days = [1, 2, 3, 4, 5, 6, 7].map((n) => addDays(today, n));
    const perDay = days.map((d) => ({ d, n: sessionsOn(o.classes, d).length })).filter((x) => x.n > 0);
    const exams = days.flatMap(examsOn);
    if (perDay.length > 0 || exams.length > 0) {
      const lines = [
        perDay.length
          ? `${perDay.reduce((a, x) => a + x.n, 0)} buổi học: ${perDay.map((x) => `${dayLabel(x.d)} (${x.n})`).join(", ")}`
          : "Không có buổi học",
        ...exams.map((e) => `• Thi ${e.row.subjectCode}: ${e.row.startTime} ${dayLabel(e.row.examDate)}, ${examPlace(e.row)}${checkAgain(e.gone)}`),
      ];
      out.push({
        type: "T6",
        title: `Tuần tới, ${dayLabel(days[0]).split(" ").pop()} đến ${dayLabel(days[6]).split(" ").pop()}`,
        body: lines.join("\n"),
        link: "/timetable",
        data: { expiresAt: iso(vnMs(days[6], "23:59")) },
        dedupeKey: days[0],
      });
    }
  }
  return out;
}
