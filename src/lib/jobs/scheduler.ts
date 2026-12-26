// Bộ lập lịch trong tiến trình Next.js: nhắc lịch mỗi phút và đồng bộ ngầm myBK. Khởi động từ instrumentation.ts.

import { loop, startLeasedWorker, stopLeasedWorker } from "./lease";
import { remindAll } from "./remind";
import { syncDueUsers, tidyJobRuns } from "./sync";

const LEASE = "scheduler";
const MINUTE = 60_000;
/** Đến đầu phút kế tiếp, để nhắc đúng giờ */
const untilNextMinute = () => MINUTE - (Date.now() % MINUTE);

export function startScheduler() {
  if (process.env.BACKGROUND_JOBS?.trim().toLowerCase() === "off") return stopLeasedWorker(LEASE);
  startLeasedWorker(LEASE, async (signal) => {
    await tidyJobRuns();
    await Promise.all([
      loop("nhắc lịch", signal, async () => {
        await remindAll();
        return untilNextMinute();
      }),
      loop("đồng bộ ngầm", signal, async () => {
        await syncDueUsers(undefined, () => signal.aborted);
        return MINUTE;
      }),
    ]);
  });
}
