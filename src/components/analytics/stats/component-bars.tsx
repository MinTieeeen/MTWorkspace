"use client";

import { cn } from "@/lib/utils";
import { VIZ, type TableData } from "@/components/analytics/chart-kit";
import type { componentStats } from "@/lib/analytics/stats";

type Stats = ReturnType<typeof componentStats>;

/** S5: điểm TB theo loại thành phần (thang 10) và chênh lệch điểm thi so với điểm quá trình */
export function ComponentBars({ stats }: { stats: Stats }) {
  const { byCategory, examVsCoursework: gap } = stats;
  if (byCategory.length === 0) {
    return <p className="text-[13px] text-muted-foreground">Chưa có điểm thành phần nào.</p>;
  }
  const best = byCategory.reduce((a, b) => (b.avg > a.avg ? b : a));
  const worst = byCategory.length > 1 ? byCategory.reduce((a, b) => (b.avg < a.avg ? b : a)) : null;

  return (
    <div>
      <ul className="space-y-3">
        {byCategory.map((c, idx) => (
          <li key={c.category}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="min-w-0 truncate text-[13px] font-medium text-foreground">
                {c.label}
                {c.category === best.category && <span className="ml-2 text-xs font-normal text-success-fg">cao nhất</span>}
                {worst && c.category === worst.category && <span className="ml-2 text-xs font-normal text-warning-fg">thấp nhất</span>}
              </p>
              <span className="shrink-0 font-mono text-xs text-muted-foreground">{c.count}</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="relative h-3 flex-1 overflow-hidden rounded-r bg-muted/60" aria-hidden>
                <div className="h-full rounded-r" style={{ width: `${Math.min(100, c.avg * 10)}%`, background: VIZ.cat(idx) }} />
              </div>
              <span className="w-10 shrink-0 text-right font-mono text-[13px] font-semibold text-foreground">{c.avg.toFixed(2)}</span>
            </div>
          </li>
        ))}
      </ul>

      {gap && (
        <p className="mt-4 flex items-baseline justify-between gap-3 rounded-xl bg-muted/30 px-3 py-2 text-[13px] text-foreground">
          Thi − quá trình
          <span className={cn("font-mono font-semibold", gap.avgGap < -0.05 ? "text-warning-fg" : gap.avgGap > 0.05 ? "text-success-fg" : "")}>
            {gap.avgGap > 0 ? "+" : ""}
            {gap.avgGap.toFixed(2)}
          </span>
        </p>
      )}
    </div>
  );
}

export function componentTable(stats: Stats): TableData {
  return {
    caption: "Điểm thành phần (hệ 10)",
    columns: ["Loại", "Điểm TB", "Số điểm"],
    rows: stats.byCategory.map((c) => [c.label, c.avg.toFixed(2), c.count]),
  };
}
