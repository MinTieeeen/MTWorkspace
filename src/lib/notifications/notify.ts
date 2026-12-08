// Lõi thông báo phía server: tạo thông báo (chống trùng, theo tùy chọn), đọc / đánh dấu / xóa, tùy chọn.

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_SETTINGS,
  NOTIFICATION_TYPES,
  isNotificationType,
  type NotificationCategory,
  type NotificationType,
  type NotificationView,
  type PreferenceView,
  type SettingsView,
} from "./types";

export interface NotifyInput {
  type: NotificationType;
  title: string;
  body: string;
  /** Đường dẫn trong workspace để mở đúng nơi */
  link?: string | null;
  data?: Record<string, unknown>;
  /** Khóa chống trùng (không gồm userId); trùng thì không tạo lại */
  dedupeKey: string;
}

/** Tùy chọn thực tế của một loại (dòng đã lưu, hoặc mặc định của loại) */
export async function resolvePreference(userId: string, type: NotificationType): Promise<PreferenceView> {
  const row = await prisma.notificationPreference.findUnique({ where: { userId_type: { userId, type } } });
  const def = NOTIFICATION_TYPES[type];
  return {
    type,
    inApp: row?.inApp ?? def.inApp,
    telegram: row?.telegram ?? def.telegram,
    leadMinutes: row?.leadMinutes ?? ("leadMinutes" in def ? def.leadMinutes : null) ?? null,
  };
}

/**
 * Tạo một thông báo. Không bao giờ ném lỗi ra nơi gọi (đồng bộ không được hỏng vì thông báo).
 * Trả về id, hoặc null khi bị trùng / người dùng tắt mọi kênh / lỗi.
 * Kênh Telegram được xếp hàng ở N4 (khi đã có liên kết Telegram).
 */
export async function notify(userId: string, input: NotifyInput): Promise<string | null> {
  try {
    const def = NOTIFICATION_TYPES[input.type];
    const pref = await resolvePreference(userId, input.type);
    if (!pref.inApp && !pref.telegram) return null;
    const dedupeKey = `${input.type}:${input.dedupeKey}`.slice(0, 300);
    // createMany + skipDuplicates: bỏ qua bản trùng mà không sinh lỗi (đồng bộ lặp lại là bình thường)
    const res = await prisma.notification.createMany({
      skipDuplicates: true,
      data: {
        userId,
        category: def.category,
        type: input.type,
        severity: def.severity,
        title: input.title.slice(0, 200),
        body: input.body.slice(0, 2000),
        link: input.link ?? null,
        dataJson: (input.data ?? undefined) as Prisma.InputJsonValue | undefined,
        inApp: pref.inApp,
        dedupeKey,
      },
    });
    if (res.count === 0) return null;
    const row = await prisma.notification.findUnique({ where: { userId_dedupeKey: { userId, dedupeKey } }, select: { id: true } });
    return row?.id ?? null;
  } catch (e) {
    console.error("[notify] không tạo được thông báo", input.type, e instanceof Error ? e.message : e);
    return null;
  }
}

export async function notifyMany(userId: string, inputs: NotifyInput[]): Promise<number> {
  let created = 0;
  for (const i of inputs) if (await notify(userId, i)) created++;
  return created;
}

// =============================================================================================
// Hộp thông báo
// =============================================================================================

const toView = (r: {
  id: string;
  category: string;
  type: string;
  severity: string;
  title: string;
  body: string;
  link: string | null;
  readAt: Date | null;
  createdAt: Date;
}): NotificationView => ({
  id: r.id,
  category: r.category as NotificationCategory,
  type: r.type,
  severity: (r.severity === "high" || r.severity === "low" ? r.severity : "normal") as NotificationView["severity"],
  title: r.title,
  body: r.body,
  link: r.link,
  read: r.readAt !== null,
  createdAt: r.createdAt.toISOString(),
});

