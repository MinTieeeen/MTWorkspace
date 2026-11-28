// Kết nối / ngắt kết nối myBK cho một người dùng (dùng chung cho /api/connections/mybk và /api/mybk/connect).

import { prisma } from "@/lib/prisma";
import {
  MyBkOwnershipError,
  assertCanClaimStudent,
  decodeMyBkJwt,
  loginMyBkCasSso,
  saveAndSyncMyBkTranscript,
  type MyBkTranscriptPayload,
} from "@/lib/mybk";
import { ConnActionError } from "./registry";

export interface MyBkConnectInput {
  mode?: "sso" | "token";
  username?: string;
  password?: string;
  storePassword?: boolean;
  jwtToken?: string;
  studentId?: string;
}

/**
 * MSSV luôn lấy từ chính phiên đăng nhập myBK (không tin MSSV client tự khai),
 * để người dùng không gắn được tài khoản của sinh viên khác.
 */
export async function connectMyBk(
  userId: string,
  body: MyBkConnectInput
): Promise<MyBkTranscriptPayload> {
  try {
    if (body.mode === "sso") {
      const username = body.username?.trim();
      if (!username || !body.password) {
        throw new ConnActionError("Vui lòng nhập tài khoản và mật khẩu SSO HCMUT", 400, "BAD_REQUEST");
      }
      const sso = await loginMyBkCasSso(username, body.password);
      await assertCanClaimStudent(userId, sso.studentId);
      const payload = await saveAndSyncMyBkTranscript({
        userId,
        studentId: sso.studentId,
        jwtToken: sso.jwtToken,
        ssoUsername: username,
        rawPassword: body.password,
        // Mặc định KHÔNG lưu mật khẩu; chỉ lưu khi người dùng bật "Đồng bộ nền"
        storePassword: body.storePassword === true,
      });
      await initialMyBkSync(userId);
      return payload;
    }

    const cleanToken = (body.jwtToken ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!cleanToken) {
      throw new ConnActionError("Vui lòng nhập Authorization Token từ myBK", 400, "BAD_REQUEST");
    }
    const decoded = decodeMyBkJwt(cleanToken);
    const tokenStudentId = decoded.sub?.trim();
    if (!tokenStudentId) {
      throw new ConnActionError("Token không chứa MSSV, hãy dùng đăng nhập SSO", 400, "BAD_REQUEST");
    }
    if (decoded.exp && decoded.exp < Date.now()) {
      throw new ConnActionError(
        "Token đã hết hạn, hãy lấy token mới hoặc dùng đăng nhập SSO",
        400,
        "BAD_REQUEST"
      );
    }
    const claimed = body.studentId?.trim();
    if (claimed && claimed !== tokenStudentId) {
      throw new ConnActionError("MSSV nhập vào không khớp với token", 400, "BAD_REQUEST");
    }
    await assertCanClaimStudent(userId, tokenStudentId);
    // Token giả / không hợp lệ sẽ bị myBK từ chối ở bước tải dữ liệu, trước khi lưu
    const payload = await saveAndSyncMyBkTranscript({
      userId,
      studentId: tokenStudentId,
      jwtToken: cleanToken,
      storePassword: false,
    });
    await initialMyBkSync(userId);
    return payload;
  } catch (err) {
    if (err instanceof ConnActionError) throw err;
    if (err instanceof MyBkOwnershipError) throw new ConnActionError(err.message, 409, "STUDENT_OWNED");
    throw new ConnActionError(
      err instanceof Error ? err.message : "Không thể kết nối với hệ thống myBK",
      400,
      "UPSTREAM"
    );
  }
}

/**
 * Ngắt kết nối myBK của chính người dùng: xóa thông tin đăng nhập và bỏ liên kết.
 * Dữ liệu học tập gắn MSSV được giữ để kết nối lại không mất ghi chú.
 */
