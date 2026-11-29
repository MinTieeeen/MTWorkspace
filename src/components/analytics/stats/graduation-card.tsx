"use client";

import type { graduationProgress } from "@/lib/analytics/stats";

type Progress = ReturnType<typeof graduationProgress>;

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/30 px-3 py-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-display text-xl font-bold tabular-nums text-foreground">{value}</p>
    </div>
  );
}

/** Tín chỉ còn thiếu, tốc độ TB, số học kỳ còn lại, tín chỉ đang học */
export function GraduationCard({ progress, inProgressCredits }: { progress: Progress; inProgressCredits: number }) {
  const { remaining, avgPerSemester, semestersLeft } = progress;
  return (
    <div className="grid grid-cols-2 gap-3">
      <Fact label="Còn thiếu" value={remaining === null ? "--" : `${remaining} tín chỉ`} />
      <Fact label="Đang học" value={`${inProgressCredits} tín chỉ`} />
      <Fact label="TB / học kỳ" value={avgPerSemester === null ? "--" : `${avgPerSemester.toFixed(1)} tín chỉ`} />
      <Fact label="Còn khoảng" value={remaining === 0 ? "0 HK" : semestersLeft === null ? "--" : `${semestersLeft} HK`} />
    </div>
  );
}
