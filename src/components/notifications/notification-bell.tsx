"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Settings2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { NotificationView } from "@/lib/notifications/types";
import { NotificationContent } from "./notification-item";
import { notificationsApi, useUnreadCount } from "./use-notifications";

/** Chuông thông báo ở header: huy hiệu chưa đọc + bảng 10 thông báo gần nhất */
export function NotificationBell() {
  const router = useRouter();
  const { count } = useUnreadCount();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationView[] | null>(null);
  const [error, setError] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setError(false);
    try {
      setItems((await notificationsApi.list({ limit: 10 })).items);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load, count]);

  // Đóng khi bấm ra ngoài / Esc
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const openItem = async (n: NotificationView) => {
    setOpen(false);
    if (!n.read) void notificationsApi.setRead(n.id, true).catch(() => undefined);
    if (n.link) router.push(n.link);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={count > 0 ? `Thông báo, ${count} chưa đọc` : "Thông báo"}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative grid h-9 w-9 place-items-center rounded-lg border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
      >
        <Bell className="h-4 w-4" />
        {count > 0 && (
          <span className="absolute -right-1.5 -top-1.5 min-w-[1.15rem] rounded-full bg-danger px-1 text-center font-mono text-[10px] font-bold leading-[1.15rem] text-white">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Thông báo"
          className="absolute right-0 top-full z-50 mt-2 flex max-h-[70vh] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border bg-popover shadow-2xl"
        >
          <div className="flex items-center gap-2 border-b px-4 py-3">
            <p className="flex-1 font-display text-sm font-semibold text-foreground">
              Thông báo{count > 0 && <span className="ml-1.5 font-sans text-xs font-normal text-muted-foreground">{count} chưa đọc</span>}
            </p>
            <button
              type="button"
              disabled={count === 0}
              onClick={() => void notificationsApi.readAll().catch(() => undefined)}
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-40"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Đọc hết
            </button>
            <Link
              href="/settings/notifications"
              onClick={() => setOpen(false)}
              aria-label="Cài đặt thông báo"
              title="Cài đặt thông báo"
              className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Settings2 className="h-4 w-4" />
            </Link>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {error ? (
              <p className="px-4 py-6 text-center text-[13px] text-muted-foreground">Không tải được thông báo.</p>
            ) : items === null ? (
              <div className="space-y-3 p-4">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-[13px] text-muted-foreground">Chưa có thông báo</p>
            ) : (
              <ul className="divide-y">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => void openItem(n)}
                      className={cn("flex w-full px-4 py-3 text-left transition-colors hover:bg-muted/50", !n.read && "bg-primary/[0.04]")}
                    >
                      <NotificationContent n={n} compact />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="border-t px-4 py-2.5 text-center text-xs font-semibold text-primary hover:bg-muted/50"
          >
            Xem tất cả
          </Link>
        </div>
      )}
    </div>
  );
}