export async function disconnectMyBk(userId: string) {
  await prisma.myBkAccount.updateMany({
    where: { userId },
    data: {
      userId: null,
      jwtToken: "",
      tokenExpiresAt: null,
      encryptedPassword: null,
      storePassword: false,
      authState: "OK",
      authFailCount: 0,
      lastError: null,
      nextAttemptAt: null,
    },
  });
}

/**
 * Tắt "Đồng bộ nền": xóa mật khẩu đã lưu. (Bật lại cần nhập mật khẩu qua connectMyBk.)
 */
export async function disableMyBkBackgroundSync(userId: string) {
  const r = await prisma.myBkAccount.updateMany({
    where: { userId },
    data: { storePassword: false, encryptedPassword: null },
  });
  if (r.count === 0) throw new ConnActionError("Chưa kết nối tài khoản myBK", 404, "NOT_CONNECTED");
}

// =============================================================================================
// Đồng bộ lần đầu: thời khóa biểu, lịch thi, CTĐT
// =============================================================================================

const firstSyncInflight = new Map<string, Promise<void>>();
const firstSyncAttemptAt = new Map<string, number>();
const FIRST_SYNC_RETRY_MS = 10 * 60 * 1000;

/** Học kỳ hiện tại theo danh sách học kỳ myBK trả về (mặc định 20261 khi chưa có) */
async function currentSemester(userId: string): Promise<string> {
  const { getStoredTimetable } = await import("@/lib/mybk-timetable");
  const t = await getStoredTimetable(userId).catch(() => null);
  return t?.currentSemesterCode || "20261";
}

async function syncTimetableAndExams(userId: string) {
  const { revalidateTimetableFromMyBk } = await import("@/lib/mybk-timetable");
  const { revalidateExamsFromMyBk } = await import("@/lib/mybk-exams");
  // Lần đầu chưa biết học kỳ hiện tại: tải với mặc định, rồi tải lại nếu myBK báo học kỳ khác
  const guess = await currentSemester(userId);
  await revalidateTimetableFromMyBk(userId, guess, true).catch(() => undefined);
  const actual = await currentSemester(userId);
  if (actual !== guess) await revalidateTimetableFromMyBk(userId, actual, true).catch(() => undefined);
  await revalidateExamsFromMyBk(userId, actual, true).catch(() => undefined);
}

/**
 * Tải TKB, lịch thi, CTĐT ngay sau khi kết nối myBK, để trang Tổng quan và chip "Tiếp theo"
 * có dữ liệu mà không cần mở từng trang. Lỗi từng phần được bỏ qua (các trang tự thử lại sau).
 */
export async function initialMyBkSync(userId: string): Promise<void> {
  const running = firstSyncInflight.get(userId);
  if (running) return running;
  const task = (async () => {
    const { revalidateCurriculumFromMyBk } = await import("@/lib/mybk-curriculum");
    await Promise.allSettled([
      syncTimetableAndExams(userId),
      revalidateCurriculumFromMyBk(userId, true),
    ]);
  })();
  firstSyncInflight.set(userId, task);
  try {
    await task;
  } finally {
    firstSyncInflight.delete(userId);
  }
}

/** Đã nối myBK nhưng chưa từng tải TKB / lịch thi (danh sách học kỳ trống): đồng bộ lần đầu */
export async function ensureFirstSync(userId: string, stored: { connected: boolean; semesters: unknown[] }) {
  if (!stored.connected || stored.semesters.length > 0) return false;
  // myBK có thể không trả danh sách học kỳ: không tự đồng bộ lại ở mọi lần đọc
  const last = firstSyncAttemptAt.get(userId) ?? 0;
  if (Date.now() - last < FIRST_SYNC_RETRY_MS && !firstSyncInflight.has(userId)) return false;
  firstSyncAttemptAt.set(userId, Date.now());
  const running = firstSyncInflight.get(userId);
  if (running) {
    await running;
    return true;
  }
  const task = syncTimetableAndExams(userId);
  firstSyncInflight.set(userId, task);
  try {
    await task;
  } finally {
    firstSyncInflight.delete(userId);
  }
  return true;
}
