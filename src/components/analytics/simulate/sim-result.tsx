"use client";

import { CheckCircle2, Settings2, Target, TrendingUp, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { ScaleToggle } from "@/components/analytics/chart-kit";
import { CLASSIFICATION } from "@/lib/grade-scale";
import { gradeTone } from "@/lib/grades";
import { cn } from "@/lib/utils";
import type { SimSettings } from "@/lib/analytics/sim-doc";
import type { GoalPlan, ResolvedCourse, SimBase, SimEvaluation } from "@/lib/analytics/sim-engine";
import { NumberField } from "./number-field";
import { ScoreMetric } from "./semester-panel";

type Scale = 4 | 10;

const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "--" : v.toFixed(2));

/** Thanh khoảng điểm TBTL có thể đạt: thấp nhất – dự kiến – cao nhất, vạch dọc là hiện tại */
function RangeBar({ low, mid, high, now }: { low: number; mid: number; high: number; now: number }) {
  const lo = Math.min(low, now);
  const hi = Math.max(high, now);
  const pad = Math.max((hi - lo) * 0.15, 0.02);
  const a = lo - pad;
  const b = hi + pad;
  const x = (v: number) => `${((v - a) / (b - a)) * 100}%`;
  return (
    <div>
      <div className="relative h-2 rounded-full bg-muted" aria-hidden>
        <div className="absolute inset-y-0 rounded-full bg-primary/25" style={{ left: x(low), width: `calc(${x(high)} - ${x(low)})` }} />
        <div className="absolute -top-1 h-4 w-0.5 rounded bg-muted-foreground/70" style={{ left: x(now) }} />
        <div className="absolute -top-0.5 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-card bg-primary" style={{ left: x(mid) }} />
      </div>
      <div className="mt-1 flex justify-between font-mono text-xs text-muted-foreground">
        <span>{low.toFixed(2)}</span>
        <span>{high.toFixed(2)}</span>
      </div>
    </div>
  );
}

/** Kết quả điểm TBTL sau (học kỳ cuối của) đợt: hệ 4 và hệ 10, xếp loại, khoảng có thể đạt */
export function SimResultCard({ evaluation: ev, base, title }: { evaluation: SimEvaluation; base: SimBase; title: string }) {
  const p = ev.projection;
  const has = ev.totalCredits - ev.openCredits > 0;
  return (
    <Card className="hover:border-border">
      <CardHeader icon={<TrendingUp />} title={title} />
      <div className="space-y-3 p-4">
        <ScoreMetric
          title="Điểm TBTL"
          tag={has ? p.classificationAfter : p.classificationBefore}
          v4={p.cpa4}
          v10={p.cpa10}
          before={{ cpa4: base.cpa4, cpa10: base.cpa10 }}
        />
        {ev.openCredits > 0 && (
          <div className="space-y-1">
            <p className="flex justify-between text-xs text-muted-foreground">
              <span>Khoảng có thể đạt (hệ 4)</span>
              <span>
                {ev.completeCount}/{ev.courseCount} môn đủ điểm
              </span>
            </p>
            <RangeBar low={ev.low.cpa4} high={ev.high.cpa4} mid={p.cpa4} now={base.cpa4} />
          </div>
        )}
      </div>
    </Card>
  );
}

const QUICK: Record<Scale, { label: string; v: number }[]> = {
  4: CLASSIFICATION.slice(0, 3).map((c) => ({ label: c.label, v: c.min })),
  10: [
    { label: "9.0", v: 9 },
    { label: "8.5", v: 8.5 },
    { label: "8.0", v: 8 },
  ],
};

