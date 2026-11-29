"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { gradeTone } from "@/lib/grades";
import type { CourseHighlight, RetakeHistory } from "@/lib/analytics/stats";
import type { TableData } from "@/components/analytics/chart-kit";
import { shortSemester } from "./trend-chart";

type TopItem = CourseHighlight & { impact: number };
export type TopData = { best: TopItem[]; worst: TopItem[] };

const scoreOf = (c: CourseHighlight, scale: 4 | 10) => (scale === 4 ? c.gpa4 : c.score10).toFixed(1);

function TopList({ title, items, up, scale }: { title: string; items: TopItem[]; up: boolean; scale: 4 | 10 }) {
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="min-w-0">
      <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
        <Icon className={up ? "h-4 w-4 text-success-fg" : "h-4 w-4 text-danger-fg"} />
        {title}
      </p>
      <ul className="divide-y rounded-xl border">
        {items.map((c) => (
          <li key={c.code} className="flex items-center gap-2 px-3 py-2 text-[13px]">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-foreground" title={c.name}>
                {c.name}
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                {c.code} · {c.credits} tín chỉ · {shortSemester(c.semester)}
              </span>
            </span>
            <Badge tone={gradeTone(c.letter)}>{c.letter}</Badge>
            <span className="w-10 shrink-0 text-right font-mono text-xs font-semibold text-foreground">{scoreOf(c, scale)}</span>
            <span className={up ? "w-12 shrink-0 text-right font-mono text-xs text-success-fg" : "w-12 shrink-0 text-right font-mono text-xs text-danger-fg"}>
              {c.impact > 0 ? "+" : ""}
              {c.impact.toFixed(1)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Top môn điểm cao nhất / thấp nhất */
export function TopLists({ top, scale }: { top: TopData; scale: 4 | 10 }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {top.best.length > 0 && <TopList title="Cao nhất" items={top.best} up scale={scale} />}
      {top.worst.length > 0 && <TopList title="Thấp nhất" items={top.worst} up={false} scale={scale} />}
    </div>
  );
}

export function topTable(top: TopData, scale: 4 | 10): TableData {
  return {
    caption: `Top môn (hệ ${scale})`,
    columns: ["Môn", "Tín chỉ", "Điểm chữ", "Điểm", "Ảnh hưởng"],
    rows: [...top.best, ...[...top.worst].reverse()].map((c) => [`${c.code} · ${c.name}`, c.credits, c.letter, scoreOf(c, scale), c.impact.toFixed(1)]),
  };
}

/** Lịch sử các môn học nhiều lần */
export function RetakeList({ retakes }: { retakes: RetakeHistory[] }) {
  return (
    <ul className="divide-y rounded-xl border">
      {retakes.map((r) => (
        <li key={r.code} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 text-[13px]">
          <span className="min-w-0 flex-1 basis-36">
            <span className="block truncate text-foreground" title={r.name}>
              {r.name}
            </span>
            <span className="font-mono text-xs text-muted-foreground">{r.code}</span>
          </span>
          <span className="flex flex-wrap items-center gap-1.5">
            {r.attempts.map((a, i) => (
              <span key={`${a.semester}-${i}`} className="inline-flex items-center gap-1">
                {i > 0 && <span className="text-muted-foreground">→</span>}
                <span className="text-xs text-muted-foreground">{shortSemester(a.semester)}</span>
                {a.letter ? <Badge tone={gradeTone(a.letter)}>{a.letter}</Badge> : <span className="text-xs text-muted-foreground">--</span>}
              </span>
            ))}
          </span>
          {r.improvement !== null && (
            <span className={r.improvement >= 0 ? "font-mono text-xs text-success-fg" : "font-mono text-xs text-danger-fg"}>
              {r.improvement >= 0 ? "+" : ""}
              {r.improvement.toFixed(1)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
