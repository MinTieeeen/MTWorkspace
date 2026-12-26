// Đổi các hàng thời khóa biểu myBK thành buổi học theo ngày (thuần).

import { getDateForDayInWeek } from "@/lib/format";
import { parseActiveWeeks } from "@/lib/mybk-weeks";
import { vnMs } from "./vn-time";

export interface ClassRow {
  scheduleId: number;
  semesterYearCode: string;
  semesterYearName: string;
  subjectCode: string;
  subjectNameVi: string;
  numOfCredits: number;
  classGroup: string | null;
  employeeName: string | null;
  roomCode: string | null;
  campusCode: string | null;
  calendarYear: number;
  weeksCalendarBegin: number;
  dayOfWeek: number;
  startLesson: number;
  numOfLesson: number;
  startTime: string;
  endTime: string;
  weekSeriesDisplay: string;
}

/** Buổi học có xếp tiết cố định (loại đồ án / sinh hoạt không xếp tiết) */
export const isScheduledRow = (r: ClassRow) =>
  r.dayOfWeek >= 2 && r.dayOfWeek <= 8 && r.startLesson > 0 && !/^0?0:00$/.test(r.startTime);

/** Các tuần học kèm ngày. Tuần nhỏ hơn tuần bắt đầu là đã sang năm dương lịch sau */
export function sessionDates(r: ClassRow): { week: number; date: string }[] {
  if (!isScheduledRow(r)) return [];
  return parseActiveWeeks(r.weekSeriesDisplay, r.weeksCalendarBegin).map((week) => ({
    week,
    date: getDateForDayInWeek(r.calendarYear + (week < r.weeksCalendarBegin ? 1 : 0), week, r.dayOfWeek).iso,
  }));
}

export const classStart = (r: ClassRow, date: string) => vnMs(date, r.startTime);

/** Các buổi học trong một ngày, theo giờ bắt đầu; hàng lặp của cùng một buổi chỉ lấy một */
export function sessionsOn(rows: ClassRow[], date: string): ClassRow[] {
  const seen = new Set<string>();
  return rows
    .filter((r) => {
      if (!sessionDates(r).some((s) => s.date === date)) return false;
      const key = `${r.subjectCode}|${r.startTime}|${r.roomCode ?? ""}`;
      return seen.has(key) ? false : (seen.add(key), true);
    })
    .sort((a, b) => classStart(a, date) - classStart(b, date));
}
