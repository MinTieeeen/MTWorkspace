"use client";

import { Check } from "lucide-react";
import { VIZ, type TableData } from "@/components/analytics/chart-kit";
import type { BlockStat } from "@/lib/analytics/stats";
import type { Scale } from "@/lib/analytics/simulate";

/**
 * Điểm TB từng khối kiến thức (thanh ngang, giá trị ở đầu thanh) kèm tín chỉ đạt / yêu cầu.
 * Khối chưa có môn nào có điểm chỉ hiện tiến độ tín chỉ.
 */
export function BlockBars({ blocks, scale }: { blocks: BlockStat[]; scale: Scale }) {
  const avg = (b: BlockStat) => (scale === 4 ? b.avg4 : b.avg10);
  const withScore = blocks.filter((b) => avg(b) !== null);
  const bestId = withScore.length ? withScore.reduce((a, b) => (avg(b)! > avg(a)! ? b : a)).blockId : null;
  const worstId =
    withScore.length > 1 ? withScore.reduce((a, b) => (avg(b)! < avg(a)! ? b : a)).blockId : null;

  return (
    <div>
      <ul className="space-y-3">
        {blocks.map((b, idx) => {
          const v = avg(b);
          const pct = v === null ? 0 : Math.min(100, (v / scale) * 100);
          const creditPct = b.requiredCredits ? Math.min(100, (b.earnedCredits / b.requiredCredits) * 100) : 0;
          return (
            <li key={b.blockId}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 truncate text-[13px] font-medium text-foreground" title={b.name}>
                  {b.name}
                  {b.blockId === bestId && <span className="ml-2 text-xs font-normal text-success-fg">cao nhất</span>}
                  {b.blockId === worstId && <span className="ml-2 text-xs font-normal text-warning-fg">thấp nhất</span>}
                </p>
                <span className="flex shrink-0 items-center gap-1 font-mono text-xs text-muted-foreground">
                  {b.completed && <Check className="h-3 w-3 text-success-fg" aria-label="Đã hoàn thành" />}
                  {b.earnedCredits}/{b.requiredCredits} tín chỉ
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="relative h-3 flex-1 overflow-hidden rounded-r bg-muted/60" aria-hidden>
                  {v !== null && (
                    <div className="h-full rounded-r" style={{ width: `${pct}%`, background: VIZ.cat(idx) }} />
                  )}
                </div>
                <span className="w-10 shrink-0 text-right font-mono text-[13px] font-semibold text-foreground">
                  {v === null ? "--" : v.toFixed(2)}
                </span>
              </div>
              {/* Tiến độ tín chỉ: vạch mảnh, trung tính */}
              <div className="mt-1 h-0.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full rounded-full bg-muted-foreground/50" style={{ width: `${creditPct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function blockTable(blocks: BlockStat[], scale: Scale): TableData {
  const avg = (b: BlockStat) => (scale === 4 ? b.avg4 : b.avg10);
  return {
    caption: `Khối kiến thức (hệ ${scale})`,
    columns: ["Khối", "Điểm TB", "Tín chỉ đạt", "Yêu cầu"],
    rows: blocks.map((b) => [b.name, avg(b) === null ? "--" : avg(b)!.toFixed(2), b.earnedCredits, b.requiredCredits]),
  };
}
