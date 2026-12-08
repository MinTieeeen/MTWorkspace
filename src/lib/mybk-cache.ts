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

// =============================================================================================
// So khớp dữ liệu myBK với CSDL
// =============================================================================================

/** Hàng trong CSDL đã giống hệt dữ liệu mới (bỏ qua trường undefined = không cập nhật) */
export function isUnchanged(
  old: object | null | undefined,
  data: Record<string, unknown>
): boolean {
  if (!old) return false;
  const o = old as Record<string, unknown>;
  return Object.entries(data).every(([k, v]) => v === undefined || (o[k] ?? null) === (v ?? null));
}

/** Theo dõi các hàng có trong CSDL nhưng myBK không trả về: khóa -> lần đầu vắng + số lần vắng */
export type MissingTracker = Record<string, { since: string; count: number }>;

/** Phải vắng ít nhất ngần này lần đồng bộ liên tiếp ... */
const MISSING_SYNCS_BEFORE_DELETE = 3;
/** ... và kéo dài ít nhất ngần này, mới xóa khỏi CSDL */
const MISSING_AGE_BEFORE_DELETE_MS = 24 * 60 * 60 * 1000;

/**
 * Quyết định hàng nào được xóa. myBK lỗi thường trả thiếu hàng, nên KHÔNG xóa ngay khi vắng:
 * chỉ xóa hàng vắng liên tục đủ số lần và đủ lâu.
 * `suspicious` = lần đồng bộ này trông bất thường (hụt nhiều): không tính là một lần vắng.
 */
export function planMissingDeletes(
  existingKeys: string[],
  incomingKeys: Set<string>,
  prev: MissingTracker | undefined,
  suspicious: boolean
): { toDelete: string[]; next: MissingTracker } {
  const now = Date.now();
  const toDelete: string[] = [];
  const next: MissingTracker = {};
  for (const key of existingKeys) {
    if (incomingKeys.has(key)) continue; // có mặt lại: bỏ theo dõi
    const before = prev?.[key];
    if (suspicious) {
      if (before) next[key] = before;
      continue;
    }
    const entry = {
      since: before?.since ?? new Date(now).toISOString(),
      count: (before?.count ?? 0) + 1,
    };
    if (
      entry.count >= MISSING_SYNCS_BEFORE_DELETE &&
      now - new Date(entry.since).getTime() >= MISSING_AGE_BEFORE_DELETE_MS
    ) {
      toDelete.push(key);
    } else {
      next[key] = entry;
    }
  }
  return { toDelete, next };
}

/** Lần đồng bộ trả về ít hơn một nửa số hàng đã lưu: nghi myBK lỗi */
export function isSuspiciousShrink(incomingCount: number, storedCount: number): boolean {
  return incomingCount * 2 < storedCount;
}
