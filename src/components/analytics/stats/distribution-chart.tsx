"use client";

import { useState } from "react";
import { ChartTooltip, VIZ, columnPath, useElementWidth, type TableData } from "@/components/analytics/chart-kit";
import type { LetterBucket } from "@/lib/analytics/stats";

const H = 200;
const PAD = { top: 20, right: 8, bottom: 28, left: 8 };

/** Phân bố điểm chữ (một chuỗi, không cần chú thích): theo số môn hoặc theo tín chỉ */
export type DistMode = "count" | "credits";

export function DistributionChart({ buckets, mode }: { buckets: LetterBucket[]; mode: DistMode }) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const val = (b: LetterBucket) => (mode === "count" ? b.count : b.credits);
  const max = Math.max(1, ...buckets.map(val));
  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const band = innerW / buckets.length;
  const colW = Math.min(24, band * 0.55);
  const xc = (i: number) => PAD.left + band * i + band / 2;
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const unit = mode === "count" ? "môn" : "tín chỉ";

  return (
    <div>
      <div ref={ref} className="relative" onMouseLeave={() => setHover(null)}>
        <svg width={width} height={H} role="img" aria-label={`Phân bố điểm chữ theo ${unit}`} className="block">
          <line x1={PAD.left} x2={width - PAD.right} y1={y(0)} y2={y(0)} stroke={VIZ.grid} strokeWidth={1} />
          {buckets.map((b, i) => {
            const v = val(b);
            const top = y(v);
            return (
              <g key={b.letter}>
                <rect
                  x={PAD.left + band * i}
                  y={PAD.top}
                  width={band}
                  height={innerH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${b.letter}: ${v} ${unit}`}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  className="outline-none"
                />
                {v > 0 && (
                  <>
                    <path
                      d={columnPath(xc(i) - colW / 2, top, colW, y(0) - top)}
                      fill={VIZ.letter(b.letter)}
                      opacity={hover === null || hover === i ? 1 : 0.55}
                      pointerEvents="none"
                    />
                    {/* Giá trị trên đầu cột */}
                    <text x={xc(i)} y={top - 6} textAnchor="middle" className="fill-foreground font-mono text-[11px] font-semibold" pointerEvents="none">
                      {v}
                    </text>
                  </>
                )}
                <text x={xc(i)} y={H - PAD.bottom + 16} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]" pointerEvents="none">
                  {b.letter}
                </text>
              </g>
            );
          })}
        </svg>
        {hover !== null && (
          <ChartTooltip
            x={xc(hover)}
            y={0}
            containerWidth={width}
            title={`Điểm ${buckets[hover].letter}`}
            rows={[
              { label: "Số môn", value: String(buckets[hover].count) },
              { label: "Tín chỉ", value: String(buckets[hover].credits) },
            ]}
          />
        )}
      </div>

    </div>
  );
}

export function distributionTable(buckets: LetterBucket[]): TableData {
  return { caption: "Phân bố điểm chữ", columns: ["Điểm", "Số môn", "Tín chỉ"], rows: buckets.map((b) => [b.letter, b.count, b.credits]) };
}
