"use client";

import { forwardRef, useEffect, useState } from "react";
import { SPECIAL_SCORE } from "@/lib/grade-scale";
import { cn } from "@/lib/utils";

const ABSENT = SPECIAL_SCORE.ABSENT;

export const formatSimScore = (v: number | null) => (v === null ? "" : v === ABSENT ? "VT" : v.toFixed(1).replace(/\.0$/, ""));

/** "8,5" → 8.5 · "vt" → vắng thi · "" → null · không hợp lệ → undefined */
export function parseSimScore(t: string): number | null | undefined {
  const s = t.trim().toLowerCase();
  if (s === "") return null;
  if (s === "v" || s === "vt") return ABSENT;
  const n = Number(s.replace(",", "."));
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(Math.min(10, n) * 10) / 10;
}

/** Ô nhập của bảng mô phỏng gần nhất (theo thứ tự hiển thị) */
function tableInputs(from: HTMLElement): HTMLInputElement[] {
  const root = from.closest("[data-sim-table]") ?? document;
  return Array.from(root.querySelectorAll<HTMLInputElement>("input[data-sim-input]")).filter((el) => !el.disabled);
}

/** Chuyển tới ô trống kế tiếp (không có thì ô kế tiếp bất kỳ); `back` đi lùi */
export function focusNextScore(from: HTMLElement, back = false) {
  const all = tableInputs(from);
  const i = all.indexOf(from as HTMLInputElement);
  const ordered = back ? [...all.slice(0, i)].reverse() : all.slice(i + 1);
  const target = ordered.find((el) => el.value.trim() === "") ?? ordered[0];
  if (target) {
    target.focus();
    target.select();
  } else (from as HTMLInputElement).blur();
}

/**
 * Ô nhập điểm 0–10 (bước 0.1), không có thanh kéo.
 * Lưu khi rời ô / Enter; Enter nhảy tới ô trống kế tiếp, Shift+Enter đi lùi, Esc hủy.
 */
export const ScoreInput = forwardRef<
  HTMLInputElement,
  {
    value: number | null;
    onCommit: (v: number | null) => void;
    label: string;
    placeholder?: string;
    className?: string;
    tone?: "default" | "assumed";
    /**
     * Tab (không Shift) ở ô này: chặn chuyển ô mặc định và trả giá trị đang gõ cho nơi gọi
     * (vd thêm một thành phần mới) — nơi gọi tự ghi giá trị cùng lúc để không mất dữ liệu.
     */
    onTab?: (v: number | null) => void;
  }
>(function ScoreInput({ value, onCommit, label, placeholder = "--", className, tone = "default", onTab }, ref) {
  const shown = formatSimScore(value);
  const [draft, setDraft] = useState(shown);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    setDraft(shown);
    setInvalid(false);
  }, [shown]);

  const commit = (t: string): boolean => {
    const v = parseSimScore(t);
    if (v === undefined) {
      setInvalid(true);
      return false;
    }
    setInvalid(false);
    setDraft(formatSimScore(v));
    if (v !== value) onCommit(v);
    return true;
  };

  return (
    <input
      ref={ref}
      data-sim-input
      inputMode="decimal"
      autoComplete="off"
      enterKeyHint="next"
      value={draft}
      placeholder={placeholder}
      aria-label={label}
      aria-invalid={invalid || undefined}
      onChange={(e) => {
        setDraft(e.target.value);
        if (invalid) setInvalid(parseSimScore(e.target.value) === undefined);
      }}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => {
        if (!commit(e.target.value)) {
          setDraft(shown);
          setInvalid(false);
        }
      }}
      onKeyDown={(e) => {
        const el = e.currentTarget;
        if (e.key === "Enter") {
          e.preventDefault();
          if (commit(el.value)) focusNextScore(el, e.shiftKey);
        } else if (e.key === "Tab" && !e.shiftKey && onTab) {
          const v = parseSimScore(el.value);
          if (v === undefined) {
            e.preventDefault();
            setInvalid(true);
            return;
          }
          e.preventDefault();
          setInvalid(false);
          setDraft(formatSimScore(v));
          onTab(v);
        } else if (e.key === "Escape") {
          setDraft(shown);
          setInvalid(false);
          el.blur();
        }
      }}
      className={cn(
        "h-9 w-[4.25rem] rounded-lg border bg-background px-2 text-center font-mono text-sm font-semibold text-foreground outline-none transition-colors placeholder:font-normal placeholder:text-muted-foreground/60 focus:border-primary/60 focus:ring-2 focus:ring-ring/30",
        tone === "assumed" && "border-primary/40 bg-primary/5",
        invalid && "border-danger focus:border-danger focus:ring-danger/30",
        className
      )}
    />
  );
});
