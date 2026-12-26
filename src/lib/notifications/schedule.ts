// Đọc lịch thi + thời khóa biểu đã lưu cho bộ nhắc và các lệnh của bot (không gọi myBK).

import { readExamsCache } from "@/lib/mybk-exams";
import { readTimetableCache } from "@/lib/mybk-timetable";
import { prisma } from "@/lib/prisma";
import { examKey } from "./exam-events";
import { currentRows } from "./pair-rows";
import { classKey } from "./timetable-events";
import { addDays, vnDate } from "./vn-time";

/** Lịch thi từ hôm nay (tới `days` ngày sau, bỏ trống = tất cả) và mọi buổi học còn hiệu lực */
export async function loadSchedule(studentId: string, now: Date, days?: number) {
  const today = vnDate(now);
  const [exams, classes, examCache, classCache] = await Promise.all([
    prisma.academicExamItem.findMany({
      where: { studentId, examDate: { gte: today, ...(days === undefined ? {} : { lte: addDays(today, days) }) } },
    }),
    prisma.academicTimetableItem.findMany({ where: { studentId } }),
    readExamsCache(studentId),
    readTimetableCache(studentId),
  ]);
  return {
    exams: currentRows(exams, (e) => Boolean(examCache?.missingBySemester?.[e.semesterYearCode]?.[String(e.examId)]), examKey),
    classes: currentRows(
      classes,
      (r) => Boolean(classCache?.missingBySemester?.[r.semesterYearCode]?.[String(r.scheduleId)]),
      classKey
    ).map((x) => x.row),
  };
}
