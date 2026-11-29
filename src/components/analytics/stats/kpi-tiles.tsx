"use client";

import { cn } from "@/lib/utils";
import type { OfficialSummary } from "@/lib/analytics/stats";

function Tile({ label, children, sub, className }: { label: string; children: React.ReactNode; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl border bg-card px-4 py-3.5", className)}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="mt-1">{children}</div>
      {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

/** Chỉ số chính: điểm TBTL (cả hai hệ), xếp loại, tín chỉ, số môn */
export function KpiTiles({
  summary,
  totalRequired,
  gradedCount,
  shareAOrAbove,
  retakeCount,
}: {
  summary: OfficialSummary;
  totalRequired: number | null;
  gradedCount: number;
  shareAOrAbove: number;
  retakeCount: number;
}) {
  const creditPct = totalRequired ? Math.min(100, (summary.accumulated / totalRequired) * 100) : null;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile label="Điểm TBTL">
        <p className="flex items-baseline gap-2 tabular-nums">
          <span className="font-display text-3xl font-bold text-foreground">{summary.cpa4.toFixed(2)}</span>
          {summary.cpa10 !== null && <span className="font-mono text-sm text-muted-foreground">{summary.cpa10.toFixed(2)}</span>}
        </p>
      </Tile>

      <Tile
        label="Xếp loại"
        sub={
          summary.next ? (
            <>
              Còn <span className="font-mono font-semibold text-foreground">{summary.next.gap.toFixed(2)}</span> →{" "}
              <span className="text-foreground">{summary.next.label}</span>
            </>
          ) : undefined
        }
      >
        <p className="font-display text-2xl font-bold text-foreground">{summary.classification}</p>
      </Tile>

      <Tile
        label="Tín chỉ"
        sub={
          creditPct !== null ? (
            <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className="h-full rounded-full" style={{ width: `${creditPct}%`, background: "var(--viz-1)" }} />
            </div>
          ) : undefined
        }
      >
        <p className="font-display text-3xl font-bold tabular-nums text-foreground">
          {summary.accumulated}
          {totalRequired && <span className="text-base font-medium text-muted-foreground">/{totalRequired}</span>}
        </p>
      </Tile>

      <Tile
        label="Môn có điểm"
        sub={
          <>
            <span className="font-mono text-foreground">{Math.round(shareAOrAbove * 100)}%</span> ≥ A
            {retakeCount > 0 && <> · {retakeCount} học lại</>}
          </>
        }
      >
        <p className="font-display text-3xl font-bold tabular-nums text-foreground">{gradedCount}</p>
      </Tile>
    </div>
  );
}
