"use client";

import { useEffect, useRef, useState } from "react";
import { Table2, X } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

/** Chiều rộng hiện tại của phần tử (biểu đồ SVG vẽ theo pixel thật để chữ không bị méo) */
export function useElementWidth<T extends HTMLElement>(fallback = 640) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.max(240, Math.floor(el.clientWidth)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

/** Đường dẫn cột bo 4px ở đầu dữ liệu, vuông ở đường gốc */
export function columnPath(x: number, y: number, w: number, h: number, r = 4): string {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}

/** Thanh ngang bo 4px ở đầu dữ liệu (phải), vuông ở gốc (trái) */
export function barPath(x: number, y: number, w: number, h: number, r = 4): string {
  if (w <= 0) return "";
  const rr = Math.min(r, h / 2, w);
  return `M${x},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h - rr} Q${x + w},${y + h} ${x + w - rr},${y + h} H${x} Z`;
}

/** Mốc trục y tròn số: 0..max theo bước */
export function ticks(max: number, step: number): number[] {
  const out: number[] = [];
  for (let v = 0; v <= max + 1e-9; v += step) out.push(Number(v.toFixed(2)));
  return out;
}

export interface TooltipRow {
  /** Màu khóa của chuỗi (nét ngắn) */
  color?: string;
  label: string;
  value: string;
}

/** Tooltip: giá trị nổi bật, nhãn phụ; khóa chuỗi bằng nét ngắn (không phải ô vuông) */
export function ChartTooltip({
  x,
  y,
  title,
  rows,
  containerWidth,
}: {
  x: number;
  y: number;
  title: string;
  rows: TooltipRow[];
  containerWidth: number;
}) {
  const W = 180;
  const left = Math.min(Math.max(8, x - W / 2), containerWidth - W - 8);
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg"
      style={{ left, top: Math.max(0, y), width: W }}
    >
      <p className="mb-1 font-semibold text-foreground">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            {r.color && <span className="h-0.5 w-3 rounded-full" style={{ background: r.color }} />}
            {r.label}
          </span>
          <span className="font-mono font-semibold text-foreground">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

/** Chú thích: cột dùng ô, đường dùng nét (mô phỏng đúng hình dạng dấu) */
export function Legend({ items }: { items: { label: string; color: string; kind: "bar" | "line" }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          {i.kind === "bar" ? (
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: i.color }} />
          ) : (
            <span className="h-0.5 w-4 rounded-full" style={{ background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  );
}

export interface TableData {
  caption: string;
  columns: string[];
  rows: (string | number)[][];
}

/** Nút mở bảng số liệu dạng popup (thay cho biểu đồ, không cần rê chuột) */
export function TableButton({ table }: { table: TableData }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Xem bảng: ${table.caption}`}
        title="Xem dạng bảng"
        className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Table2 className="h-4 w-4" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} size="md" label={table.caption}>
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
          <h2 className="font-display text-base font-semibold text-foreground">{table.caption}</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Đóng"
            className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-auto p-5">
          <table className="w-full text-left text-[13px]">
            <caption className="sr-only">{table.caption}</caption>
            <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
              <tr className="border-b">
                {table.columns.map((c, i) => (
                  <th key={c} scope="col" className={cn("px-3 py-2 font-semibold", i > 0 && "text-right")}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {table.rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((cell, ci) => (
                    <td key={ci} className={cn("px-3 py-1.5 text-foreground", ci > 0 && "text-right font-mono")}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </>
  );
}

/** Nút chuyển hệ điểm riêng của một thẻ */
export function ScaleToggle({ value, onChange }: { value: 4 | 10; onChange: (s: 4 | 10) => void }) {
  return (
    <div role="radiogroup" aria-label="Thang điểm" className="inline-flex rounded-lg bg-muted/60 p-0.5 text-xs">
      {([4, 10] as const).map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={value === s}
          onClick={() => onChange(s)}
          className={cn(
            "rounded-md px-2 py-1 font-semibold transition-colors",
            value === s ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          Hệ {s}
        </button>
      ))}
    </div>
  );
}

/** Nút chuyển hai lựa chọn nhỏ (vd Số môn / Tín chỉ) */
export function MiniToggle<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-muted/60 p-0.5 text-xs">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-md px-2 py-1 font-semibold transition-colors",
            value === o.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Hệ điểm của từng thẻ, nhớ trên trình duyệt (`mt-analytics-scale:<id>`) */
export function useCardScale(id: string, initial: 4 | 10 = 4) {
  const key = `mt-analytics-scale:${id}`;
  const [scale, setScale] = useState<4 | 10>(initial);
  useEffect(() => {
    try {
      const v = localStorage.getItem(key);
      if (v === "4" || v === "10") setScale(Number(v) as 4 | 10);
    } catch {
      /* bỏ qua */
    }
  }, [key]);
  const choose = (s: 4 | 10) => {
    setScale(s);
    try {
      localStorage.setItem(key, String(s));
    } catch {
      /* bỏ qua */
    }
  };
  return [scale, choose] as const;
}

/** Thẻ biểu đồ: tiêu đề + (nút riêng, hệ điểm, bảng) ở góc phải */
export function ChartCard({
  icon,
  title,
  scale,
  onScale,
  table,
  extra,
  className,
  bodyClassName,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  scale?: 4 | 10;
  onScale?: (s: 4 | 10) => void;
  table?: TableData;
  extra?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  const hasActions = extra || (scale && onScale) || table;
  return (
    <Card className={className}>
      <CardHeader
        icon={icon}
        title={title}
        action={
          hasActions ? (
            <div className="flex shrink-0 items-center gap-1.5">
              {extra}
              {scale && onScale && <ScaleToggle value={scale} onChange={onScale} />}
              {table && <TableButton table={table} />}
            </div>
          ) : undefined
        }
      />
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </Card>
  );
}

export const VIZ = {
  s1: "var(--viz-1)",
  s2: "var(--viz-2)",
  /** Màu theo thứ tự cố định cho các mục rời nhau (khối, loại điểm...) */
  cat: (i: number) => `var(--viz-${(i % 8) + 1})`,
  /** Màu theo điểm chữ: A+ xanh lá → F đỏ */
  letter: (l: string) =>
    ({ "A+": "var(--viz-3)", A: "var(--viz-7)", "B+": "var(--viz-1)", B: "var(--viz-4)", "C+": "var(--viz-5)", C: "var(--viz-2)", "D+": "var(--viz-6)", D: "var(--viz-6)", F: "var(--viz-8)" } as Record<string, string>)[l] ?? "var(--viz-1)",
  grid: "hsl(var(--border))",
  surface: "hsl(var(--card))",
};