function Status({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <p className={cn("flex items-center gap-1.5 text-[13px] font-semibold", ok ? "text-success-fg" : "text-danger-fg")}>
      <Icon className="h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Mục tiêu điểm TBTL: TB cần đạt trên các môn của đợt và đến tốt nghiệp */
export function SimGoalCard({
  plan,
  courses,
  settings,
  onSettings,
  gradedDefault,
  remainingDefault,
  onScale,
}: {
  plan: GoalPlan | null;
  courses: ResolvedCourse[];
  settings: SimSettings;
  onSettings: (patch: Partial<SimSettings>) => void;
  gradedDefault: number;
  remainingDefault: number;
  onScale: (s: Scale) => void;
}) {
  const scale = settings.targetScale;
  const target = settings.targetCpa ?? null;
  const sem = plan?.semester;
  const grad = plan?.graduation;
  const nameOf = (code: string) => courses.find((c) => c.code === code)?.name ?? code;

  return (
    <Card className="hover:border-border">
      <CardHeader icon={<Target />} title="Mục tiêu" action={<ScaleToggle value={scale} onChange={onScale} />} />
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <NumberField
            label="Điểm TBTL mục tiêu"
            value={target}
            placeholder={scale === 4 ? "Ví dụ: 3.60" : "Ví dụ: 8.50"}
            min={0}
            max={scale}
            decimals={2}
            onChange={(v) => onSettings({ targetCpa: v && v > 0 ? v : null })}
          />
          {QUICK[scale].map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => onSettings({ targetCpa: q.v })}
              className={cn(
                "h-8 rounded-lg border px-2 text-xs font-semibold transition-colors",
                target === q.v ? "border-primary bg-primary/10 text-primary" : "text-foreground hover:border-primary/40"
              )}
            >
              {q.label}
            </button>
          ))}
        </div>

        {target !== null && (
          <>
            <section className="space-y-2 rounded-xl border p-3">
              <p className="text-xs font-semibold text-muted-foreground">Các môn trong đợt</p>
              {!sem || sem.status === "none" ? (
                <p className="text-[13px] text-muted-foreground">Mọi môn đã đủ điểm.</p>
              ) : sem.status === "guaranteed" ? (
                <Status ok>Đã chắc chắn đạt</Status>
              ) : sem.status === "impossible" ? (
                <Status ok={false}>Không thể đạt · tối đa {fmt(sem.maxAfter)}</Status>
              ) : (
                <>
                  <p className="flex items-baseline justify-between text-[13px] text-foreground">
                    TB cần đạt
                    <span className="font-display text-lg font-bold tabular-nums">{sem.requiredAverage?.toFixed(scale === 4 ? 2 : 1)}</span>
                  </p>
                  <ul className="max-h-48 divide-y overflow-y-auto rounded-lg border">
                    {sem.perCourse.map((pc) => (
                      <li key={pc.code} className="flex items-center gap-2 px-2.5 py-1.5 text-[13px]">
                        <span className="min-w-0 flex-1 truncate text-foreground" title={nameOf(pc.code)}>
                          {nameOf(pc.code)}
                        </span>
                        {pc.letter ? (
                          <Badge tone={gradeTone(pc.letter)}>≥ {pc.letter}</Badge>
                        ) : (
                          <span className="font-mono text-xs font-semibold text-foreground">≥ {pc.score?.toFixed(1)}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            {grad && (
              <section className="space-y-2 rounded-xl border p-3">
                <p className="text-xs font-semibold text-muted-foreground">Đến tốt nghiệp · {grad.remaining} tín chỉ còn lại</p>
                {grad.status === "guaranteed" ? (
                  <Status ok>Đã chắc chắn đạt</Status>
                ) : grad.status === "impossible" ? (
                  <Status ok={false}>Không thể đạt · tối đa {fmt(grad.maxAchievable)}</Status>
                ) : grad.status === "ok" ? (
                  <>
                    <p className="flex items-baseline justify-between text-[13px] text-foreground">
                      TB cần đạt
                      <span className="font-display text-lg font-bold tabular-nums">{grad.requiredAverage?.toFixed(2)}</span>
                    </p>
                    {grad.mix && (
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        ≈
                        {grad.mix.map((m) => (
                          <span key={m.letter} className="inline-flex items-center gap-1">
                            <Badge tone={gradeTone(m.letter)}>{m.letter}</Badge>
                            <span className="font-mono">{m.credits} tín chỉ</span>
                          </span>
                        ))}
                      </p>
                    )}
                  </>
                ) : null}
              </section>
            )}
          </>
        )}

        <details className="rounded-xl border px-3 py-2">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
            <Settings2 className="h-3.5 w-3.5" /> Cài đặt gốc
          </summary>
          <div className="mt-2 space-y-2 text-[13px]">
            <label className="flex items-center justify-between gap-3">
              <span className="text-foreground">Tín chỉ tính điểm TBTL</span>
              <NumberField
                label="Tín chỉ đang tính điểm TBTL"
                value={settings.gradedCredits ?? null}
                placeholder={`Mặc định ${gradedDefault}`}
                min={0}
                max={400}
                onChange={(v) => onSettings({ gradedCredits: v })}
              />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span className="text-foreground">Tín chỉ còn lại</span>
              <NumberField
                label="Tín chỉ còn lại đến tốt nghiệp"
                value={settings.remainingCredits ?? null}
                placeholder={`Mặc định ${remainingDefault}`}
                min={0}
                max={400}
                onChange={(v) => onSettings({ remainingCredits: v })}
              />
            </label>
          </div>
        </details>
      </div>
    </Card>
  );
}
