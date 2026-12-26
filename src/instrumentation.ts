/** Next.js gọi một lần khi server khởi động: chạy các việc nền */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const [{ startTelegramWorker }, { startScheduler }] = await Promise.all([import("@/lib/telegram/worker"), import("@/lib/jobs/scheduler")]);
    startTelegramWorker();
    startScheduler();
  }
}
