"use client";

import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, BadgeCheck, CheckCircle2, CircleDashed, PencilLine, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { gradeTone } from "@/lib/grades";
import { letterToGpa4Num } from "@/lib/grade-scale";
import { cn } from "@/lib/utils";
import type { ResolvedCourse, SemesterEvaluation } from "@/lib/analytics/sim-engine";
import { shortSemester } from "@/components/analytics/stats/trend-chart";
import { formatSimScore } from "./score-input";

/** Trạng thái môn bằng icon: điểm chính thức · đủ điểm · thiếu điểm · chưa có thành phần */
export function CourseStatusIcon({ c, className }: { c: ResolvedCourse; className?: string }) {
  const [Icon, cls, label] = c.official
    ? [BadgeCheck, "text-info-fg", "Điểm chính thức"]
    : c.complete
      ? [CheckCircle2, "text-success-fg", "Đủ điểm"]
      : c.totalMode
        ? [AlertTriangle, "text-warning-fg", "Chưa nhập điểm tổng kết"]
        : c.total === 0
          ? [CircleDashed, "text-warning-fg", "Chưa có thành phần"]
        : [AlertTriangle, "text-warning-fg", `Thiếu ${c.total - c.filled} điểm`];
  return (
    <span title={label} className={cn("inline-flex shrink-0", cls, className)}>
      <Icon className="h-4 w-4" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function Delta({ before, after }: { before: number | null; after: number | null }) {
  if (before === null || after === null) return null;
  const diff = Number((after - before).toFixed(2));
  const Icon = diff > 0 ? ArrowUpRight : diff < 0 ? ArrowDownRight : ArrowRight;
  return (
    <span className={cn("inline-flex items-center font-mono text-xs font-semibold", diff > 0 ? "text-success-fg" : diff < 0 ? "text-danger-fg" : "text-muted-foreground")}>
      <Icon className="h-3.5 w-3.5" />
      {diff > 0 ? "+" : ""}
      {diff.toFixed(2)}
    </span>
  );
}

const f2 = (v: number | null | undefined) => (v === null || v === undefined ? "--" : v.toFixed(2));

/**
 * Một chỉ số điểm, trình bày rõ: tên chỉ số (và nhãn xếp loại nếu có) ở trên,
 * hai cột Hệ 4 / Hệ 10 cùng cỡ chữ, mức thay đổi ghi rõ "từ <giá trị trước>".
 */
export function ScoreMetric({
  title,
  tag,
  v4,
  v10,
  before,
}: {
  title: string;
  tag?: string | null;
  v4: number | null;
  v10: number | null;
  before?: { cpa4: number | null; cpa10: number | null };
}) {
  const cols: [string, number | null, number | null | undefined][] = [
    ["Hệ 4", v4, before?.cpa4],
    ["Hệ 10", v10, before?.cpa10],
  ];
  return (
    <div className="min-w-0 rounded-xl border bg-muted/20 px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[13px] font-semibold text-foreground">{title}</p>
        {tag && <Badge tone="success">{tag}</Badge>}
      </div>
      <dl className="mt-2 grid grid-cols-2 divide-x">
        {cols.map(([label, v, b]) => (
          <div key={label} className="min-w-0 px-3 first:pl-0 last:pr-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-display text-2xl font-bold leading-tight tabular-nums text-foreground">{f2(v)}</dd>
            {before && (
              <dd className="flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
                <Delta before={b ?? null} after={v} />
                <span>từ {f2(b)}</span>
              </dd>
            )}
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Một học kỳ: chỉ số chính + bảng môn gọn (thành phần hiện thành dòng nhỏ dưới tên môn) */
export function SemesterPanel({
  code,
  isCurrent,
  courses,
  evaluation: ev,
  onEdit,
  onDelete,
}: {
  code: string;
  isCurrent: boolean;
  courses: ResolvedCourse[];
  evaluation: SemesterEvaluation;
  onEdit: () => void;
  onDelete?: () => void;
}) {
  const p = ev.projection;
  const has = p.semesterCredits > 0;
  return (
    <Card className="hover:border-border">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3">
        <h3 className="flex min-w-0 flex-1 items-center gap-2 font-display text-base font-semibold text-foreground">
          {shortSemester(code)}
          <Badge tone={isCurrent ? "info" : "neutral"}>{isCurrent ? "Hiện tại" : "Kế hoạch"}</Badge>
          <span className="truncate font-sans text-xs font-normal text-muted-foreground">
            {courses.length} môn · {ev.totalCredits} tín chỉ · {ev.completeCount}/{ev.courseCount} đủ điểm
          </span>
        </h3>
        <Button size="sm" onClick={onEdit}>
          <PencilLine className="h-4 w-4" /> Nhập điểm
        </Button>
        {onDelete && (
          <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-danger-fg" aria-label={`Xóa ${shortSemester(code)}`} title="Xóa học kỳ" onClick={onDelete}>
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>

      <div className="space-y-3 p-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <ScoreMetric title="GPA học kỳ" v4={has ? p.semesterGpa4 : null} v10={has ? p.semesterGpa10 : null} />
          <ScoreMetric
            title="Điểm TBTL sau kỳ"
            tag={has ? p.classificationAfter : p.classificationBefore}
            v4={p.cpa4}
            v10={p.cpa10}
            before={has ? ev.before : undefined}
          />
        </div>

        {courses.length === 0 ? (
          <p className="rounded-xl border border-dashed px-3 py-4 text-center text-[13px] text-muted-foreground">Chưa có môn</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[32rem] text-[13px]">
              <thead className="bg-muted/30 text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="w-8 px-2 py-2" aria-label="Trạng thái" />
                  <th scope="col" className="px-2 py-2 text-left font-semibold">Môn</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">Tín chỉ</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">Hệ 10</th>
                  <th scope="col" className="px-2 py-2 text-center font-semibold">Chữ</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">Hệ 4</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {courses.map((c) => {
                  const g4 = c.letter ? letterToGpa4Num(c.letter) : null;
                  return (
                    <tr key={c.code} className="align-top">
                      <td className="px-2 py-2">
                        <CourseStatusIcon c={c} className="mt-0.5" />
                      </td>
                      <td className="min-w-0 px-2 py-2">
                        <span className="block font-medium text-foreground">{c.name}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {c.code}
                          {c.replaces && <span className="font-sans text-warning-fg"> · Cải thiện</span>}
                          {c.excluded && <span className="font-sans text-warning-fg"> · Dư, không tính điểm TBTL</span>}
                        </span>
                        {c.totalMode && (
                          <span className="mt-1 inline-flex rounded-md border border-primary/40 bg-primary/5 px-1.5 py-0.5 text-xs text-foreground">
                            Nhập thẳng điểm tổng kết
                          </span>
                        )}
                        {!c.totalMode && c.cells.length > 0 && (
                          <span className="mt-1 flex flex-wrap gap-1">
                            {c.cells.map((cell) => (
                              <span
                                key={cell.key}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs",
                                  cell.value === null ? "border-dashed text-muted-foreground" : cell.state === "override" || cell.state === "input" ? "border-primary/40 bg-primary/5 text-foreground" : "text-foreground"
                                )}
                              >
                                <span className="text-muted-foreground">{cell.label}</span>
                                <span className="font-mono">{cell.weight}%</span>
                                <span className="font-mono font-semibold">{cell.value === null ? "--" : formatSimScore(cell.value)}</span>
                              </span>
                            ))}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-muted-foreground">{c.credits}</td>
                      <td className="px-2 py-2 text-right font-mono font-semibold text-foreground">{c.passFail ?? (c.score10 === null ? "--" : c.score10.toFixed(1))}</td>
                      <td className="px-2 py-2 text-center">{c.letter ? <Badge tone={gradeTone(c.letter)}>{c.letter}</Badge> : <span className="text-muted-foreground">--</span>}</td>
                      <td className="px-3 py-2 text-right font-mono text-foreground">{g4 === null ? "--" : g4.toFixed(1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}
