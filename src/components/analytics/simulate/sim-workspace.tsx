"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, BarChart3, Check, Copy, Loader2, Plus, Table2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/state";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { RawMyBkCourse } from "@/lib/mybk";
import type { CurriculumProgressPayload } from "@/lib/mybk-curriculum";
import { defaultRemainingCredits, estimateGradedCredits, semesterSubjectList, type OfficialSummary } from "@/lib/analytics/stats";
import {
  PURPOSE_LABEL,
  SIM_LIMITS,
  SIM_PURPOSES,
  nextSemesterCode,
  type SimCourseDoc,
  type SimPurpose,
  type SimSemesterDoc,
  type SimSettings,
  type SimulationDoc,
} from "@/lib/analytics/sim-doc";
import { buildSimContext, evaluateChain, goalPlan, resolveCourse, type ResolvedCourse } from "@/lib/analytics/sim-engine";
import { excludeFromBase, preciseCumulative, projectCurriculum } from "@/lib/analytics/sim-ctdt";
import { shortSemester } from "@/components/analytics/stats/trend-chart";
import { CtdtCard } from "./ctdt-card";
import { SemesterPanel } from "./semester-panel";
import { SemesterEditor } from "./semester-editor";
import { AddCourseDialog, ConfirmDialog, NewSimDialog, PURPOSE_META, SimModalShell, type NewSimValues, type SubjectOption } from "./sim-dialogs";
import { SimGoalCard, SimResultCard } from "./sim-result";
import { useSimulations, type SaveState } from "./use-simulations";

/** Gộp môn TKB chưa có trong học kỳ hiện tại (môn đã nằm ở học kỳ khác của đợt thì bỏ qua) */
function mergeSubjects(sem: SimSemesterDoc, subjects: SubjectOption[], elsewhere: Set<string>): SimCourseDoc[] {
  const have = new Set(sem.courses.map((d) => d.code.toUpperCase()));
  const extra = subjects
    .filter((s) => !have.has(s.code.toUpperCase()) && !elsewhere.has(s.code.toUpperCase()))
    .map((s) => ({ code: s.code.toUpperCase(), name: s.name, credits: s.credits, kind: "CURRENT" as const, scores: {} }));
  return [...sem.courses.filter((d) => d.kind === "CURRENT"), ...extra, ...sem.courses.filter((d) => d.kind !== "CURRENT")];
}

function SaveBadge({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state === "saving")
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang lưu
      </span>
    );
  if (state === "saved")
    return (
      <span className="inline-flex items-center gap-1 text-xs text-success-fg">
        <Check className="h-3.5 w-3.5" /> Đã lưu
      </span>
    );
  if (state === "error")
    return (
      <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 text-xs font-semibold text-danger-fg hover:underline">
        <AlertCircle className="h-3.5 w-3.5" /> Lỗi lưu · thử lại
      </button>
    );
  return null;
}

function InlineName({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      value={draft}
      maxLength={80}
      aria-label="Tên đợt"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => (draft.trim() ? draft.trim() !== value && onChange(draft.trim()) : setDraft(value))}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className="w-full min-w-0 rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 font-display text-lg font-bold text-foreground outline-none hover:border-border focus:border-primary/60"
    />
  );
}

function NoteField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const [draft, setDraft] = useState(value ?? "");
  useEffect(() => setDraft(value ?? ""), [value]);
  return (
    <textarea
      value={draft}
      rows={1}
      maxLength={1000}
      placeholder="Ghi chú"
      aria-label="Ghi chú"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft.trim() !== (value ?? "") && onChange(draft.trim() || null)}
      className="w-full resize-none rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-[13px] text-muted-foreground outline-none placeholder:text-muted-foreground/60 hover:border-border focus:border-primary/60 focus:text-foreground"
    />
  );
}

interface SemView {
  code: string;
  isCurrent: boolean;
  all: SimCourseDoc[];
  courses: ResolvedCourse[];
  hidden: SimCourseDoc[];
}

