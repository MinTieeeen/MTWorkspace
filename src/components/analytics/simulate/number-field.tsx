"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Ô nhập số: cập nhật khi rời ô / Enter, kẹp trong [min, max], làm tròn theo `decimals`.
 * `value = null` hiện ô trống với `placeholder` (ví dụ); xóa trống ô thì trả `null`.
 */
export function NumberField({
  value,
  onChange,
  min,
  max,
  decimals = 0,
  label,
  suffix,
  placeholder,
  className,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  min: number;
  max: number;
  decimals?: number;
  label: string;
  suffix?: string;
  placeholder?: string;
  className?: string;
}) {
  const shown = value === null ? "" : decimals ? value.toFixed(decimals) : String(value);
  const [draft, setDraft] = useState(shown);
  useEffect(() => setDraft(shown), [shown]);

  const commit = (t: string) => {
    if (t.trim() === "") {
      setDraft("");
      if (value !== null) onChange(null);
      return;
    }
    const n = Number(t.trim().replace(",", "."));
    if (!Number.isFinite(n)) return setDraft(shown);
    const f = 10 ** decimals;
    const v = Math.min(max, Math.max(min, Math.round(n * f) / f));
    setDraft(decimals ? v.toFixed(decimals) : String(v));
    if (v !== value) onChange(v);
  };

  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <input
        inputMode="decimal"
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && commit((e.target as HTMLInputElement).value)}
        aria-label={label}
        className="h-8 w-[5.5rem] rounded-lg border bg-background px-2 text-right font-mono text-sm text-foreground outline-none placeholder:font-sans placeholder:text-xs placeholder:text-muted-foreground/60 focus:border-primary/60 focus:ring-2 focus:ring-ring/30"
      />
      {suffix && <span className="text-xs text-muted-foreground">{suffix}</span>}
    </span>
  );
}
