// Khung cho việc nền chạy trong tiến trình Next.js. Nhiều tiến trình cùng chạy thì chỉ tiến trình giữ
// WorkerLease của việc đó làm việc; tiến trình giữ khóa tắt đột ngột thì tiến trình khác nhận sau khi khóa hết hạn.

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";

const LEASE_SECONDS = 30;
const RENEW_MS = 10_000;
const MAX_BACKOFF_MS = 60_000;

export const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(t);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const t = setTimeout(done, ms);
    signal.addEventListener("abort", done);
  });

const errorName = (e: unknown) => (e instanceof Error ? e.name : "lỗi lạ");

export interface LoopErrors {
  describe?: (e: unknown) => string;
  /** Thời gian chờ do bên kia yêu cầu (vd HTTP 429) */
  retryAfterMs?: (e: unknown) => number | undefined;
}

/** Lặp một việc cho tới khi dừng (`step` trả về số ms nghỉ); lỗi thì ghi log và lùi dần thời gian thử lại */
export async function loop(name: string, signal: AbortSignal, step: () => Promise<number>, errors: LoopErrors = {}) {
  let backoff = 0;
  while (!signal.aborted) {
    let wait: number;
    try {
      wait = await step();
      backoff = 0;
    } catch (e) {
      if (signal.aborted) return;
      backoff = Math.min(MAX_BACKOFF_MS, backoff ? backoff * 2 : 2_000);
      wait = errors.retryAfterMs?.(e) ?? backoff;
      console.error(`[${name}] ${(errors.describe ?? errorName)(e)}, thử lại sau ${Math.round(wait / 1000)} giây`);
    }
    if (wait > 0) await sleep(wait, signal);
  }
}

/** Nhận hoặc gia hạn khóa. Dùng giờ của database để các tiến trình không lệch nhau */
async function acquireLease(name: string, holder: string): Promise<boolean> {
  const n = await prisma.$executeRaw`
    INSERT INTO "WorkerLease" ("name", "holder", "expiresAt")
    VALUES (${name}, ${holder}, (now() AT TIME ZONE 'utc') + make_interval(secs => ${LEASE_SECONDS}::int))
    ON CONFLICT ("name") DO UPDATE SET "holder" = EXCLUDED."holder", "expiresAt" = EXCLUDED."expiresAt"
    WHERE "WorkerLease"."holder" = EXCLUDED."holder" OR "WorkerLease"."expiresAt" < (now() AT TIME ZONE 'utc')`;
  return n > 0;
}

/** Làm việc trong lúc giữ khóa; trả về khi mất khóa hoặc bị dừng */
async function runWithLease(name: string, holder: string, stop: AbortSignal, run: (signal: AbortSignal, holder: string) => Promise<void>) {
  const lost = new AbortController();
  const signal = AbortSignal.any([stop, lost.signal]);
  let renewedAt = Date.now();
  const renew = setInterval(async () => {
    const ok = await acquireLease(name, holder).catch(() => null);
    if (ok) renewedAt = Date.now();
    // null = database lỗi tạm: chỉ bỏ cuộc khi khóa chắc chắn đã hết hạn
    else if (ok === false || Date.now() - renewedAt > (LEASE_SECONDS - 5) * 1000) lost.abort();
  }, RENEW_MS);
  try {
    await run(signal, holder);
  } finally {
    clearInterval(renew);
  }
}

const globalForWorkers = globalThis as unknown as { leasedWorkers?: Map<string, AbortController> };

/** Dừng việc nền cùng tên đang chạy trong tiến trình này (dev server nạp lại mã) */
export function stopLeasedWorker(name: string) {
  globalForWorkers.leasedWorkers?.get(name)?.abort();
  globalForWorkers.leasedWorkers?.delete(name);
}

export function startLeasedWorker(name: string, run: (signal: AbortSignal, holder: string) => Promise<void>) {
  stopLeasedWorker(name);
  const stop = new AbortController();
  (globalForWorkers.leasedWorkers ??= new Map()).set(name, stop);
  const holder = randomUUID();
  void loop(`${name} khóa`, stop.signal, async () => {
    if (await acquireLease(name, holder)) await runWithLease(name, holder, stop.signal, run);
    return RENEW_MS;
  });
}
