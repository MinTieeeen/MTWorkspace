"use client";

import { cn } from "@/lib/utils";
import { STATE_LABEL, type ConnState } from "@/lib/connections/types";

const DOT: Record<ConnState | "OK", string> = {
  OK: "bg-success",
  CONNECTED: "bg-success",
  NOT_CONNECTED: "bg-muted-foreground/40",
  BACKOFF: "bg-muted-foreground/70",
  MISSING_SCOPE: "bg-info",
  NEEDS_REAUTH: "bg-warning",
};

const BADGE: Record<ConnState, string> = {
  CONNECTED: "bg-success/15 text-success-fg",
  NOT_CONNECTED: "bg-muted text-muted-foreground",
  BACKOFF: "bg-muted text-muted-foreground",
  MISSING_SCOPE: "bg-info/15 text-info-fg",
  NEEDS_REAUTH: "bg-warning/15 text-warning-fg",
};

export function StatusDot({
  state,
  className,
  pulse = false,
}: {
  state: ConnState | "OK";
  className?: string;
  pulse?: boolean;
}) {
  return (
    <span className={cn("relative inline-flex h-2 w-2 shrink-0", className)} aria-hidden>
      {pulse && (
        <span className={cn("absolute inset-0 animate-ping rounded-full opacity-60", DOT[state])} />
      )}
      <span className={cn("relative inline-flex h-2 w-2 rounded-full", DOT[state])} />
    </span>
  );
}

export function StateBadge({ state, className }: { state: ConnState; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-1.5 py-px text-xs font-semibold",
        BADGE[state],
        className
      )}
    >
      <StatusDot state={state} />
      {STATE_LABEL[state]}
    </span>
  );
}

/** "lúc 10:05 · 28/11" theo giờ Việt Nam */
export function syncedLabel(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
}

/** Lớp chung cho logo trường: hòa vào nền, chế độ tối chuyển thành màu trắng */
const SCHOOL_LOGO = "w-auto shrink-0 object-contain dark:brightness-0 dark:invert dark:opacity-90";

/** Logo HCMUT (nhận diện các mục liên quan myBK / trường) */
export function HcmutMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/hcmut.png"
      alt="HCMUT"
      width={4000}
      height={1482}
      className={cn("h-8", SCHOOL_LOGO, className)}
    />
  );
}

/** Logo Khoa Khoa học và Kỹ thuật Máy tính (hệ thống quản lý đồ án) */
export function CseMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/hcmut-cse.png"
      alt="HCMUT CSE"
      width={799}
      height={300}
      className={cn("h-8", SCHOOL_LOGO, className)}
    />
  );
}
