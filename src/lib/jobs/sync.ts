// Đồng bộ ngầm myBK (chỉ GET) cho người dùng bật "Đồng bộ nền" và còn bật thông báo. Chạy tuần tự từng người.

import { createHash } from "node:crypto";
import type { MyBkAccount } from "@prisma/client";
import { classifyError } from "@/lib/api-error";
import { backgroundRevalidateMyBkTranscript } from "@/lib/mybk";
import { getMyBkAccountForUser } from "@/lib/mybk-cache";
import { getStoredExams, readExamsCache, revalidateExamsFromMyBk } from "@/lib/mybk-exams";
import { getStoredTimetable, readTimetableCache, revalidateTimetableFromMyBk } from "@/lib/mybk-timetable";
import { getPreferences, notify } from "@/lib/notifications/notify";
import { NOTIFICATION_TYPES, type NotificationCategory } from "@/lib/notifications/types";
import { MINUTE_MS } from "@/lib/notifications/vn-time";
import { prisma } from "@/lib/prisma";
import { STUCK_MS, SYNC_JOBS, cadenceMs, jitterMs, nextRunAt, type JobHistory, type SyncJob } from "./cadence";

const JOB_TIMEOUT_MS = 3 * MINUTE_MS;
/** Một việc vừa lỗi: các việc khác của cùng người dùng cũng nghỉ ngần này (thường là myBK / SSO đang hỏng) */
const USER_HOLD_MS = 10 * MINUTE_MS;
const KEEP_DAYS = 30;

const CATEGORY: Record<SyncJob, NotificationCategory> = { transcript: "GRADE", exams: "EXAM", timetable: "TIMETABLE" };
const LABEL: Record<SyncJob, string> = { transcript: "bảng điểm", exams: "lịch thi", timetable: "thời khóa biểu" };

/** Việc đồng bộ thật; tách ra để kiểm thử không gọi tới trường */
export type Runners = Record<SyncJob, (userId: string) => Promise<unknown>>;

export const realRunners: Runners = {
  transcript: (userId) => backgroundRevalidateMyBkTranscript(userId, true),
  exams: async (userId) => {
    const { currentSemesterCode: known } = await getStoredExams(userId);
    const { currentSemesterCode: current } = await revalidateExamsFromMyBk(userId, known);
    // myBK vừa chuyển học kỳ: lấy luôn học kỳ mới
    if (current !== known) await revalidateExamsFromMyBk(userId, current);
  },
  timetable: async (userId) => {
    const { currentSemesterCode: known } = await getStoredTimetable(userId);
    const { currentSemesterCode: current, semesters } = await revalidateTimetableFromMyBk(userId, known);
    if (current !== known) await revalidateTimetableFromMyBk(userId, current);
    // TKB học kỳ sau thường có trước khi myBK chuyển học kỳ hiện tại
    const next = semesters.map((s) => String(s.code)).filter((c) => c > current).sort()[0];
    if (next) await revalidateTimetableFromMyBk(userId, next);
  },
};

const canSync = (a: MyBkAccount) => Boolean(a.userId && a.storePassword && a.encryptedPassword && a.ssoUsername);

async function wantedJobs(userId: string): Promise<SyncJob[]> {
  const { preferences } = await getPreferences(userId);
  return SYNC_JOBS.filter((job) => preferences.some((p) => NOTIFICATION_TYPES[p.type].category === CATEGORY[job] && (p.inApp || p.telegram)));
}

/** Chỉ mã lỗi, không ghi nội dung phản hồi của trường */
function errorCode(e: unknown): string {
  const raw = e instanceof Error ? e.message : "";
  return raw.match(/^[A-Z][A-Z_]{3,}(:[A-Z0-9_]+)?/)?.[0] ?? classifyError(e).code;
}

async function withTimeout(run: Promise<unknown>) {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("TIMEOUT")), JOB_TIMEOUT_MS);
  });
  try {
    await Promise.race([run, limit]);
  } finally {
    clearTimeout(timer);
  }
}

interface History extends JobHistory {
  /** Lúc bắt đầu chuỗi lỗi hiện tại */
  failingSince: number | null;
}

async function historyOf(userId: string, job: SyncJob, account: MyBkAccount): Promise<History> {
  const [last, ok] = await Promise.all([
    prisma.jobRun.findFirst({ where: { userId, job }, orderBy: { startedAt: "desc" } }),
    prisma.jobRun.findFirst({ where: { userId, job, status: "OK" }, orderBy: { startedAt: "desc" } }),
  ]);
  const cache = job === "transcript" ? null : await (job === "exams" ? readExamsCache(account.studentId) : readTimetableCache(account.studentId));
  const syncedAt = job === "transcript" ? account.lastSyncedAt?.getTime() : cache ? Date.parse(cache.lastSyncedAt) : undefined;
  const fresh = [ok?.finishedAt?.getTime(), syncedAt].filter((x): x is number => Boolean(x));
  const lastFresh = fresh.length ? Math.max(...fresh) : null;
  // Người dùng tự làm mới thành công cũng kết thúc chuỗi lỗi
  const streak = { userId, job, status: "ERROR", ...(lastFresh !== null ? { startedAt: { gt: new Date(lastFresh) } } : {}) };
  const [failures, firstFailure, lastFailure] = await Promise.all([
    prisma.jobRun.count({ where: streak }),
    prisma.jobRun.findFirst({ where: streak, orderBy: { startedAt: "asc" } }),
    prisma.jobRun.findFirst({ where: streak, orderBy: { startedAt: "desc" } }),
  ]);
  return {
    lastStart: last?.startedAt.getTime() ?? null,
    lastFresh,
    failures,
    lastFailure: (lastFailure?.finishedAt ?? lastFailure?.startedAt)?.getTime() ?? null,
    failingSince: firstFailure?.startedAt.getTime() ?? null,
  };
}

