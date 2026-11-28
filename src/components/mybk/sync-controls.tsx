"use client";

import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/** "14:05" nếu hôm nay, "14:05 · 27/11" nếu ngày khác (giờ Việt Nam) */
function formatSynced(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const tz = "Asia/Ho_Chi_Minh";
  const time = d.toLocaleTimeString("vi-VN", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  const day = (x: Date) => x.toLocaleDateString("en-CA", { timeZone: tz });
  if (day(d) === day(new Date())) return time;
  const dm = d.toLocaleDateString("vi-VN", { timeZone: tz, day: "2-digit", month: "2-digit" });
  return `${time} · ${dm}`;
}

/**
 * Trạng thái đồng bộ myBK + nút làm mới, dùng chung cho Thời khóa biểu, Lịch thi, Kết quả học tập.
 */
export function MyBkSyncControls({
  lastSyncedAt,
  refreshing,
  failed = false,
  onRefresh,
  className,
}: {
  lastSyncedAt: string | null | undefined;
  refreshing: boolean;
  /** Lần đồng bộ gần nhất thất bại (đang hiển thị dữ liệu đã lưu) */
  failed?: boolean;
  onRefresh: () => void;
  className?: string;
}) {
  const when = lastSyncedAt ? formatSynced(lastSyncedAt) : null;

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "hidden items-center gap-2 text-[13px] sm:inline-flex",
          failed ? "text-warning-fg" : "text-muted-foreground"
        )}
        aria-live="polite"
      >
        {refreshing ? (
          <>
            <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
            Đang đồng bộ…
          </>
        ) : (
          <>
            <span className={cn("h-2 w-2 rounded-full", failed ? "bg-warning" : "bg-success")} />
            {failed ? "Chưa cập nhật được" : "Cập nhật"}
            {when && <span className="font-mono tabular-nums text-foreground/80">{when}</span>}
          </>
        )}
      </span>
      <Button
        variant="secondary"
        size="icon"
        onClick={onRefresh}
        disabled={refreshing}
        aria-label="Làm mới từ myBK"
        title={when ? `Cập nhật lúc ${when} · bấm để làm mới` : "Làm mới từ myBK"}
      >
        <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
      </Button>
    </div>
  );
}
