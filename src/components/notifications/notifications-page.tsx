"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Circle, CircleCheck, Settings2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/state";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { CATEGORIES, CATEGORY_LABEL, NOTIFICATIONS_CHANGED_EVENT, type NotificationCategory, type NotificationView } from "@/lib/notifications/types";
import { NotificationContent } from "./notification-item";
import { dayGroup, notificationsApi } from "./use-notifications";

type Filter = "ALL" | NotificationCategory;

/** Trang thông báo: lọc theo loại / chưa đọc, nhóm theo ngày, đánh dấu đã đọc, xóa, tải thêm */
export function NotificationsPage() {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<NotificationView[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const category = filter === "ALL" ? null : filter;

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await notificationsApi.list({ category, unread: unreadOnly, limit: 30 });
      setItems(r.items);
      setCursor(r.nextCursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được thông báo");
    }
  }, [category, unreadOnly]);

  useEffect(() => {
    setItems(null);
    void load();
  }, [load]);

  // Chuông hoặc trang khác thay đổi trạng thái: tải lại trang đầu
  useEffect(() => {
    const on = () => void load();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, on);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, on);
  }, [load]);

  const more = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const r = await notificationsApi.list({ category, unread: unreadOnly, limit: 30, cursor });
      setItems((cur) => [...(cur ?? []), ...r.items]);
      setCursor(r.nextCursor);
    } catch {
      toast.error("Không tải thêm được");
    } finally {
      setLoadingMore(false);
    }
  };

  const groups = useMemo(() => {
    const out: { day: string; list: NotificationView[] }[] = [];
    for (const n of items ?? []) {
      const day = dayGroup(n.createdAt);
      const last = out[out.length - 1];
      if (last?.day === day) last.list.push(n);
      else out.push({ day, list: [n] });
    }
    return out;
  }, [items]);

  const act = async (fn: () => Promise<void>, fail: string) => {
    try {
      await fn();
    } catch {
      toast.error(fail);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card px-4 py-3">
        <SegmentedTabs
          value={filter}
          onChange={setFilter}
          options={[{ value: "ALL" as Filter, label: "Tất cả" }, ...CATEGORIES.map((c) => ({ value: c as Filter, label: CATEGORY_LABEL[c] }))]}
        />
        <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-[13px] text-foreground">
          <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" />
          Chưa đọc
        </label>
        <Button variant="ghost" size="sm" onClick={() => void act(() => notificationsApi.readAll(category), "Không đánh dấu được")}>
          <CheckCheck className="h-4 w-4" /> Đọc hết
        </Button>
        <Link
          href="/settings/notifications"
          aria-label="Cài đặt thông báo"
          title="Cài đặt thông báo"
          className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Settings2 className="h-4 w-4" />
        </Link>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : items === null ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={<Bell />} title={unreadOnly ? "Không có thông báo chưa đọc" : "Chưa có thông báo"} />
      ) : (
        <>
          {groups.map((g) => (
            <section key={g.day} className="space-y-2">
              <h2 className="px-1 text-xs font-semibold text-muted-foreground">{g.day}</h2>
              <Card className="hover:border-border">
                <ul className="divide-y">
                  {g.list.map((n) => (
                    <li key={n.id} className={cn("group flex items-start gap-2 px-4 py-3", !n.read && "bg-primary/[0.04]")}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.read) void notificationsApi.setRead(n.id, true).catch(() => undefined);
                          if (n.link) router.push(n.link);
                        }}
                        className={cn("min-w-0 flex-1 text-left", n.link ? "cursor-pointer" : "cursor-default")}
                      >
                        <NotificationContent n={n} />
                      </button>
                      <span className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => void act(() => notificationsApi.setRead(n.id, !n.read), "Không cập nhật được")}
                          aria-label={n.read ? "Đánh dấu chưa đọc" : "Đánh dấu đã đọc"}
                          title={n.read ? "Đánh dấu chưa đọc" : "Đánh dấu đã đọc"}
                          className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          {n.read ? <Circle className="h-4 w-4" /> : <CircleCheck className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => void act(() => notificationsApi.remove(n.id), "Không xóa được")}
                          aria-label="Xóa thông báo"
                          title="Xóa"
                          className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-danger-fg"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))}
          {cursor && (
            <Button variant="secondary" className="w-full" onClick={() => void more()} loading={loadingMore}>
              Tải thêm
            </Button>
          )}
        </>
      )}
    </div>
  );
}