export async function listNotifications(
  userId: string,
  opts: { cursor?: string | null; category?: NotificationCategory | null; unread?: boolean; limit?: number }
): Promise<{ items: NotificationView[]; nextCursor: string | null }> {
  const take = Math.min(50, Math.max(1, opts.limit ?? 20));
  const rows = await prisma.notification.findMany({
    where: {
      userId,
      inApp: true,
      ...(opts.category ? { category: opts.category } : {}),
      ...(opts.unread ? { readAt: null } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
  });
  const more = rows.length > take;
  const page = rows.slice(0, take);
  return { items: page.map(toView), nextCursor: more ? page[page.length - 1].id : null };
}

export const unreadCount = (userId: string) => prisma.notification.count({ where: { userId, inApp: true, readAt: null } });

export async function setRead(userId: string, id: string, read: boolean): Promise<boolean> {
  const r = await prisma.notification.updateMany({ where: { id, userId }, data: { readAt: read ? new Date() : null } });
  return r.count > 0;
}

export async function readAll(userId: string, category?: NotificationCategory | null): Promise<number> {
  const r = await prisma.notification.updateMany({
    where: { userId, inApp: true, readAt: null, ...(category ? { category } : {}) },
    data: { readAt: new Date() },
  });
  return r.count;
}

export async function deleteNotification(userId: string, id: string): Promise<boolean> {
  const r = await prisma.notification.deleteMany({ where: { id, userId } });
  return r.count > 0;
}

// =============================================================================================
// Tùy chọn
// =============================================================================================

export async function getPreferences(userId: string): Promise<{ preferences: PreferenceView[]; settings: SettingsView }> {
  const [rows, s] = await Promise.all([
    prisma.notificationPreference.findMany({ where: { userId } }),
    prisma.notificationSettings.findUnique({ where: { userId } }),
  ]);
  const byType = new Map(rows.map((r) => [r.type, r]));
  const preferences = (Object.keys(NOTIFICATION_TYPES) as NotificationType[]).map((type) => {
    const def = NOTIFICATION_TYPES[type];
    const r = byType.get(type);
    return {
      type,
      inApp: r?.inApp ?? def.inApp,
      telegram: r?.telegram ?? def.telegram,
      leadMinutes: r?.leadMinutes ?? ("leadMinutes" in def ? def.leadMinutes : null) ?? null,
    };
  });
  return {
    preferences,
    settings: s
      ? {
          quietStart: s.quietStart,
          quietEnd: s.quietEnd,
          hideScores: s.hideScores,
          silentLowPriority: s.silentLowPriority,
          morningDigestAt: s.morningDigestAt,
        }
      : DEFAULT_SETTINGS,
  };
}

export class NotificationInputError extends Error {
  status = 400;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Ghi tùy chọn: chỉ các loại / trường gửi lên; kiểm tra dữ liệu bằng tay */
export async function savePreferences(userId: string, body: unknown): Promise<void> {
  if (typeof body !== "object" || body === null) throw new NotificationInputError("Dữ liệu không hợp lệ");
  const b = body as { preferences?: unknown; settings?: unknown };

  if (Array.isArray(b.preferences)) {
    for (const p of b.preferences.slice(0, 50)) {
      if (typeof p !== "object" || p === null) continue;
      const x = p as Record<string, unknown>;
      if (!isNotificationType(x.type)) continue;
      const def = NOTIFICATION_TYPES[x.type];
      const lead =
        "leadMinutes" in def && x.leadMinutes !== undefined && x.leadMinutes !== null
          ? Math.round(Math.min(24 * 60, Math.max(5, Number(x.leadMinutes) || def.leadMinutes)))
          : null;
      const data = {
        inApp: typeof x.inApp === "boolean" ? x.inApp : def.inApp,
        telegram: typeof x.telegram === "boolean" ? x.telegram : def.telegram,
        leadMinutes: lead,
      };
      await prisma.notificationPreference.upsert({
        where: { userId_type: { userId, type: x.type } },
        create: { userId, type: x.type, ...data },
        update: data,
      });
    }
  }

  if (typeof b.settings === "object" && b.settings !== null) {
    const s = b.settings as Record<string, unknown>;
    const data: Partial<SettingsView> = {};
    for (const k of ["quietStart", "quietEnd", "morningDigestAt"] as const) {
      if (s[k] === undefined) continue;
      if (typeof s[k] !== "string" || !TIME.test(s[k] as string)) throw new NotificationInputError("Giờ phải có dạng HH:mm");
      data[k] = s[k] as string;
    }
    for (const k of ["hideScores", "silentLowPriority"] as const) if (typeof s[k] === "boolean") data[k] = s[k] as boolean;
    await prisma.notificationSettings.upsert({
      where: { userId },
      create: { userId, ...DEFAULT_SETTINGS, ...data },
      update: data,
    });
  }
}