/** Tab Mô phỏng: nhiều đợt mô phỏng lưu DB, mỗi đợt gồm một hoặc nhiều học kỳ */
export function SimulationWorkspace({
  courses,
  summary,
  curriculum,
  curriculumLoading,
  totalRequired,
}: {
  courses: RawMyBkCourse[];
  summary: OfficialSummary | null;
  curriculum: CurriculumProgressPayload | null;
  curriculumLoading: boolean;
  totalRequired: number | null;
}) {
  const sims = useSimulations();
  const [dialog, setDialog] = useState<{ purpose: SimPurpose } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "sim" } | { kind: "sem"; code: string } | null>(null);

  const currentCode = curriculum?.currentSemesterCode ?? "";

  // Danh mục loại cột điểm (LOV) lưu trong DB
  const [componentTypes, setComponentTypes] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    fetch("/api/analytics/component-types", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items?: string[] }) => alive && setComponentTypes(d.items ?? []))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const blocks = useMemo(() => curriculum?.blocks ?? [], [curriculum]);

  // Môn TKB học kỳ hiện tại (gồm cả môn đã có điểm)
  const subjects = useMemo<SubjectOption[]>(() => {
    const d = curriculum;
    if (!d?.currentSemesterCode) return [];
    return semesterSubjectList(courses, {
      semesterCode: d.currentSemesterCode,
      codes: (d.currentSemesterSubjects ?? []).length
        ? d.currentSemesterSubjects.map((x) => x.code)
        : [...(d.inProgressCourseCodes ?? []), ...(d.retakeCourseCodes ?? [])],
      catalog: [
        ...(d.currentSemesterSubjects ?? []).map((x) => ({ subjectCode: x.code, subjectName: x.name, credits: x.credits })),
        ...(d.blocks ?? []).flatMap((b) => b.courses),
      ],
    });
  }, [courses, curriculum]);

  const doc = sims.doc;
  const settings: SimSettings = doc?.settings ?? { targetScale: 4 };

  /** Danh sách môn thật sự của từng học kỳ (đã gộp TKB cho học kỳ hiện tại) */
  const effectiveSemesters = useMemo<SimSemesterDoc[]>(() => {
    if (!doc) return [];
    return doc.semesters.map((sem) => {
      if (sem.code !== currentCode) return sem;
      const elsewhere = new Set(doc.semesters.filter((x) => x.code !== sem.code).flatMap((x) => x.courses.map((c) => c.code.toUpperCase())));
      return { ...sem, courses: mergeSubjects(sem, subjects, elsewhere) };
    });
  }, [doc, currentCode, subjects]);

  const rawViews = useMemo<SemView[]>(
    () =>
      effectiveSemesters.map((sem) => {
        const ctx = buildSimContext(courses, sem.code);
        const visible = sem.courses.filter((c) => !c.removed).map((c) => resolveCourse(c, ctx));
        return { code: sem.code, isCurrent: sem.code === currentCode, all: sem.courses, courses: visible, hidden: sem.courses.filter((c) => c.removed) };
      }),
    [effectiveSemesters, courses, currentCode]
  );
  // CTĐT (chỉ đợt mục tiêu): phân bổ môn vào khối, môn dư không tính điểm TBTL
  const isTargetDoc = doc?.purpose === "CPA_TARGET";
  const ctdt = useMemo(
    () =>
      blocks.length && isTargetDoc
        ? projectCurriculum(
            blocks,
            rawViews.flatMap((s) => s.courses),
            settings.transferOverflow !== false,
            settings.electiveSelections,
            settings.electiveExcess
          )
        : null,
    [blocks, rawViews, isTargetDoc, settings.transferOverflow, settings.electiveSelections, settings.electiveExcess]
  );
  const excludedSim = useMemo(
    () => new Set((ctdt?.excluded ?? []).filter((c) => c.source === "sim").map((c) => c.code)),
    [ctdt]
  );
  const semViews = useMemo<SemView[]>(
    () =>
      excludedSim.size === 0
        ? rawViews
        : rawViews.map((v) => ({ ...v, courses: v.courses.map((c) => (excludedSim.has(c.code.toUpperCase()) ? { ...c, excluded: true } : c)) })),
    [rawViews, excludedSim]
  );
  const allResolved = useMemo(() => semViews.flatMap((s) => s.courses), [semViews]);
  const existingCodes = useMemo(() => new Set(effectiveSemesters.flatMap((s) => s.courses.map((c) => c.code.toUpperCase()))), [effectiveSemesters]);

  // Điểm TBTL đủ chữ số thập phân (tính lại từ CTĐT, chỉ dùng khi khớp số chính thức)
  const precise = useMemo(() => (summary && blocks.length ? preciseCumulative(blocks, summary) : null), [summary, blocks]);
  const gradedDefault = precise?.graded ?? (summary ? estimateGradedCredits(summary.accumulated, courses) : 0);
  const simCredits = allResolved.reduce((a, c) => a + c.credits, 0);
  const remainingDefault = defaultRemainingCredits(
    totalRequired !== null && summary ? Math.max(0, totalRequired - summary.accumulated) : null,
    simCredits
  );
  const base = summary
    ? excludeFromBase(
        {
          cpa4: precise?.cpa4 ?? summary.cpa4,
          cpa10: precise?.cpa10 ?? summary.cpa10,
          graded: settings.gradedCredits ?? gradedDefault,
        },
        ctdt?.excluded ?? []
      )
    : null;
  const chain = useMemo(
    () => (base ? evaluateChain(semViews.map((s) => ({ code: s.code, courses: s.courses })), base) : null),
    [semViews, base?.cpa4, base?.cpa10, base?.graded] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const scale = settings.targetScale === 10 && base?.cpa10 === null ? 4 : settings.targetScale;
  const plan = useMemo(() => {
    if (!base || !chain || !settings.targetCpa) return null;
    if (scale === 10 && base.cpa10 === null) return null;
    return goalPlan({
      courses: allResolved,
      base,
      target: settings.targetCpa,
      scale,
      remainingTotal: settings.remainingCredits ?? remainingDefault,
      evaluation: chain.final,
    });
  }, [allResolved, base?.cpa4, base?.cpa10, base?.graded, chain, settings.targetCpa, settings.remainingCredits, scale, remainingDefault]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Sửa đợt
  const patchDoc = (fn: (d: SimulationDoc) => SimulationDoc) => sims.update(fn);
  /** Sửa danh sách môn của một học kỳ (trên bản đã gộp TKB) */
  const withSemester = (code: string, fn: (list: SimCourseDoc[]) => SimCourseDoc[]) =>
    patchDoc((d) => ({
      ...d,
      semesters: d.semesters.map((sem) => {
        if (sem.code !== code) return sem;
        const elsewhere = new Set(d.semesters.filter((x) => x.code !== code).flatMap((x) => x.courses.map((c) => c.code.toUpperCase())));
        const list = code === currentCode ? mergeSubjects(sem, subjects, elsewhere) : sem.courses;
        return { ...sem, courses: fn(list) };
      }),
    }));
  const putCourse = (code: string, next: SimCourseDoc) =>
    withSemester(code, (list) => list.map((c) => (c.code.toUpperCase() === next.code.toUpperCase() ? next : c)));
  const removeCourse = (code: string, c: SimCourseDoc) =>
    withSemester(code, (list) => (c.kind === "CURRENT" ? list.map((x) => (x.code === c.code ? { ...x, removed: true } : x)) : list.filter((x) => x.code !== c.code)));
  const restoreCourse = (code: string, courseCode: string) =>
    withSemester(code, (list) => list.map((x) => (x.code === courseCode ? { ...x, removed: false } : x)));
  const setSettings = (patch: Partial<SimSettings>) => patchDoc((d) => ({ ...d, settings: { ...d.settings, ...patch } }));

  const addSemester = () => {
    if (!doc) return;
    const last = doc.semesters[doc.semesters.length - 1]?.code ?? currentCode;
    const code = nextSemesterCode(last);
    patchDoc((d) => ({ ...d, semesters: [...d.semesters, { code, courses: [] }] }));
    setEditing(code);
  };
  const deleteSemester = (code: string) => patchDoc((d) => ({ ...d, semesters: d.semesters.filter((s) => s.code !== code) }));

  const create = async (v: NewSimValues) => {
    await sims.create({
      name: v.name,
      purpose: v.purpose,
      note: null,
      semesters: [{ code: currentCode, courses: [] }],
      settings: { targetScale: 4, targetCpa: v.targetCpa, transferOverflow: true },
    });
  };

  const openEditor = (code: string) => setEditing(code);

  // ---------- Trạng thái chung
  if (!summary) return <EmptyState icon={<BarChart3 />} title="Chưa có điểm TBTL" />;
  if (sims.listError) return <ErrorState message={sims.listError} onRetry={() => void sims.reloadList()} />;
  if (sims.list === null || (curriculumLoading && !curriculum)) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (!currentCode) return <EmptyState icon={<Table2 />} title="Chưa có thông tin học kỳ hiện tại" />;

  const newDialog = dialog && (
    <NewSimDialog open onClose={() => setDialog(null)} initialPurpose={dialog.purpose} semesterCode={currentCode} subjects={subjects} onCreate={create} />
  );

  if (sims.list.length === 0) {
    return (
      <div className="space-y-4">
        <Card>
          <CardHeader icon={<Plus />} title="Tạo đợt mô phỏng" />
          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
            {SIM_PURPOSES.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setDialog({ purpose: p })}
                className="flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors hover:border-primary/50 hover:bg-primary/5"
              >
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary [&>svg]:h-[18px] [&>svg]:w-[18px]">
                  {PURPOSE_META[p].icon}
                </span>
                <span className="text-sm font-semibold text-foreground">{PURPOSE_LABEL[p]}</span>
                <span className="text-xs text-muted-foreground">{PURPOSE_META[p].desc}</span>
              </button>
            ))}
          </div>
        </Card>
        {newDialog}
      </div>
    );
  }

  const editView = editing ? semViews.find((s) => s.code === editing) ?? null : null;
  const isTarget = doc?.purpose === "CPA_TARGET";
  const forecastView = semViews[0] ?? null;
  const lastCode = semViews[semViews.length - 1]?.code;

  return (
    <div className="space-y-4">
      {/* Thanh đợt mô phỏng */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {sims.list.map((s) => {
          const active = s.id === sims.activeId;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => void sims.select(s.id)}
              aria-pressed={active}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors",
                active ? "border-primary bg-primary/10" : "bg-card hover:border-primary/40"
              )}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-primary/10 text-primary [&>svg]:h-3.5 [&>svg]:w-3.5">
                {PURPOSE_META[s.purpose].icon}
              </span>
              <span className="max-w-[12rem]">
                <span className={cn("block truncate text-[13px] font-semibold", active ? "text-primary" : "text-foreground")}>{s.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {s.semesterCount} học kỳ · {s.courseCount} môn
                </span>
              </span>
            </button>
          );
        })}
        {/* Tạo đợt mới: chọn mục đích ngay tại nút, popup không hỏi lại */}
        {SIM_PURPOSES.map((p) => (
          <Button key={p} variant="secondary" size="sm" className="h-[46px] shrink-0 rounded-xl" onClick={() => setDialog({ purpose: p })}>
            <Plus className="h-4 w-4" /> {PURPOSE_LABEL[p]}
          </Button>
        ))}
      </div>

      {sims.docLoading && !doc ? (
        <Skeleton className="h-64 w-full" />
      ) : !doc ? (
        <EmptyState icon={<Table2 />} title="Chọn một đợt mô phỏng" />
      ) : (
        <>
          {/* Đầu đợt */}
          <Card className="hover:border-border">
            <div className="flex flex-wrap items-start gap-3 p-4">
              <div className="min-w-0 flex-1 basis-64">
                <InlineName value={doc.name} onChange={(name) => patchDoc((d) => ({ ...d, name }))} />
                <NoteField value={doc.note} onChange={(note) => patchDoc((d) => ({ ...d, note }))} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SaveBadge state={sims.saveState} onRetry={() => void sims.retrySave()} />
                <Badge tone={doc.purpose === "CPA_TARGET" ? "success" : "primary"}>{PURPOSE_LABEL[doc.purpose]}</Badge>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Nhân bản đợt"
                  title="Nhân bản"
                  onClick={() => void sims.duplicate(doc.id).catch((e: Error) => toast.error(e.message))}
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-danger-fg" aria-label="Xóa đợt" title="Xóa" onClick={() => setConfirm({ kind: "sim" })}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </Card>

          {isTarget ? (
            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
              {/* Các học kỳ của kế hoạch */}
              <div className="min-w-0 space-y-4 xl:col-span-8">
                {chain &&
                  semViews.map((s, i) => (
                    <SemesterPanel
                      key={s.code}
                      code={s.code}
                      isCurrent={s.isCurrent}
                      courses={s.courses}
                      evaluation={chain.semesters[i]}
                      onEdit={() => openEditor(s.code)}
                      onDelete={semViews.length > 1 ? () => setConfirm({ kind: "sem", code: s.code }) : undefined}
                    />
                  ))}
                <Button variant="secondary" className="w-full" onClick={addSemester} disabled={doc.semesters.length >= SIM_LIMITS.semesters}>
                  <Plus className="h-4 w-4" /> Thêm học kỳ {lastCode ? shortSemester(nextSemesterCode(lastCode)) : ""}
                </Button>
              </div>
              <div className="min-w-0 space-y-4 xl:col-span-4">
                {chain && base && <SimResultCard evaluation={chain.final} base={base} title={`Sau ${lastCode ? shortSemester(lastCode) : "đợt"}`} />}
                <SimGoalCard
                  plan={plan}
                  courses={allResolved}
                  settings={{ ...settings, targetScale: scale }}
                  onSettings={setSettings}
                  gradedDefault={gradedDefault}
                  remainingDefault={remainingDefault}
                  onScale={(s) => setSettings({ targetScale: s, targetCpa: null })}
                />
                {ctdt && (
                  <CtdtCard
                    data={ctdt}
                    transfer={settings.transferOverflow !== false}
                    onTransfer={(v) => setSettings({ transferOverflow: v })}
                    excessCodes={settings.electiveExcess ?? []}
                    onSelect={(blockId, codes, excess) => {
                      const next = { ...(settings.electiveSelections ?? {}) };
                      if (codes === null) delete next[String(blockId)];
                      else next[String(blockId)] = codes;
                      setSettings({ electiveSelections: next, electiveExcess: excess });
                    }}
                  />
                )}
              </div>
            </div>
          ) : (
            /* Dự báo học kỳ: chỉ học kỳ hiện tại + kết quả */
            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
              <div className="min-w-0 xl:col-span-8">
                {chain && forecastView && (
                  <SemesterPanel
                    code={forecastView.code}
                    isCurrent={forecastView.isCurrent}
                    courses={forecastView.courses}
                    evaluation={chain.semesters[0]}
                    onEdit={() => openEditor(forecastView.code)}
                  />
                )}
              </div>
              <div className="min-w-0 xl:col-span-4">
                {chain && base && <SimResultCard evaluation={chain.semesters[0] ?? chain.final} base={base} title={`Dự báo ${forecastView ? shortSemester(forecastView.code) : ""}`} />}
              </div>
            </div>
          )}

          {/* Popup nhập điểm của một học kỳ */}
          <SimModalShell
            open={Boolean(editView)}
            onClose={() => setEditing(null)}
            title={editView ? `Nhập điểm · ${shortSemester(editView.code)}` : "Nhập điểm"}
            size="xl"
            footer={
              <Button onClick={() => setEditing(null)}>
                <Check className="h-4 w-4" /> Xong
              </Button>
            }
          >
            {editView && (
              <SemesterEditor
                courses={editView.courses}
                hidden={editView.hidden}
                componentTypes={componentTypes}
                onDoc={(next) => putCourse(editView.code, next)}
                onRemove={(c) => removeCourse(editView.code, c)}
                onRestore={(code) => restoreCourse(editView.code, code)}
                onAdd={() => setAdding(editView.code)}
                canAdd={editView.all.length < SIM_LIMITS.courses}
              />
            )}
          </SimModalShell>

          <AddCourseDialog
            open={adding !== null}
            onClose={() => setAdding(null)}
            semesterLabel={adding ? shortSemester(adding) : ""}
            blocks={blocks}
            existing={existingCodes}
            onAdd={(c) => {
              if (!adding) return;
              withSemester(adding, (list) => [...list, c]);
              toast.success(`Đã thêm ${c.code}`);
            }}
          />
          <ConfirmDialog
            open={confirm !== null}
            onClose={() => setConfirm(null)}
            title={confirm?.kind === "sem" ? "Xóa học kỳ" : "Xóa đợt mô phỏng"}
            message={
              confirm?.kind === "sem" ? `Xóa ${shortSemester(confirm.code)} và các môn trong đó?` : `Xóa "${doc.name}"? Không thể hoàn tác.`
            }
            confirmLabel="Xóa"
            onConfirm={async () => {
              if (confirm?.kind === "sem") return deleteSemester(confirm.code);
              try {
                await sims.remove(doc.id);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Không xóa được");
              }
            }}
          />
        </>
      )}
      {newDialog}
    </div>
  );
}
