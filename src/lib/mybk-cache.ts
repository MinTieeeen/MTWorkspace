// Dữ liệu phụ của myBK lưu theo từng MSSV trong bảng MyBkCache
// (thay cho các file .mybk-*-cache.json dùng chung cho mọi người dùng trước đây).

import { prisma } from "./prisma";

export type MyBkCacheKind = "TRANSCRIPT" | "TIMETABLE" | "EXAMS" | "CURRICULUM";

export async function readMyBkCache<T>(
  studentId: string | null | undefined,
  kind: MyBkCacheKind
): Promise<T | null> {
  if (!studentId) return null;
  try {
    const row = await prisma.myBkCache.findUnique({
      where: { studentId_kind: { studentId, kind } },
      select: { dataJson: true },
    });
    return row ? (JSON.parse(row.dataJson) as T) : null;
  } catch {
    return null;
  }
}

/** Ghi đè dữ liệu phụ. Tài khoản myBK của MSSV phải tồn tại (khóa ngoại); lỗi thì bỏ qua. */
export async function writeMyBkCache(
  studentId: string | null | undefined,
  kind: MyBkCacheKind,
  data: unknown
): Promise<void> {
  if (!studentId) return;
  try {
    const dataJson = JSON.stringify(data);
    await prisma.myBkCache.upsert({
      where: { studentId_kind: { studentId, kind } },
      create: { studentId, kind, dataJson },
      update: { dataJson },
    });
  } catch {
    // bỏ qua: chỉ là dữ liệu phụ
  }
}

/** Tài khoản myBK của một người dùng workspace (null nếu chưa kết nối) */
export function getMyBkAccountForUser(userId: string) {
  return prisma.myBkAccount.findUnique({ where: { userId } });
}
