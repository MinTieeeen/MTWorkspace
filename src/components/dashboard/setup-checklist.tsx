"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useConnections } from "@/components/connections/connections-provider";
import { startGoogleLink } from "@/lib/auth/links";

interface Step {
  key: string;
  title: string;
  desc: string;
  done: boolean;
  action?: { label: string; run: () => void };
}

const DISMISS_KEY = (userId: string) => `mt-setup-dismissed:${userId}`;

/**
 * Tiến độ thiết lập lần đầu (dùng chung để trang Tổng quan biết thẻ có đang hiện không).
 * Ẩn khi đã đủ các bước, hoặc người dùng đã đóng thẻ (nhớ theo người dùng trên trình duyệt này).
 */
export function useSetupProgress(onConnectMyBk: () => void) {
  const { data } = useConnections();
  const [dismissed, setDismissed] = useState<boolean | null>(null);
  const userId = data?.user.id ?? null;

  useEffect(() => {
    if (!userId) return;
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY(userId)) === "1");
    } catch {
      setDismissed(false);
    }
  }, [userId]);

  const steps = useMemo<Step[]>(() => {
    if (!data) return [];
    const google = data.connections.filter((c) => c.provider === "GOOGLE");
    const mybk = data.connections.find((c) => c.provider === "MYBK");
    const hasHcmut = google.some((g) => g.accountType === "HCMUT");
    return [
      {
        key: "google",
        title: "Đăng nhập Google",
        desc: "Tài khoản để vào workspace.",
        done: google.length > 0,
      },
      {
        key: "mybk",
        title: "Kết nối myBK",
        desc: "Thời khóa biểu, lịch thi, bảng điểm.",
        done: Boolean(mybk && mybk.state !== "NOT_CONNECTED"),
        action: { label: "Kết nối", run: onConnectMyBk },
      },
      {
        key: "hcmut",
        title: "Liên kết Google HCMUT",
        desc: data.features.thesis ? "Gmail trường và thông tin đồ án." : "Gmail và lịch của trường.",
        done: hasHcmut,
        action: { label: "Liên kết", run: () => startGoogleLink({ hint: "hcmut" }) },
      },
    ];
  }, [data, onConnectMyBk]);

  const doneCount = steps.filter((s) => s.done).length;
  const complete = steps.length > 0 && doneCount === steps.length;
  const visible = dismissed === false && steps.length > 0 && !complete;

  const dismiss = () => {
    setDismissed(true);
    try {
      if (userId) localStorage.setItem(DISMISS_KEY(userId), "1");
    } catch {
      /* chỉ để nhớ lựa chọn */
    }
  };

  return { visible, steps, doneCount, dismiss };
}

export function SetupChecklist({
  steps,
  doneCount,
  onDismiss,
}: {
  steps: Step[];
  doneCount: number;
  onDismiss: () => void;
}) {
  const pct = Math.round((doneCount / steps.length) * 100);
  // Bước kế tiếp cần làm được nhấn mạnh
  const nextKey = steps.find((s) => !s.done)?.key;

  return (
    <section className="overflow-hidden rounded-2xl border bg-card animate-in fade-in slide-in-from-top-1 duration-300">
      <div className="flex items-center justify-between gap-3 px-5 pt-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sparkles className="h-[18px] w-[18px]" />
          </span>
          <h2 className="truncate font-display text-base font-semibold text-foreground">
            Hoàn tất thiết lập
            <span className="ml-2 font-mono text-[13px] font-medium text-muted-foreground">
              {doneCount}/{steps.length}
            </span>
          </h2>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Ẩn thẻ hoàn tất thiết lập"
          title="Ẩn (có thể làm sau ở trang Kết nối tài khoản)"
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mx-5 mt-3 h-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>

      <ol className="mt-stagger grid gap-2 p-4 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li
            key={s.key}
            className={cn(
              "flex items-center gap-3 rounded-xl border px-3.5 py-3 transition-colors",
              s.done && "bg-muted/20",
              s.key === nextKey && "border-primary/40 bg-primary/5"
            )}
          >
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                s.done ? "bg-success text-white" : "bg-muted text-muted-foreground"
              )}
            >
              {s.done ? <Check className="h-4 w-4" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn("text-[13px] font-semibold", s.done ? "text-muted-foreground line-through" : "text-foreground")}>
                {s.title}
              </p>
              <p className="truncate text-xs text-muted-foreground">{s.desc}</p>
            </div>
            {!s.done && s.action && (
              <Button
                size="sm"
                variant={s.key === nextKey ? "primary" : "secondary"}
                onClick={s.action.run}
              >
                {s.action.label}
              </Button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
