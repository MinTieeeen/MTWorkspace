"use client";

import { useMemo, useState } from "react";
import { BarChart3, Blocks, Calculator, GraduationCap, LineChart, ListChecks, PieChart, Repeat, Trophy } from "lucide-react";
import { EmptyState } from "@/components/ui/state";
import { Skeleton } from "@/components/ui/skeleton";
import { KpiTiles } from "@/components/analytics/stats/kpi-tiles";
import { ChartCard, MiniToggle, useCardScale } from "@/components/analytics/chart-kit";
import { TrendChart, trendTable } from "@/components/analytics/stats/trend-chart";
import { DistributionChart, distributionTable, type DistMode } from "@/components/analytics/stats/distribution-chart";
import { BlockBars, blockTable } from "@/components/analytics/stats/block-bars";
import { ComponentBars, componentTable } from "@/components/analytics/stats/component-bars";
import { RetakeList, TopLists, topTable } from "@/components/analytics/stats/course-highlights";
import { GraduationCard } from "@/components/analytics/stats/graduation-card";
import { SimulationWorkspace } from "@/components/analytics/simulate/sim-workspace";
import {
  blockStats,
  componentStats,
  topCourses,
  graduationProgress,
  letterDistribution,
  officialSummary,
  parseTotalRequired,
  retakeHistory,
  semesterTrend,
} from "@/lib/analytics/stats";
import type { RawMyBkCourse, RawMyBkSemester } from "@/lib/mybk";
import type { CurriculumProgressPayload } from "@/lib/mybk-curriculum";
import { useMybkResource, type ResourcePayload } from "@/lib/use-mybk-resource";
import { refineSummary } from "@/lib/analytics/sim-ctdt";

export type View = "stats" | "simulate";

/** Tab "Phân tích" của Kết quả học tập: Thống kê và Mô phỏng */
export function AnalyticsTab({
  semesters,
  courses,
  studentId,
  view,
}: {
  /** Tab của trang Kết quả học tập: Thống kê / Mô phỏng */
  view: View;
  semesters: RawMyBkSemester[];
  courses: RawMyBkCourse[];
  studentId?: string | null;
}) {
  // Hệ điểm riêng của từng thẻ
  const [trendScale, setTrendScale] = useCardScale("trend");
  const [impactScale, setImpactScale] = useCardScale("top");
  const [blockScale, setBlockScale] = useCardScale("blocks");
  const [distMode, setDistMode] = useState<DistMode>("count");

  // Dùng chung cache với tab Tiến độ học tập
  const cur = useMybkResource<CurriculumProgressPayload & ResourcePayload>({
    url: "/api/mybk/curriculum",
    isEmpty: (d) => !d.blocks || d.blocks.length === 0,
  });

  const trend = useMemo(() => semesterTrend(semesters), [semesters]);
  const officialSum = useMemo(() => officialSummary(semesters), [semesters]);
  // Điểm TBTL đủ chữ số thập phân (tính lại từ CTĐT khi khớp số chính thức)
  const summary = useMemo(() => refineSummary(officialSum, cur.data?.blocks), [officialSum, cur.data]);
  const dist = useMemo(() => letterDistribution(courses), [courses]);
  const retakes = useMemo(() => retakeHistory(courses), [courses]);
  const blocks = useMemo(() => blockStats(cur.data?.blocks ?? []), [cur.data]);
  const totalRequired = parseTotalRequired(cur.data?.overview?.sotctl);
  const compStats = useMemo(() => componentStats(courses), [courses]);
  const grad = useMemo(() => graduationProgress(semesters, totalRequired), [semesters, totalRequired]);
  const top = useMemo(() => topCourses(courses, summary ? (impactScale === 4 ? summary.cpa4 : summary.cpa10) : null, 10, impactScale), [courses, summary, impactScale]);

  return (
    <div className="space-y-4">
      {view === "simulate" ? (
        <SimulationWorkspace
          courses={courses}
          summary={summary}
          curriculum={cur.data ?? null}
          curriculumLoading={cur.status === "loading"}
          totalRequired={totalRequired}
        />
      ) : !summary ? (
        <EmptyState icon={<BarChart3 />} title="Chưa đủ dữ liệu" />
      ) : (
        <div className="mt-stagger space-y-4">
          <KpiTiles
            summary={summary}
            totalRequired={totalRequired}
            gradedCount={dist.gradedCount}
            shareAOrAbove={dist.shareAOrAbove}
            retakeCount={retakes.length}
          />

          {trend.length > 0 && (
            <ChartCard
              icon={<LineChart />}
              title="Xu hướng"
              scale={trendScale}
              onScale={setTrendScale}
              table={trendTable(trend, trendScale)}
            >
              <TrendChart points={trend} scale={trendScale} />
            </ChartCard>
          )}

          {top.best.length > 0 && (
            <ChartCard
              icon={<Trophy />}
              title="Top môn"
              scale={impactScale}
              onScale={setImpactScale}
              table={topTable(top, impactScale)}
            >
              <TopLists top={top} scale={impactScale} />
            </ChartCard>
          )}

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <ChartCard
              className="lg:col-span-7"
              icon={<Blocks />}
              title="Khối kiến thức"
              scale={blockScale}
              onScale={setBlockScale}
              table={blocks.length ? blockTable(blocks, blockScale) : undefined}
            >
              {cur.status === "loading" && !cur.data ? (
                <div className="space-y-3">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-8 w-full" />
                  ))}
                </div>
              ) : blocks.length > 0 ? (
                <BlockBars blocks={blocks} scale={blockScale} />
              ) : (
                <p className="text-[13px] text-muted-foreground">--</p>
              )}
            </ChartCard>

            <div className="min-w-0 space-y-4 lg:col-span-5">
              <ChartCard
                icon={<PieChart />}
                title="Phân bố điểm"
                table={distributionTable(dist.buckets)}
                extra={
                  <MiniToggle
                    label="Đơn vị"
                    value={distMode}
                    onChange={setDistMode}
                    options={[
                      { value: "count", label: "Môn" },
                      { value: "credits", label: "Tín chỉ" },
                    ]}
                  />
                }
              >
                <DistributionChart buckets={dist.buckets} mode={distMode} />
              </ChartCard>

              {compStats.byCategory.length > 0 && (
                <ChartCard icon={<ListChecks />} title="Điểm thành phần" table={componentTable(compStats)}>
                  <ComponentBars stats={compStats} />
                </ChartCard>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            {retakes.length > 0 && (
              <ChartCard className="lg:col-span-7" icon={<Repeat />} title="Học lại">
                <RetakeList retakes={retakes} />
              </ChartCard>
            )}
            <ChartCard className={retakes.length > 0 ? "lg:col-span-5" : "lg:col-span-12"} icon={<GraduationCap />} title="Tốt nghiệp">
              <GraduationCard progress={grad} inProgressCredits={cur.data?.inProgressNewCredits ?? 0} />
            </ChartCard>
          </div>
        </div>
      )}
    </div>
  );
}