/** S1: phiên myBK hỏng. Khóa theo mật khẩu đã lưu: đăng nhập lại rồi hỏng nữa thì báo lại */
async function noticeExpired(userId: string, account: MyBkAccount) {
  await notify(userId, {
    type: "S1",
    title: "Phiên myBK đã hết hạn",
    body: "Đồng bộ nền đã dừng. Hãy đăng nhập lại myBK để tiếp tục nhận thông báo điểm, lịch thi và thời khóa biểu.",
    link: "/settings/connections",
    dedupeKey: createHash("sha256").update(account.encryptedPassword ?? "").digest("hex").slice(0, 16),
  });
}

/** S4: có việc lỗi liên tục quá 24 giờ */
async function noticeStuck(userId: string, failing: { job: SyncJob; since: number }[], now: number) {
  const stuck = failing.filter((f) => now - f.since > STUCK_MS);
  if (stuck.length === 0) return;
  await notify(userId, {
    type: "S4",
    title: "Đồng bộ nền đang lỗi",
    body: `Hơn 24 giờ nay chưa cập nhật được ${stuck.map((s) => LABEL[s.job]).join(", ")} từ myBK. Workspace vẫn tự thử lại; dữ liệu đang hiển thị có thể đã cũ.`,
    link: "/settings/connections",
    dedupeKey: new Date(Math.min(...stuck.map((s) => s.since))).toISOString(),
  });
}

/** Đồng bộ các việc đến hạn của một người dùng. Dừng ở việc lỗi đầu tiên. Trả về các việc đã chạy */
export async function syncUser(account: MyBkAccount, runners: Runners = realRunners, stopped: () => boolean = () => false): Promise<SyncJob[]> {
  const userId = account.userId!;
  if (account.authState === "NEEDS_REAUTH") {
    await noticeExpired(userId, account);
    return [];
  }
  const wanted = await wantedJobs(userId);
  if (wanted.length === 0) return [];
  const latest = await prisma.jobRun.findFirst({ where: { userId, status: { in: ["OK", "ERROR"] } }, orderBy: { startedAt: "desc" } });
  if (latest?.status === "ERROR" && Date.now() - latest.startedAt.getTime() < USER_HOLD_MS) return [];

  const [exams, classes] = await Promise.all([
    prisma.academicExamItem.findMany({ where: { studentId: account.studentId }, select: { examDate: true, examType: true } }),
    prisma.academicTimetableItem.findMany({ where: { studentId: account.studentId } }),
  ]);
  const ran: SyncJob[] = [];
  for (const job of wanted) {
    if (stopped()) break;
    const history = await historyOf(userId, job, account);
    const cadence = cadenceMs(job, new Date(), { exams, classes });
    if (Date.now() < nextRunAt(history, cadence, jitterMs(`${userId}:${job}`, cadence))) continue;

    const run = await prisma.jobRun.create({ data: { job, userId } });
    ran.push(job);
    try {
      await withTimeout(runners[job](userId));
      await prisma.jobRun.update({ where: { id: run.id }, data: { status: "OK", finishedAt: new Date() } });
    } catch (e) {
      await prisma.jobRun.update({ where: { id: run.id }, data: { status: "ERROR", error: errorCode(e), finishedAt: new Date() } });
      const fresh = await getMyBkAccountForUser(userId);
      if (fresh?.authState === "NEEDS_REAUTH") await noticeExpired(userId, fresh);
      else {
        const all = await Promise.all(wanted.map(async (j) => ({ job: j, since: (await historyOf(userId, j, account)).failingSince })));
        await noticeStuck(userId, all.filter((x): x is { job: SyncJob; since: number } => x.since !== null), Date.now());
      }
      break;
    }
  }
  return ran;
}

/** Một lượt: xét mọi tài khoản đủ điều kiện, lần lượt từng người */
export async function syncDueUsers(runners: Runners = realRunners, stopped: () => boolean = () => false): Promise<void> {
  const accounts = await prisma.myBkAccount.findMany({ where: { userId: { not: null }, storePassword: true }, orderBy: { id: "asc" } });
  for (const account of accounts.filter(canSync)) {
    if (stopped()) return;
    await syncUser(account, runners, stopped);
  }
}

/** Khi vừa nhận khóa: lượt chạy dở của tiến trình trước không tính là lỗi. Dọn nhật ký cũ */
export async function tidyJobRuns(): Promise<void> {
  await prisma.jobRun.updateMany({ where: { status: "RUNNING" }, data: { status: "INTERRUPTED", finishedAt: new Date() } });
  await prisma.jobRun.deleteMany({ where: { startedAt: { lt: new Date(Date.now() - KEEP_DAYS * 24 * 60 * MINUTE_MS) } } });
}
