// Nội dung trả lời các lệnh /today, /week, /exams, /grades: chỉ đọc dữ liệu đã lưu, không gọi myBK.

import { classStart, sessionsOn, type ClassRow } from "@/lib/notifications/class-sessions";
import { examEnd, examPlace, examStart, type ExamRow } from "@/lib/notifications/exam-events";
import { getPreferences } from "@/lib/notifications/notify";
import { loadSchedule } from "@/lib/notifications/schedule";
import { currentCumulative } from "@/lib/notifications/sync-notices";
import { courseResults, cumulativeText } from "@/lib/notifications/term-events";
import { addDays, campusLabel, dayLabel, roomLabel, semesterLabel, vnDate } from "@/lib/notifications/vn-time";
import { prisma } from "@/lib/prisma";
import { escapeHtml, joinLines, semesterGradeLines } from "./message";

export type QueryCommand = "today" | "week" | "exams" | "grades";

type Exam = { row: ExamRow; gone: boolean };
const e = escapeHtml;

const classLine = (r: ClassRow) =>
  `• ${r.startTime.padStart(5, "0")} <b>${e(r.subjectCode)}</b> ${e(r.subjectNameVi)}, ${e([roomLabel(r.roomCode) ?? "chưa xếp phòng", campusLabel(r.campusCode)].filter(Boolean).join(", "))}`;
const examLine = ({ row, gone }: Exam, date = false) =>
  `• ${row.startTime}${date ? ` ${dayLabel(row.examDate)}` : ""} <b>${e(row.subjectCode)}</b> ${e(row.subjectName)}, ${e(examPlace(row))}` +
  (gone ? " (không còn thấy trên myBK)" : "");

/** Buổi học và ca thi của một ngày, theo giờ */
function dayLines(date: string, exams: Exam[], classes: ClassRow[]): string[] {
  return [
    ...sessionsOn(classes, date).map((r) => ({ at: classStart(r, date), line: classLine(r) })),
    ...exams.filter((x) => x.row.examDate === date).map((x) => ({ at: examStart(x.row) || 0, line: `${examLine(x)} (thi)` })),
  ]
    .sort((a, b) => a.at - b.at)
    .map((x) => x.line);
}

async function grades(userId: string, studentId: string): Promise<string> {
  const [{ settings }, rows, semesters] = await Promise.all([
    getPreferences(userId),
    prisma.academicCourseGrade.findMany({ where: { studentId, maHocKy: { not: "BL" } }, orderBy: { maMonHoc: "asc" } }),
    prisma.academicSemester.findMany({ where: { studentId } }),
  ]);
  const graded = rows.filter((g) => /^\d{5}$/.test(g.maHocKy) && g.diemChu?.trim());
  const latest = graded.map((g) => g.maHocKy).sort().pop();
  if (!latest) return "Chưa có điểm tổng kết nào.";
  const list = graded.filter((g) => g.maHocKy === latest);
  if (settings.hideScores) {
    return joinLines([`📚 <b>BẢNG ĐIỂM ${semesterLabel(latest)}</b>`, "", ...list.map((g) => `• <b>${e(g.maMonHoc)}</b> ${e(g.tenMonHoc)}: đã có điểm`), "", "Bạn đang ẩn số điểm trên Telegram. Mở workspace để xem."]);
  }
  const done = semesters
    .filter((s) => /^\d{5}$/.test(s.maNamHocHocKy) && Number(s.diemTBTLChung) > 0)
    .sort((a, b) => b.maNamHocHocKy.localeCompare(a.maNamHocHocKy));
  const total = await currentCumulative(userId, done[0]);
  return joinLines(
    semesterGradeLines({
      semester: latest,
      courses: courseResults(list.map((g) => ({ semester: latest, course: g.maMonHoc, name: g.tenMonHoc, letter: g.diemChu, score: g.diemSo, credits: g.soTinChi }))),
      gpa: done.find((s) => s.maNamHocHocKy === latest)?.diemTBTLHocKy ?? null,
      total: total && cumulativeText(total),
    })
  );
}

export async function answerQuery(command: QueryCommand, userId: string, now: Date = new Date()): Promise<string> {
  const account = await prisma.myBkAccount.findUnique({ where: { userId }, select: { studentId: true } });
  if (!account) return "Tài khoản workspace của bạn chưa kết nối myBK nên chưa có dữ liệu.";
  if (command === "grades") return grades(userId, account.studentId);

  const today = vnDate(now);
  if (command === "exams") {
    const { exams } = await loadSchedule(account.studentId, now);
    const next = exams.filter((x) => !(examEnd(x.row) <= now.getTime())).sort((a, b) => examStart(a.row) - examStart(b.row));
    return next.length ? joinLines(["📝 <b>Lịch thi sắp tới</b>", ...next.map((x) => examLine(x, true))]) : "Không có lịch thi sắp tới.";
  }

  const { exams, classes } = await loadSchedule(account.studentId, now, 7);
  if (command === "today") {
    const lines = dayLines(today, exams, classes);
    return lines.length ? joinLines([`📅 <b>Hôm nay, ${dayLabel(today)}</b>`, ...lines]) : `Hôm nay, ${dayLabel(today)}: không có lịch học hay lịch thi.`;
  }
  const days = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(today, n));
  const blocks = days.flatMap((d) => {
    const lines = dayLines(d, exams, classes);
    return lines.length ? ["", `<b>${dayLabel(d)}</b>`, ...lines] : [];
  });
  return blocks.length ? joinLines(["📅 <b>7 ngày tới</b>", ...blocks]) : "7 ngày tới không có lịch học hay lịch thi.";
}
