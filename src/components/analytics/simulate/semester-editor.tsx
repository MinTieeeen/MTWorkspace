"use client";

import { useEffect, useRef, useState } from "react";
import { EyeOff, Lock, Pencil, Plus, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { gradeTone } from "@/lib/grades";
import { letterToGpa4Num } from "@/lib/grade-scale";
import { cn } from "@/lib/utils";
import type { SimCourseDoc } from "@/lib/analytics/sim-doc";
import type { ResolvedCourse, SimCell } from "@/lib/analytics/sim-engine";
import { CourseStatusIcon } from "./semester-panel";
import { ScoreInput, formatSimScore, parseSimScore } from "./score-input";
import { customOf, fillEmpty, newComponentKey, resetCourse, revertCell, setCellScore, setCustom, setMode, setTotal, unlockCell } from "./sim-model";

const KIND_LABEL: Record<SimCourseDoc["kind"], string> = {
  CURRENT: "Thời khóa biểu",
  PLANNED: "Chương trình đào tạo",
  IMPROVE: "Cải thiện",
  FREE: "Tự chọn tự do",
};

const fieldCls =
  "h-9 w-full min-w-0 rounded-lg border bg-background px-2.5 text-[13px] text-foreground outline-none placeholder:text-muted-foreground/50 focus:border-primary/60 focus:ring-2 focus:ring-ring/30";

function WeightInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const shown = value > 0 ? String(value) : "";
  const [draft, setDraft] = useState(shown);
  useEffect(() => setDraft(shown), [shown]);
  const commit = (t: string) => {
    if (t.trim() === "") {
      setDraft("");
      if (value !== 0) onChange(0);
      return;
    }
    const n = Math.round(Math.min(100, Math.max(0, Number(t.replace(",", ".")))));
    if (!Number.isFinite(n)) return setDraft(shown);
    setDraft(n > 0 ? String(n) : "");
    if (n !== value) onChange(n);
  };
  return (
    <span className="relative block">
      <input
        inputMode="numeric"
        value={draft}
        aria-label={label}
        placeholder="30"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && commit((e.target as HTMLInputElement).value)}
        className={cn(fieldCls, "pr-6 text-right font-mono")}
      />
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
    </span>
  );
}

const iconBtn = "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground";

