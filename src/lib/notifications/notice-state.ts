// Mốc so sánh của thông báo, lưu theo MSSV (bảng MyBkCache). Chưa có mốc thì lần đồng bộ đó chỉ lấy mốc, không báo.
// Tài khoản được gắn lại vào người dùng thì xóa mốc: lần đồng bộ đầu sau khi kết nối lại không báo.

import { readMyBkCache, writeMyBkCache } from "@/lib/mybk-cache";
import { prisma } from "@/lib/prisma";
import type { GradeState } from "./term-events";

type SemesterKind = "NOTICE_EXAMS" | "NOTICE_TIMETABLE";
/** Học kỳ -> lần đầu đồng bộ thành công */
type SemesterMarks = Record<string, string>;

/** Lúc mới kết nối, workspace tải liền vài học kỳ: tất cả đều là mốc */
const FIRST_SYNC_MS = 60 * 60 * 1000;

/**
 * Ghi nhận một lần đồng bộ thành công và cho biết có được báo thay đổi không:
 * - học kỳ đã có mốc: có;
 * - học kỳ mới hơn mọi học kỳ đã có mốc (sang học kỳ mới): có, để báo "đã có TKB / lịch thi mới";
 * - vừa kết nối, hoặc người dùng mở xem học kỳ cũ: không.
 */
export async function markSemesterSynced(studentId: string, kind: SemesterKind, semester: string): Promise<boolean> {
  const marks = (await readMyBkCache<SemesterMarks>(studentId, kind)) ?? {};
  if (marks[semester]) return true;
  const known = Object.keys(marks);
  await writeMyBkCache(studentId, kind, { ...marks, [semester]: new Date().toISOString() });
  return known.every((s) => s < semester) && known.some((s) => Date.now() - Date.parse(marks[s]) > FIRST_SYNC_MS);
}

export const readGradeState = (studentId: string) => readMyBkCache<GradeState>(studentId, "NOTICE_GRADES");
export const writeGradeState = (studentId: string, state: GradeState) => writeMyBkCache(studentId, "NOTICE_GRADES", state);

export async function clearNoticeState(studentId: string): Promise<void> {
  await prisma.myBkCache.deleteMany({ where: { studentId, kind: { startsWith: "NOTICE_" } } });
}
