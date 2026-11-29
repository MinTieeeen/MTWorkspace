"use client";

import { useState } from "react";
import {
  ChartTooltip,
  type TableData,
  Legend,
  VIZ,
  columnPath,
  ticks,
  useElementWidth,
} from "@/components/analytics/chart-kit";
import type { SemesterPoint } from "@/lib/analytics/stats";
import type { Scale } from "@/lib/analytics/simulate";

const H = 220;
const PAD = { top: 16, right: 40, bottom: 34, left: 32 };

/** "20252" → "HK2 25-26", "20253" → "Hè 25-26" */
export function shortSemester(code: string): string {
  const y = Number(code.slice(0, 4));
  const t = code.slice(4);
  const yy = `${String(y % 100).padStart(2, "0")}-${String((y + 1) % 100).padStart(2, "0")}`;
  return t === "3" ? `Hè ${yy}` : `HK${t} ${yy}`;
}

const fmt = (v: number | null, scale: Scale) => (v === null ? "--" : v.toFixed(scale === 4 ? 2 : 2));

/**
 * Cột: GPA từng học kỳ. Đường: Điểm TBTL. Cùng một trục (cùng thang điểm).
 * Rê chuột / focus một học kỳ để xem đủ số liệu.
 */
export function TrendChart({ points, scale }: { points: SemesterPoint[]; scale: Scale }) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const gpa = (p: SemesterPoint) => (scale === 4 ? p.gpa4 : p.gpa10);
  const cpa = (p: SemesterPoint) => (scale === 4 ? p.cpa4 : p.cpa10);
  const max = scale;
  const yTicks = ticks(max, scale === 4 ? 1 : 2);

  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const band = points.length ? innerW / points.length : innerW;
  const colW = Math.min(24, band * 0.45);
  const xc = (i: number) => PAD.left + band * i + band / 2;
  const y = (v: number) => PAD.top + innerH - (Math.min(v, max) / max) * innerH;

  const cpaPts = points
    .map((p, i) => ({ i, v: cpa(p) }))
    .filter((d): d is { i: number; v: number } => d.v !== null);
  const linePath = cpaPts.map((d, k) => `${k ? "L" : "M"}${xc(d.i)},${y(d.v)}`).join(" ");


  // Nhãn trục x: thưa bớt khi hẹp
  const every = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(innerW / 64))));
  const last = cpaPts[cpaPts.length - 1];

  return (
    <div>
      <div className="mb-2">
        <Legend
          items={[
            { label: "GPA học kỳ", color: VIZ.s1, kind: "bar" },
            { label: "Điểm TBTL", color: VIZ.s2, kind: "line" },
          ]}
        />
      </div>

      <div ref={ref} className="relative" onMouseLeave={() => setHover(null)}>
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`Biểu đồ GPA học kỳ và Điểm TBTL qua ${points.length} học kỳ, thang ${scale}`}
          className="block overflow-visible"
        >
          {/* Lưới ngang và nhãn trục y */}
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={VIZ.grid} strokeWidth={1} />
              <text x={PAD.left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" className="fill-muted-foreground font-mono text-[10px]">
                {t}
              </text>
            </g>
          ))}

          {/* Vùng hover theo học kỳ (lớn hơn cột) */}
          {points.map((p, i) => (
            <rect
              key={`hit-${p.code}`}
              x={PAD.left + band * i}
              y={PAD.top}
              width={band}
              height={innerH}
              fill={hover === i ? "hsl(var(--muted))" : "transparent"}
              opacity={hover === i ? 0.5 : 1}
              tabIndex={0}
              aria-label={`${p.name}: GPA ${fmt(gpa(p), scale)}, điểm TBTL ${fmt(cpa(p), scale)}, ${p.credits} tín chỉ`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="outline-none"
            />
          ))}

          {/* Cột GPA học kỳ */}
          {points.map((p, i) => {
            const v = gpa(p);
            if (v === null) return null;
            const top = y(v);
            return (
              <path
                key={`col-${p.code}`}
                d={columnPath(xc(i) - colW / 2, top, colW, y(0) - top)}
                fill={VIZ.s1}
                opacity={hover === null || hover === i ? 1 : 0.55}
                pointerEvents="none"
              />
            );
          })}

          {/* Đường điểm TBTL + điểm đầu mút có vòng nền */}
          <path d={linePath} fill="none" stroke={VIZ.s2} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" pointerEvents="none" />
          {cpaPts.map((d) => (
            <circle
              key={`dot-${d.i}`}
              cx={xc(d.i)}
              cy={y(d.v)}
              r={hover === d.i || d === last ? 4.5 : 3}
              fill={VIZ.s2}
              stroke={VIZ.surface}
              strokeWidth={2}
              pointerEvents="none"
            />
          ))}
          {/* Nhãn trực tiếp: chỉ giá trị điểm TBTL mới nhất */}
          {last && (
            // Đặt ngoài mép phải của cột để chữ không nằm trên nền màu
            <text x={xc(last.i) + colW / 2 + 6} y={y(last.v)} dominantBaseline="middle" className="fill-foreground font-mono text-[11px] font-semibold">
              {fmt(last.v, scale)}
            </text>
          )}

          {/* Nhãn trục x */}
          {points.map((p, i) =>
            i % every === 0 || i === points.length - 1 ? (
              <text key={`x-${p.code}`} x={xc(i)} y={H - PAD.bottom + 16} textAnchor="middle" className="fill-muted-foreground text-[10px]">
                {shortSemester(p.code)}
              </text>
            ) : null
          )}
        </svg>

        {hover !== null && points[hover] && (
          <ChartTooltip
            x={xc(hover)}
            y={4}
            containerWidth={width}
            title={points[hover].name || shortSemester(points[hover].code)}
            rows={[
              { color: VIZ.s1, label: "GPA học kỳ", value: fmt(gpa(points[hover]), scale) },
              { color: VIZ.s2, label: "Điểm TBTL", value: fmt(cpa(points[hover]), scale) },
              { label: "Tín chỉ đạt", value: String(points[hover].credits) },
            ]}
          />
        )}
      </div>

    </div>
  );
}

export function trendTable(points: SemesterPoint[], scale: Scale): TableData {
  const gpa = (p: SemesterPoint) => (scale === 4 ? p.gpa4 : p.gpa10);
  const cpa = (p: SemesterPoint) => (scale === 4 ? p.cpa4 : p.cpa10);
  return {
    caption: `Xu hướng GPA / điểm TBTL (hệ ${scale})`,
    columns: ["Học kỳ", "Tín chỉ", "GPA", "Điểm TBTL"],
    rows: points.map((p) => [shortSemester(p.code), p.credits, fmt(gpa(p), scale), fmt(cpa(p), scale)]),
  };
}
