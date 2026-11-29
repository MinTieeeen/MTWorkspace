"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarRange, Check, Search, Target, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { gradeTone } from "@/lib/grades";
import { cn } from "@/lib/utils";
import { PURPOSE_LABEL, type SimCourseDoc, type SimPurpose } from "@/lib/analytics/sim-doc";
import type { NormalizedCurriculumBlock } from "@/lib/mybk-curriculum";
import { shortSemester } from "@/components/analytics/stats/trend-chart";
import { NumberField } from "./number-field";

export const PURPOSE_META: Record<SimPurpose, { icon: React.ReactNode; desc: string; tone: "primary" | "success" | "warning" | "neutral" }> = {
  FORECAST: { icon: <CalendarRange />, desc: "Nhập điểm dự kiến, xem GPA kỳ và điểm TBTL sau kỳ", tone: "primary" },
  CPA_TARGET: { icon: <Target />, desc: "Đặt điểm TBTL mục tiêu, xem mỗi môn cần bao nhiêu", tone: "success" },
};

export interface SubjectOption {
  code: string;
  name: string;
  credits: number;
}

function Shell({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  return (
    <Modal open={open} onClose={onClose} size={size} label={title}>
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
        <h2 className="font-display text-base font-semibold text-foreground">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      {footer && <div className="flex justify-end gap-2 border-t px-5 py-3">{footer}</div>}
    </Modal>
  );
}

export interface NewSimValues {
  name: string;
  purpose: SimPurpose;
  targetCpa: number | null;
}

/** Tạo đợt mô phỏng: mục đích → tên → (mục tiêu điểm TBTL). Luôn lấy các môn học kỳ hiện tại. */
export function NewSimDialog({
  open,
  onClose,
  initialPurpose,
  semesterCode,
  subjects,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  initialPurpose: SimPurpose;
  semesterCode: string;
  subjects: SubjectOption[];
  onCreate: (v: NewSimValues) => Promise<void>;
}) {
  const sem = shortSemester(semesterCode);
  const [purpose, setPurpose] = useState<SimPurpose>(initialPurpose);
  const [name, setName] = useState("");
  const [target, setTarget] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPurpose(initialPurpose);
    setName("");
    setTarget(null);
    setError(null);
  }, [open, initialPurpose]);


  const submit = async () => {
    if (!name.trim()) return setError("Nhập tên đợt");
    if (purpose === "CPA_TARGET" && (target === null || target <= 0)) return setError("Nhập điểm TBTL mục tiêu");
    setBusy(true);
    setError(null);
    try {
      await onCreate({ name: name.trim(), purpose, targetCpa: purpose === "CPA_TARGET" ? target : null });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tạo được đợt");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      open={open}
      onClose={onClose}
      title={`${PURPOSE_LABEL[purpose]} · đợt mới`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={submit} loading={busy}>
            Tạo
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-muted-foreground">Tên đợt *</span>
            <input
              value={name}
              maxLength={80}
              required
              placeholder={`Ví dụ: ${PURPOSE_LABEL[purpose]} ${sem}`}
              onChange={(e) => setName(e.target.value)}
              className="h-9 w-full rounded-lg border bg-background px-3 text-sm text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-ring/30"
            />
          </label>
          {purpose === "CPA_TARGET" && (
            <label className="space-y-1">
              <span className="block text-xs font-semibold text-muted-foreground">Điểm TBTL mục tiêu *</span>
              <NumberField label="Điểm TBTL mục tiêu" value={target} min={0} max={4} decimals={2} placeholder="Ví dụ: 3.60" onChange={setTarget} />
            </label>
          )}
        </div>

        {error && <p className="text-[13px] text-danger-fg">{error}</p>}
      </div>
    </Shell>
  );
}

/** Thêm môn vào học kỳ: mọi môn trong CTĐT (môn đã đạt = học lại), hoặc tự nhập môn tự chọn tự do */
export function AddCourseDialog({
  open,
  onClose,
  semesterLabel,
  blocks,
  existing,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  semesterLabel: string;
  blocks: NormalizedCurriculumBlock[];
  existing: Set<string>;
  onAdd: (c: SimCourseDoc) => void;
}) {
  const [tab, setTab] = useState<"ctdt" | "free">("ctdt");
  const [q, setQ] = useState("");
  const [freeName, setFreeName] = useState("");
  const [freeCode, setFreeCode] = useState("");
  const [freeCredits, setFreeCredits] = useState<number | null>(null);
  const [freeError, setFreeError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setQ("");
    setFreeName("");
    setFreeCode("");
    setFreeCredits(null);
    setFreeError(null);
  }, [open]);

  const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
  const query = norm(q.trim());

  // Mọi khối có môn; mỗi môn chỉ xuất hiện một lần (ở khối đầu tiên chứa nó)
  const groups = useMemo(() => {
    const seen = new Set<string>();
    return blocks
      .map((b) => ({
        block: b,
        courses: b.courses.filter((c) => {
          const k = c.subjectCode.toUpperCase();
          if (seen.has(k) || c.credits <= 0) return false;
          seen.add(k);
          return !query || norm(c.subjectCode).includes(query) || norm(c.subjectName).includes(query);
        }),
      }))
      .filter((g) => g.courses.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, query]);

  const addFree = () => {
    const name = freeName.trim();
    if (!name) return setFreeError("Nhập tên môn");
    if (!freeCredits) return setFreeError("Nhập số tín chỉ");
    let code = freeCode.trim().toUpperCase().replace(/\s+/g, "");
    if (code && existing.has(code)) return setFreeError("Môn này đã có trong đợt");
    if (!code) {
      let i = 1;
      while (existing.has(`TCTD${i}`)) i++;
      code = `TCTD${i}`;
    }
    onAdd({ code: code.slice(0, 20), name, credits: freeCredits, kind: "FREE", scores: {} });
    setFreeName("");
    setFreeCode("");
    setFreeCredits(null);
    setFreeError(null);
  };

  const tabBtn = (id: "ctdt" | "free", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className={cn(
        "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
        tab === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
      )}
    >
      {label}
    </button>
  );

  return (
    <Shell open={open} onClose={onClose} title={`Thêm môn · ${semesterLabel}`}>
      <div className="space-y-3">
        <div role="tablist" className="inline-flex rounded-lg bg-muted/60 p-0.5">
          {tabBtn("ctdt", "Chương trình đào tạo")}
          {tabBtn("free", "Tự chọn tự do")}
        </div>

        {tab === "ctdt" ? (
          <>
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Tìm mã hoặc tên môn"
                className="h-9 w-full rounded-lg border bg-background pl-9 pr-3 text-sm text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-ring/30"
              />
            </label>
            {groups.length === 0 ? (
              <p className="rounded-xl border px-3 py-3 text-[13px] text-muted-foreground">Không có môn phù hợp.</p>
            ) : (
              <div className="space-y-3">
                {groups.map(({ block, courses }) => (
                  <section key={block.blockId}>
                    <p className="mb-1.5 flex flex-wrap items-baseline gap-x-2 text-xs font-semibold text-muted-foreground">
                      <span className="text-foreground">{block.blockName}</span>
                      {block.subLabel && <span>{block.subLabel}</span>}
                      <span className="font-mono font-normal">
                        {block.earnedCredits}/{block.requiredCredits} tín chỉ
                      </span>
                    </p>
                    <ul className="divide-y overflow-hidden rounded-xl border">
                      {courses.map((c) => {
                        const code = c.subjectCode.toUpperCase();
                        const added = existing.has(code);
                        const letter = c.letterGrade && c.isPassed ? c.letterGrade : null;
                        return (
                          <li key={code} className="flex items-center gap-3 px-3 py-2">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] text-foreground" title={c.subjectName}>
                                {c.subjectName}
                              </span>
                              <span className="font-mono text-xs text-muted-foreground">
                                {code} · {c.credits} tín chỉ
                              </span>
                            </span>
                            {letter && <Badge tone={gradeTone(letter)}>{letter}</Badge>}
                            {c.inCurrentTimetable && <Badge tone="info">Đang học</Badge>}
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={added}
                              aria-label={`Thêm ${code}`}
                              onClick={() =>
                                onAdd({ code, name: c.subjectName, credits: c.credits, kind: c.isPassed ? "IMPROVE" : "PLANNED", scores: {} })
                              }
                            >
                              {added ? "Đã thêm" : c.isPassed ? "Cải thiện" : "Thêm"}
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-3 rounded-xl border p-4">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-muted-foreground">Tên môn *</span>
              <input
                autoFocus
                value={freeName}
                maxLength={160}
                required
                placeholder="Ví dụ: Nhập môn khởi nghiệp"
                onChange={(e) => setFreeName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addFree()}
                className="h-9 w-full rounded-lg border bg-background px-3 text-sm text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-ring/30"
              />
            </label>
            <div className="flex flex-wrap items-end gap-3">
              <label className="space-y-1">
                <span className="block text-xs font-semibold text-muted-foreground">Mã môn (không bắt buộc)</span>
                <input
                  value={freeCode}
                  maxLength={20}
                  placeholder="Ví dụ: IM1013"
                  onChange={(e) => setFreeCode(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addFree()}
                  className="h-9 w-40 rounded-lg border bg-background px-3 font-mono text-sm uppercase text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-ring/30"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs font-semibold text-muted-foreground">Tín chỉ *</span>
                <NumberField label="Số tín chỉ" value={freeCredits} min={1} max={10} placeholder="Ví dụ: 3" onChange={setFreeCredits} />
              </label>
              <Button onClick={addFree}>Thêm</Button>
            </div>
            {freeError && <p className="text-[13px] text-danger-fg">{freeError}</p>}
          </div>
        )}
      </div>
    </Shell>
  );
}

export { Shell as SimModalShell };

export function ConfirmDialog({
  open,
  onClose,
  title,
  message,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Shell
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                onClose();
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-[13px] text-foreground">{message}</p>
    </Shell>
  );
}
