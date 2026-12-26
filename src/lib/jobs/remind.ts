// Bộ nhắc chạy mỗi phút từ dữ liệu đã lưu (không gọi myBK).

import { getPreferences, notifyMany } from "@/lib/notifications/notify";
import { dueReminders } from "@/lib/notifications/reminders";
import { loadSchedule } from "@/lib/notifications/schedule";
import type { NotificationType } from "@/lib/notifications/types";
import { prisma } from "@/lib/prisma";

const REMINDERS: NotificationType[] = ["E4", "E5", "T4", "T5", "T6"];

export async function remindUser(userId: string, studentId: string, now: Date): Promise<number> {
  const { preferences, settings } = await getPreferences(userId);
  const on = new Set(preferences.filter((p) => REMINDERS.includes(p.type) && (p.inApp || p.telegram)).map((p) => p.type));
  if (on.size === 0) return 0;
  const lead = (type: NotificationType, fallback: number) => preferences.find((p) => p.type === type)?.leadMinutes ?? fallback;

  const inputs = dueReminders({
    now,
    ...(await loadSchedule(studentId, now, 7)),
    morningDigestAt: settings.morningDigestAt,
    examLeadMinutes: lead("E5", 120),
    classLeadMinutes: lead("T5", 30),
  });
  return notifyMany(userId, inputs.filter((i) => on.has(i.type)));
}

export async function remindAll(now: Date = new Date()): Promise<void> {
  const accounts = await prisma.myBkAccount.findMany({ where: { userId: { not: null } }, select: { userId: true, studentId: true } });
  for (const a of accounts) {
    try {
      await remindUser(a.userId!, a.studentId, now);
    } catch (e) {
      // Dữ liệu một người hỏng không được chặn nhắc của người khác
      console.error("[nhắc lịch]", e instanceof Error ? e.name : "lỗi lạ");
    }
  }
}
