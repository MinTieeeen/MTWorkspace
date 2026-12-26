"use client";

import { CalendarClock, FileCheck2, GraduationCap, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NotificationCategory, NotificationView } from "@/lib/notifications/types";
import { timeAgo } from "./use-notifications";

export const CATEGORY_ICON: Record<NotificationCategory, { icon: React.ElementType; cls: string }> = {
  GRADE: { icon: GraduationCap, cls: "bg-[hsl(42_56%_52%/0.15)] text-[hsl(42_70%_38%)] dark:text-[hsl(42_56%_62%)]" },
  EXAM: { icon: FileCheck2, cls: "bg-[hsl(27_60%_54%/0.15)] text-[hsl(27_65%_40%)] dark:text-[hsl(27_60%_64%)]" },
  TIMETABLE: { icon: CalendarClock, cls: "bg-[hsl(152_38%_46%/0.15)] text-[hsl(152_45%_30%)] dark:text-[hsl(152_38%_58%)]" },
  SYSTEM: { icon: Settings2, cls: "bg-muted text-muted-foreground" },
};

/** Nội dung một thông báo: icon loại · tiêu đề · nội dung · thời gian · chấm chưa đọc */
export function NotificationContent({ n, compact = false }: { n: NotificationView; compact?: boolean }) {
  const { icon: Icon, cls } = CATEGORY_ICON[n.category] ?? CATEGORY_ICON.SYSTEM;
  return (
    <span className="flex min-w-0 flex-1 items-start gap-3">
      <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", cls)}>
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span className={cn("min-w-0 flex-1 text-[13px] leading-snug text-foreground", !n.read && "font-semibold")}>
            {n.severity === "high" && <span className="mr-1 text-danger-fg" aria-label="Quan trọng">●</span>}
            {n.title}
          </span>
          {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Chưa đọc" />}
        </span>
        <span className={cn("mt-0.5 block whitespace-pre-line text-xs text-muted-foreground", compact && "line-clamp-2")}>{n.body}</span>
        <span className="mt-1 block text-xs text-muted-foreground/80">{timeAgo(n.createdAt)}</span>
      </span>
    </span>
  );
}
