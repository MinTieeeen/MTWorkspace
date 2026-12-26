// Nối kết quả đồng bộ myBK với thông báo. Không bao giờ ném lỗi: đồng bộ không được hỏng vì thông báo.

import { displayCumulative } from "@/lib/analytics/sim-ctdt";
import { prisma } from "@/lib/prisma";
import type { ClassRow } from "./class-sessions";
import { examEvents, type ExamRow } from "./exam-events";
import { markSemesterSynced, readGradeState, writeGradeState } from "./notice-state";
import { notifyMany, type NotifyInput } from "./notify";
import { termEvents, type Cumulative } from "./term-events";
import { timetableEvents } from "./timetable-events";

export interface SyncDiff<T> {
  before: T[];
  after: T[];
  deleted: T[];
}

async function safely(name: string, run: () => Promise<unknown>) {
  try {
    await run();
  } catch (e) {
    console.error(`[notify] ${name}:`, e instanceof Error ? e.name : "lỗi lạ");
  }
}

export const noticeExams = (userId: string, studentId: string, semester: string, diff: SyncDiff<ExamRow>) =>
  safely("lịch thi", async () => {
    if (!(await markSemesterSynced(studentId, "NOTICE_EXAMS", semester))) return;
    await notifyMany(userId, examEvents({ ...diff, now: new Date() }));
  });

export const noticeTimetable = (userId: string, studentId: string, semester: string, diff: SyncDiff<ClassRow>) =>
  safely("thời khóa biểu", async () => {
    if (!(await markSemesterSynced(studentId, "NOTICE_TIMETABLE", semester))) return;
    await notifyMany(userId, timetableEvents({ ...diff, now: new Date() }));
  });

/** Điểm TBTL đúng như trang Kết quả học tập hiển thị (tính lại từ CTĐT khi khớp số chính thức) */
export async function currentCumulative(userId: string, official: { diemTBTLChung: string; diemTBTLChungHe10: string | null } | undefined): Promise<Cumulative | null> {
  if (!official) return null;
  const { getStoredCurriculumProgress } = await import("@/lib/mybk-curriculum");
  const blocks = await getStoredCurriculumProgress(userId).then((c) => c.blocks).catch(() => null);
  const shown = displayCumulative(blocks, official.diemTBTLChung, official.diemTBTLChungHe10);
  const value = Number(shown.cpa4);
  return shown.cpa4 !== null && value > 0 ? { value, precise: shown.precise } : null;
}

/** `courseEvents`: các sự kiện G1 của lần đồng bộ này (rỗng khi nhập lần đầu / vừa kết nối lại) */
export const noticeGrades = (userId: string, studentId: string, courseEvents: NotifyInput[]) =>
  safely("điểm", async () => {
    // Mỗi môn một tin riêng (không gộp) để đủ chỗ cho các cột điểm thành phần
    await notifyMany(userId, courseEvents);
    if (courseEvents.length > 0) {
      // Có điểm mới: làm mới CTĐT để điểm TBTL tính lại khớp với số chính thức
      const { revalidateCurriculumFromMyBk } = await import("@/lib/mybk-curriculum");
      await revalidateCurriculumFromMyBk(userId, true).catch(() => undefined);
    }
    const [timetable, grades, semesters, state] = await Promise.all([
      prisma.academicTimetableItem.findMany({ where: { studentId }, select: { semesterYearCode: true, subjectCode: true, numOfCredits: true } }),
      prisma.academicCourseGrade.findMany({ where: { studentId }, select: { maHocKy: true, maMonHoc: true, tenMonHoc: true, diemChu: true, diemSo: true, soTinChi: true } }),
      prisma.academicSemester.findMany({ where: { studentId }, orderBy: { sortOrder: "asc" } }),
      readGradeState(studentId),
    ]);
    // Học kỳ đang học có thể đã nằm trong danh sách với điểm "0.0" (chưa tổng kết): không lấy điểm TBTL từ đó
    const newest = semesters.filter((s) => /^\d{5}$/.test(s.maNamHocHocKy) && Number(s.diemTBTLChung) > 0).sort((a, b) => b.maNamHocHocKy.localeCompare(a.maNamHocHocKy))[0];
    const { events, next } = termEvents(state, {
      timetable: timetable.map((t) => ({ semester: t.semesterYearCode, course: t.subjectCode, credits: t.numOfCredits })),
      grades: grades.map((g) => ({ semester: g.maHocKy, course: g.maMonHoc, name: g.tenMonHoc, letter: g.diemChu, score: g.diemSo, credits: g.soTinChi })),
      semesters: semesters.map((s) => ({ code: s.maNamHocHocKy, gpa4: s.diemTBTLHocKy })),
      cumulative: await currentCumulative(userId, newest),
    });
    await writeGradeState(studentId, next);
    await notifyMany(userId, events);
  });