/** Chi tiết nhập điểm một môn: mỗi dòng là một cột điểm (thành phần · trọng số · điểm) */
function CourseDetail({
  c,
  types,
  onDoc,
  onRemove,
}: {
  c: ResolvedCourse;
  types: string[];
  onDoc: (d: SimCourseDoc) => void;
  onRemove: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [quick, setQuick] = useState("");
  const custom = customOf(c.doc);
  const weightSum = c.custom ? custom.reduce((a, x) => a + x.weight, 0) : 100;
  const g4 = c.letter ? letterToGpa4Num(c.letter) : null;

  // Đưa con trỏ vào ô tên của thành phần vừa tạo
  useEffect(() => {
    if (!focusKey) return;
    const el = boxRef.current?.querySelector<HTMLElement>(`[data-comp-label="${focusKey}"]`);
    if (el) {
      el.focus();
      setFocusKey(null);
    }
  }, [focusKey, c.cells]);

  const addComponent = (base: SimCourseDoc = c.doc) => {
    const list = customOf(base);
    const key = newComponentKey(list);
    onDoc(setCustom(base, [...list, { key, label: "", weight: 0 }]));
    setFocusKey(key);
  };

  const applyQuick = () => {
    const v = parseSimScore(quick);
    if (v === undefined || v === null) return;
    onDoc(fillEmpty(c.doc, c, v));
    setQuick("");
  };

  const scoreCell = (cell: SimCell, isLast: boolean) => {
    const label = `${cell.label} · ${c.code}`;
    if (cell.state === "real" || c.official) {
      return (
        <span className="flex items-center gap-1">
          <span className="inline-flex h-9 w-[4.25rem] items-center justify-center gap-1 rounded-lg bg-muted/60 font-mono text-sm font-semibold text-foreground">
            <Lock className="h-3 w-3 text-muted-foreground" aria-hidden />
            {cell.real === null ? "--" : formatSimScore(cell.real)}
          </span>
          <button type="button" onClick={() => cell.real !== null && onDoc(unlockCell(c.doc, cell))} aria-label={`Sửa ${label}`} title="Sửa thử" className={iconBtn}>
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1">
        <ScoreInput
          value={cell.value}
          label={label}
          placeholder="8.5"
          tone={cell.state === "override" ? "assumed" : "default"}
          onCommit={(v) => onDoc(setCellScore(c.doc, cell, v))}
          // Tab ở ô điểm cuối của môn tự khai báo: ghi điểm rồi tạo cột điểm mới
          onTab={c.custom && isLast ? (v) => addComponent(setCellScore(c.doc, cell, v)) : undefined}
        />
        {cell.real !== null ? (
          <button type="button" onClick={() => onDoc(revertCell(c.doc, cell.key))} aria-label={`Trả về điểm thật ${label}`} title={`Trả về điểm thật ${formatSimScore(cell.real)}`} className={iconBtn}>
            <Undo2 className="h-3.5 w-3.5" />
          </button>
        ) : c.custom ? (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => onDoc(setCustom(c.doc, custom.filter((x) => x.key !== cell.key)))}
            aria-label={`Xóa ${cell.label}`}
            title="Xóa cột điểm"
            className={cn(iconBtn, "hover:text-danger-fg")}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="w-9" />
        )}
      </span>
    );
  };

  return (
    <div ref={boxRef} className="flex h-full min-w-0 flex-col" data-sim-table>
      {/* Đầu môn */}
      <div className="flex flex-wrap items-start gap-3 border-b pb-3">
        <div className="min-w-0 flex-1">
          <p className="font-display text-base font-semibold text-foreground">{c.name}</p>
          <p className="text-xs text-muted-foreground">
            <span className="font-mono">{c.code}</span> · {c.credits} tín chỉ · {KIND_LABEL[c.doc.kind]}
            {c.replaces && <span className="text-warning-fg"> · Cải thiện</span>}
          </p>
        </div>
        <dl className="flex items-center gap-4 text-right">
          <div>
            <dt className="text-xs text-muted-foreground">Hệ 10</dt>
            <dd className="font-mono text-base font-bold text-foreground">{c.passFail ?? (c.score10 === null ? "--" : c.score10.toFixed(1))}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Chữ</dt>
            <dd>{c.letter ? <Badge tone={gradeTone(c.letter)}>{c.letter}</Badge> : <span className="font-mono text-muted-foreground">--</span>}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Hệ 4</dt>
            <dd className="font-mono text-base font-bold text-foreground">{g4 === null ? "--" : g4.toFixed(1)}</dd>
          </div>
        </dl>
      </div>

      {/* Cách nhập: theo điểm thành phần / nhập thẳng điểm tổng kết (tab đang chọn là cách đang tính) */}
      {!c.passFail && (
        <div role="tablist" aria-label="Cách nhập điểm" className="mt-3 inline-flex self-start rounded-lg bg-muted/60 p-0.5">
          {(
            [
              ["components", "Điểm thành phần"],
              ["total", "Điểm tổng kết"],
            ] as const
          ).map(([m, label]) => {
            const active = (m === "total") === c.totalMode;
            return (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => !active && onDoc(setMode(c.doc, m))}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                  active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {c.totalMode ? (
        <div className="mt-4 flex-1 space-y-2">
          <label className="block text-xs font-semibold text-muted-foreground" htmlFor={`total-${c.code}`}>
            Điểm tổng kết (hệ 10)
          </label>
          <div className="flex items-center gap-3">
            <ScoreInput
              value={c.doc.total ?? null}
              label={`Điểm tổng kết ${c.code}`}
              placeholder={c.official || c.score10 === null ? "Ví dụ: 8.5" : c.score10.toFixed(1)}
              className="h-11 w-24 text-base"
              onCommit={(v) => onDoc(setTotal(c.doc, v === 13 ? null : v))}
            />
            {c.doc.total !== undefined && c.doc.total !== null && (
              <Button variant="ghost" size="sm" onClick={() => onDoc(setTotal(c.doc, null))}>
                <Undo2 className="h-3.5 w-3.5" /> Xóa
              </Button>
            )}
          </div>
          {c.official && <p className="text-xs text-muted-foreground">Môn đã có điểm chính thức; nhập điểm khác để thử.</p>}
        </div>
      ) : (
      <>
      {c.cells.some((x) => x.state === "stale") && (
        <p className="mt-3 rounded-lg bg-info/10 px-3 py-2 text-xs text-info-fg">myBK đã có điểm mới, đã dùng điểm mới.</p>
      )}

      {/* Các cột điểm */}
      <div className="mt-3 flex-1 space-y-1.5">
        {c.cells.length > 0 && (
          <div className="grid grid-cols-[minmax(0,1fr)_5rem_auto] gap-2 px-0.5 text-xs font-semibold text-muted-foreground">
            <span>Thành phần{c.custom && " *"}</span>
            <span className="text-right">Trọng số{c.custom && " *"}</span>
            <span className="w-[6.75rem]">Điểm</span>
          </div>
        )}
        {c.cells.map((cell, i) => {
          const isLast = i === c.cells.length - 1;
          return (
            <div key={cell.key} className="grid grid-cols-[minmax(0,1fr)_5rem_auto] items-center gap-2">
              {c.custom ? (
                <select
                  data-comp-label={cell.key}
                  value={custom[i]?.label ?? ""}
                  aria-label="Loại cột điểm"
                  onChange={(e) => onDoc(setCustom(c.doc, custom.map((x, j) => (j === i ? { ...x, label: e.target.value } : x))))}
                  className={cn(fieldCls, "pr-2", !custom[i]?.label && "text-muted-foreground")}
                >
                  <option value="" disabled>
                    Chọn loại cột điểm
                  </option>
                  {[...types, ...(custom[i]?.label && !types.includes(custom[i].label) ? [custom[i].label] : [])].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="truncate px-0.5 text-[13px] text-foreground" title={cell.label}>
                  {cell.label}
                </span>
              )}
              {c.custom ? (
                <WeightInput
                  value={cell.weight}
                  label={`Trọng số ${cell.label}`}
                  onChange={(w) => onDoc(setCustom(c.doc, custom.map((x, j) => (j === i ? { ...x, weight: w } : x))))}
                />
              ) : (
                <span className="text-right font-mono text-[13px] text-muted-foreground">{cell.weight}%</span>
              )}
              {scoreCell(cell, isLast)}
            </div>
          );
        })}

        {c.custom && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={custom.length >= 12}
              onClick={() => addComponent()}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" /> Cột điểm
              <span className="font-normal text-muted-foreground">(hoặc Tab ở ô điểm cuối)</span>
            </button>
            {custom.length > 0 && (
              <span className={cn("font-mono text-xs", weightSum === 100 ? "text-success-fg" : "text-warning-fg")}>Tổng {weightSum}%</span>
            )}
          </div>
        )}
      </div>
      </>
      )}

      {/* Công cụ */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
        {!c.totalMode && !c.official && !c.passFail && !c.complete && c.cells.length > 0 && (
          <span className="inline-flex items-center gap-1">
            <input
              inputMode="decimal"
              value={quick}
              placeholder="Ví dụ: 8"
              aria-label={`Điểm điền cho ô trống ${c.code}`}
              onChange={(e) => setQuick(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && applyQuick()}
              className="h-8 w-20 rounded-lg border bg-background px-2 text-center font-mono text-xs outline-none placeholder:font-sans placeholder:text-muted-foreground/50 focus:border-primary/60"
            />
            <Button variant="ghost" size="sm" onClick={applyQuick}>
              Điền ô trống
            </Button>
          </span>
        )}
        <span className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => onDoc(resetCourse(c.doc))}>
            <RotateCcw className="h-3.5 w-3.5" /> Đặt lại
          </Button>
          <Button variant="ghost" size="sm" className="hover:text-danger-fg" onClick={onRemove}>
            {c.doc.kind === "CURRENT" ? <EyeOff className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
            {c.doc.kind === "CURRENT" ? "Ẩn môn" : "Xóa môn"}
          </Button>
        </span>
      </div>
    </div>
  );
}

/** Nội dung popup nhập điểm một học kỳ: danh sách môn (trái) · chi tiết cột điểm (phải) */
export function SemesterEditor({
  courses,
  hidden,
  componentTypes,
  onDoc,
  onRemove,
  onRestore,
  onAdd,
  canAdd,
}: {
  courses: ResolvedCourse[];
  hidden: SimCourseDoc[];
  /** Danh mục loại cột điểm (LOV, từ DB) */
  componentTypes: string[];
  onDoc: (d: SimCourseDoc) => void;
  onRemove: (d: SimCourseDoc) => void;
  onRestore: (code: string) => void;
  onAdd: () => void;
  canAdd: boolean;
}) {
  // Chọn sẵn môn đầu tiên còn thiếu điểm khi mở; sau đó giữ nguyên lựa chọn (không nhảy khi môn vừa đủ điểm)
  const [selected, setSelected] = useState<string | null>(() => (courses.find((c) => !c.complete) ?? courses[0])?.code ?? null);
  const current = courses.find((c) => c.code === selected) ?? courses[0] ?? null;
  // Môn vừa thêm: chọn luôn
  const prevCodes = useRef(courses.map((c) => c.code));
  useEffect(() => {
    const added = courses.find((c) => !prevCodes.current.includes(c.code));
    if (added) setSelected(added.code);
    prevCodes.current = courses.map((c) => c.code);
  }, [courses]);

  return (
    <div className="grid min-h-[24rem] grid-cols-1 gap-4 md:grid-cols-[17rem_minmax(0,1fr)]">
      {/* Danh sách môn */}
      <div className="flex min-w-0 flex-col gap-2 md:border-r md:pr-4">
        <ul className="max-h-56 space-y-1 overflow-y-auto md:max-h-[55vh]">
          {courses.map((c) => {
            const active = current?.code === c.code;
            return (
              <li key={c.code}>
                <button
                  type="button"
                  onClick={() => setSelected(c.code)}
                  aria-current={active || undefined}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors",
                    active ? "bg-primary/10" : "hover:bg-muted/60"
                  )}
                >
                  <CourseStatusIcon c={c} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[13px] font-medium", active ? "text-primary" : "text-foreground")} title={c.name}>
                      {c.name}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {c.code} · {c.credits} tín chỉ
                    </span>
                  </span>
                  <span className="font-mono text-xs font-semibold text-foreground">{c.score10 === null ? "--" : c.score10.toFixed(1)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <Button variant="secondary" size="sm" onClick={onAdd} disabled={!canAdd}>
          <Plus className="h-4 w-4" /> Thêm môn
        </Button>
        {hidden.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            Đã ẩn:
            {hidden.map((h) => (
              <button
                key={h.code}
                type="button"
                onClick={() => onRestore(h.code)}
                title={`Hiện lại ${h.name}`}
                className="rounded-md border px-1.5 py-0.5 font-mono hover:border-primary/40 hover:text-foreground"
              >
                {h.code}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Chi tiết */}
      <div className="min-w-0">
        {current ? (
          <CourseDetail key={current.code} c={current} types={componentTypes} onDoc={onDoc} onRemove={() => onRemove(current.doc)} />
        ) : (
          <p className="grid h-full place-items-center rounded-xl border border-dashed text-[13px] text-muted-foreground">Chưa có môn</p>
        )}
      </div>
    </div>
  );
}
