"use client";

import { useCallback, useEffect, useState } from "react";
import { NOTIFICATIONS_CHANGED_EVENT, type NotificationCategory, type NotificationView } from "@/lib/notifications/types";

/** Báo cho chuông / trang thông báo tải lại */
export const emitNotificationsChanged = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" }, cache: "no-store" });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error((body && typeof body.error === "string" && body.error) || "Đã có lỗi xảy ra");
  return body as T;
}

export const notificationsApi = {
  list: (q: { cursor?: string | null; category?: NotificationCategory | null; unread?: boolean; limit?: number }) => {
    const p = new URLSearchParams();
    if (q.cursor) p.set("cursor", q.cursor);
    if (q.category) p.set("category", q.category);
    if (q.unread) p.set("unread", "1");
    if (q.limit) p.set("limit", String(q.limit));
    return call<{ items: NotificationView[]; nextCursor: string | null }>(`/api/notifications?${p}`);
  },
  setRead: async (id: string, read: boolean) => {
    await call(`/api/notifications/${id}`, { method: "PATCH", body: JSON.stringify({ read }) });
    emitNotificationsChanged();
  },
  remove: async (id: string) => {
    await call(`/api/notifications/${id}`, { method: "DELETE" });
    emitNotificationsChanged();
  },
  readAll: async (category?: NotificationCategory | null) => {
    await call(`/api/notifications/read-all`, { method: "POST", body: JSON.stringify({ category: category ?? undefined }) });
    emitNotificationsChanged();
  },
};

/** Số thông báo chưa đọc: tải lại mỗi 60 giây khi tab đang mở, khi quay lại tab, và khi có thay đổi */
export function useUnreadCount() {
  const [count, setCount] = useState(0);
  const refresh = useCallback(async () => {
    try {
      const r = await call<{ count: number }>("/api/notifications/unread-count");
      setCount(r.count);
    } catch {
      /* giữ số cũ */
    }
  }, []);
  useEffect(() => {
    void refresh();
    const tick = () => document.visibilityState === "visible" && void refresh();
    const t = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    };
  }, [refresh]);
  return { count, refresh };
}

/** "Vừa xong", "5 phút trước", "3 giờ trước", "Hôm qua 14:20", "12/11 08:00" */
export function timeAgo(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  const diff = Math.max(0, now - t);
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "Vừa xong";
  if (m < 60) return `${m} phút trước`;
  const h = Math.floor(m / 60);
  const d = new Date(t);
  const hhmm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (h < 24 && new Date(now).getDate() === d.getDate()) return `${h} giờ trước`;
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return `Hôm qua ${hhmm}`;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} ${hhmm}`;
}

/** Nhóm theo ngày: "Hôm nay", "Hôm qua", "dd/mm/yyyy" */
export function dayGroup(iso: string, now = Date.now()): string {
  const d = new Date(iso);
  const today = new Date(now);
  if (d.toDateString() === today.toDateString()) return "Hôm nay";
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Hôm qua";
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}
