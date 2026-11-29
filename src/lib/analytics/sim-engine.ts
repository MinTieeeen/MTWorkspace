// Lõi mô phỏng theo đợt (thuần): ghép điểm thật myBK với phần người dùng nhập,
// tính kết quả học kỳ / điểm TBTL sau kỳ, khoảng có thể đạt và kế hoạch mục tiêu.

import type { RawMyBkCourse } from "@/lib/mybk";
import {
  LETTER_SCALE,
  SPECIAL_SCORE,
  isGradedLetter,
  letterToGpa4Num,
  minScoreForLetter,
  roundScore,
  scoreToLetter,
  type LetterGrade,
} from "@/lib/grade-scale";
import {
  computeCourseScore,
  cpaTargetPlan,
  letterMixFor,
  projectSemester,
  requiredForScore,
  type CpaTargetResult,
  type RequiredResult,
  type Scale,
  type SemesterProjection,
} from "./simulate";
import type { SimCourseDoc } from "./sim-doc";

// =============================================================================================
// Ngữ cảnh myBK của học kỳ
// =============================================================================================

export interface PrevAttempt {
  semester: string;
  letter: LetterGrade;
  credits: number;
  score10: number | null;
  gpa4: number;
}

export interface SimContext {
  semesterCode: string;
  /** Dòng bảng điểm của học kỳ mô phỏng, theo mã môn (in hoa) */
  rows: Map<string, RawMyBkCourse>;
  /** Lần học gần nhất có điểm chữ thang 4 ở các học kỳ trước, theo mã môn */
  prev: Map<string, PrevAttempt>;
}

export function buildSimContext(courses: RawMyBkCourse[], semesterCode: string): SimContext {
  const sem = String(semesterCode);
  const rows = new Map<string, RawMyBkCourse>();
  const prev = new Map<string, PrevAttempt>();
  for (const c of courses) {
    const code = c.maMonHoc.toUpperCase();
    const s = String(c.maHocKy);
    if (s === sem) {
      rows.set(code, c);
      continue;
    }
    if (s > sem) continue;
    const letter = (c.diemChu ?? "").trim().toUpperCase();
    if (!isGradedLetter(letter)) continue;
    const old = prev.get(code);
    if (old && old.semester > s) continue;
    prev.set(code, {
      semester: s,
      letter,
      credits: c.soTinChi || 0,
      score10: c.diemSo !== null && c.diemSo <= 10 ? c.diemSo : null,
      gpa4: letterToGpa4Num(letter) ?? 0,
    });
  }
  return { semesterCode: sem, rows, prev };
}

// =============================================================================================
// Một môn
// =============================================================================================

export type CellState =
  /** Điểm thật myBK, đang khóa */
  | "real"
  /** Người dùng sửa điểm thật */
  | "override"
  /** Người dùng nhập ô chưa có điểm thật */
  | "input"
  /** Chưa có điểm */
  | "empty"
  /** myBK đã có điểm mới khác lúc người dùng sửa: dùng điểm mới */
  | "stale";

export interface SimCell {
  key: string;
  label: string;
  weight: number;
  /** Điểm thật myBK (null = chưa có) */
  real: number | null;
  /** Điểm dùng để tính */
  value: number | null;
  state: CellState;
}

export interface ResolvedCourse {
  doc: SimCourseDoc;
  code: string;
  name: string;
  credits: number;
  cells: SimCell[];
  /** Thành phần là tự khai báo (môn không có thành phần trên myBK) */
  custom: boolean;
  /** Đã có điểm tổng kết chính thức trên myBK và không bị sửa */
  official: boolean;
  /** Điểm chữ đặc biệt (MT/DT/RT…): không tính vào GPA */
  passFail: string | null;
  score10: number | null;
  letter: LetterGrade | null;
  gpa4: number | null;
  complete: boolean;
  filled: number;
  total: number;
  /** Lần học cũ bị thay (học lại / cải thiện) */
  replaces: PrevAttempt | null;
  /** Đang nhập thẳng điểm tổng kết */
  totalMode: boolean;
  /** Môn dư của khối tự chọn, không được tính (bỏ khỏi điểm TBTL) */
  excluded?: boolean;
  /** Mục tiêu điểm tổng (hệ 10) của môn, nếu có */
  targetScore: number | null;
  /** Điểm cần cho các ô trống để đạt mục tiêu */
  required: RequiredResult | null;
}

const realOf = (s: number | null | undefined): number | null =>
  s === null || s === undefined || Number.isNaN(s) ? null : s;

export function courseTargetScore(doc: SimCourseDoc): number | null {
  if (doc.targetLetter) return minScoreForLetter(doc.targetLetter);
  return doc.targetScore ?? null;
}

export function resolveCourse(doc: SimCourseDoc, ctx: SimContext): ResolvedCourse {
  const row = ctx.rows.get(doc.code.toUpperCase());
  const mybk = row?.componentScores ?? [];
  const custom = mybk.length === 0;

  let cells: SimCell[];
  if (!custom) {
    cells = mybk.map((c) => {
      const real = realOf(c.score);
      const u = doc.scores[c.key];
      const active = Boolean(u) && (real === null || real === u!.base);
      const value = active ? u!.v : real;
      const state: CellState =
        real === null ? (value === null ? "empty" : "input") : active ? "override" : u ? "stale" : "real";
      return { key: c.key, label: c.label, weight: c.weight, real, value, state };
    });
  } else {
    cells = (doc.custom ?? []).map((c) => {
      const v = doc.scores[c.key]?.v ?? null;
      return { key: c.key, label: c.label || "Chưa đặt tên", weight: c.weight, real: null, value: v, state: v === null ? "empty" : "input" };
    });
  }

  const letterRaw = (row?.diemChu ?? "").trim().toUpperCase();
  const overridden = cells.some((c) => c.state === "override");
  const hasOfficial = isGradedLetter(letterRaw) && row?.diemSo !== null && row?.diemSo !== undefined && row.diemSo <= 10;
  const passFail = letterRaw && !isGradedLetter(letterRaw) ? letterRaw : null;

  const comp = computeCourseScore(cells.map((c) => ({ key: c.key, weight: c.weight, score: c.value })));
  // Nhập thẳng điểm tổng kết: giá trị nhập thay điểm chính thức / điểm tính từ thành phần
  const totalMode = doc.mode === "total";
  const typedTotal = totalMode && doc.total !== null && doc.total !== undefined ? roundScore(doc.total) : null;
  const official = hasOfficial && !overridden && typedTotal === null;
  const score10 = official
    ? (row!.diemSo as number)
    : passFail
      ? null
      : totalMode
        ? typedTotal
        : comp.score;
  const letter: LetterGrade | null = official ? (letterRaw as LetterGrade) : score10 === null ? null : scoreToLetter(score10);
  const active = cells.filter((c) => c.weight > 0);
  const filled = active.filter((c) => c.value !== null).length;

  const target = courseTargetScore(doc);
  const required =
    target !== null && !official && !passFail && !totalMode && filled < active.length
      ? requiredForScore(
          cells.map((c) => ({ key: c.key, weight: c.weight, score: c.value })),
          target
        )
      : null;

  return {
    doc,
    code: doc.code,
    name: doc.name,
    credits: row?.soTinChi || doc.credits,
    cells,
    custom,
    official,
    passFail,
    score10,
    letter,
    gpa4: letter ? letterToGpa4Num(letter) : null,
    complete: official || Boolean(passFail) || score10 !== null,
    filled: totalMode ? (score10 !== null ? 1 : 0) : official ? active.length : filled,
    total: totalMode ? 1 : active.length,
    totalMode,
    replaces: ctx.prev.get(doc.code.toUpperCase()) ?? null,
    targetScore: target,
    required,
  };
}

/** Điểm của môn nếu mọi ô còn trống cùng nhận `v` */
export function scoreIfEmptyFilled(c: ResolvedCourse, v: number): number | null {
  if (c.complete) return c.score10;
  if (c.totalMode) return v;
  const r = computeCourseScore(c.cells.map((x) => ({ key: x.key, weight: x.weight, score: x.value ?? v })));
  return r.score;
}

// =============================================================================================
// Cả đợt
// =============================================================================================

export interface SimBase {
  cpa4: number;
  cpa10: number | null;
  /** Tín chỉ đang tính điểm TBTL */
  graded: number;
}

/** Môn được tính vào GPA (có tín chỉ, không phải điểm đặc biệt) */
const countable = (c: ResolvedCourse) => c.credits > 0 && !c.passFail && !c.excluded;

const project = (base: SimBase, list: { c: ResolvedCourse; score10: number | null }[]) =>
  projectSemester({
    baseCpa4: base.cpa4,
    baseCpa10: base.cpa10,
    gradedCredits: base.graded,
    courses: list.map(({ c, score10 }) => ({
      credits: c.credits,
      score10,
      replaces: c.replaces ? { credits: c.replaces.credits, score10: c.replaces.score10, gpa4: c.replaces.gpa4 } : null,
    })),
  });

export interface SimEvaluation {
  /** Theo các môn đã đủ điểm */
  projection: SemesterProjection;
  /** Các ô trống = 0 / = 10 (mọi môn đều được tính) */
  low: SemesterProjection;
  high: SemesterProjection;
  completeCount: number;
  courseCount: number;
  openCredits: number;
  totalCredits: number;
}

export function evaluateSim(courses: ResolvedCourse[], base: SimBase): SimEvaluation {
  const list = courses.filter(countable);
  const projection = project(base, list.map((c) => ({ c, score10: c.score10 })));
  const low = project(base, list.map((c) => ({ c, score10: scoreIfEmptyFilled(c, 0) })));
  const high = project(base, list.map((c) => ({ c, score10: scoreIfEmptyFilled(c, 10) })));
  return {
    projection,
    low,
    high,
    completeCount: courses.filter((c) => c.complete).length,
    courseCount: courses.length,
    openCredits: list.filter((c) => !c.complete).reduce((a, c) => a + c.credits, 0),
    totalCredits: list.reduce((a, c) => a + c.credits, 0),
  };
}

/** Gốc cho học kỳ sau = kết quả học kỳ trước */
const nextBase = (p: SemesterProjection): SimBase => ({ cpa4: p.cpa4, cpa10: p.cpa10, graded: p.gradedAfter });

export interface SemesterEvaluation extends SimEvaluation {
  code: string;
  /** Gốc trước học kỳ này */
  before: SimBase;
}

export interface ChainEvaluation {
  semesters: SemesterEvaluation[];
  /** Sau học kỳ cuối của đợt */
  final: SimEvaluation;
}

/**
 * Nhiều học kỳ nối tiếp: điểm TBTL sau kỳ trước là gốc của kỳ sau.
 * Khoảng thấp nhất / cao nhất cũng nối tiếp (mọi ô trống của mọi kỳ = 0 / = 10).
 */
export function evaluateChain(semesters: { code: string; courses: ResolvedCourse[] }[], base: SimBase): ChainEvaluation {
  let b = base;
  let bLow = base;
  let bHigh = base;
  const out: SemesterEvaluation[] = [];
  for (const s of semesters) {
    const mid = evaluateSim(s.courses, b);
    const low = evaluateSim(s.courses, bLow).low;
    const high = evaluateSim(s.courses, bHigh).high;
    out.push({ ...mid, low, high, code: s.code, before: b });
    b = nextBase(mid.projection);
    bLow = nextBase(low);
    bHigh = nextBase(high);
  }
  const all = semesters.flatMap((s) => s.courses);
  const last = out[out.length - 1];
  const final: SimEvaluation = last
    ? {
        projection: last.projection,
        low: last.low,
        high: last.high,
        completeCount: out.reduce((a, x) => a + x.completeCount, 0),
        courseCount: out.reduce((a, x) => a + x.courseCount, 0),
        openCredits: out.reduce((a, x) => a + x.openCredits, 0),
        totalCredits: out.reduce((a, x) => a + x.totalCredits, 0),
      }
    : evaluateSim(all, base);
  return { semesters: out, final };
}

// =============================================================================================
// Mục tiêu
// =============================================================================================

export interface SemesterGoal {
  status: "ok" | "guaranteed" | "impossible" | "none";
  /** TB cần đạt (theo thang) trên các môn chưa đủ điểm */
  requiredAverage: number | null;
  /** Mỗi môn chưa đủ điểm cần đạt: điểm chữ (hệ 4) hoặc điểm số (hệ 10) */
  perCourse: { code: string; letter: LetterGrade | null; score: number | null; feasible: boolean }[];
  /** điểm TBTL sau kỳ cao nhất có thể (mọi ô trống = 10) */
  maxAfter: number | null;
}

export interface GoalPlan {
  semester: SemesterGoal;
  /** Đến tốt nghiệp: TB cần trên toàn bộ tín chỉ còn lại (gồm phần chưa có điểm kỳ này) */
  graduation: (CpaTargetResult & { remaining: number; mix: { letter: LetterGrade; credits: number }[] | null }) | null;
}

const ceil = (x: number, d: number) => Math.ceil(Number((x * 10 ** d).toFixed(6))) / 10 ** d;

/** Bậc điểm chữ thấp nhất có hệ 4 ≥ `avg4` (A+ và A cùng 4.0 ⇒ dùng A) */
function minLetterForGpa4(avg4: number): LetterGrade | null {
  const levels = LETTER_SCALE.filter((l) => l.letter !== "A+").slice().reverse(); // F → A
  return levels.find((l) => l.gpa4 >= avg4 - 1e-9)?.letter ?? null;
}

export function goalPlan(input: {
  courses: ResolvedCourse[];
  base: SimBase;
  target: number;
  scale: Scale;
  /** Tín chỉ còn lại đến tốt nghiệp, gồm cả các môn kỳ này */
  remainingTotal: number;
  evaluation: SimEvaluation;
}): GoalPlan {
  const { courses, base, target, scale } = input;
  const list = courses.filter(countable);
  const done = list.filter((c) => c.complete);
  const open = list.filter((c) => !c.complete);

  // Gốc sau các môn đã đủ điểm; bỏ luôn lần học cũ của các môn còn mở (sẽ bị thay)
  const fixed = project(base, done.map((c) => ({ c, score10: c.score10 })));
  const cur = scale === 4 ? fixed.cpa4 : fixed.cpa10;
  let sum = cur === null ? null : cur * fixed.gradedAfter;
  let n = fixed.gradedAfter;
  for (const c of open) {
    if (!c.replaces || c.replaces.credits <= 0) continue;
    const old = scale === 4 ? c.replaces.gpa4 : c.replaces.score10;
    if (sum !== null) sum = old === null ? null : sum - old * c.replaces.credits;
    n -= c.replaces.credits;
  }
  const R = open.reduce((a, c) => a + c.credits, 0);

  let semester: SemesterGoal;
  const maxAfterProj = input.evaluation.high;
  const maxAfter = scale === 4 ? maxAfterProj.cpa4 : maxAfterProj.cpa10;
  if (R <= 0 || sum === null) {
    semester = { status: "none", requiredAverage: null, perCourse: [], maxAfter };
  } else {
    // Tổng điểm (× tín chỉ) còn thiếu từ các môn chưa đủ điểm
    let need = target * (n + R) - sum;
    const req = need / R;
    // Trần mỗi môn (mọi ô trống = 10), theo thang đang xét
    const capOf = (c: ResolvedCourse) => {
      const best = scoreIfEmptyFilled(c, 10);
      if (best === null) return 0;
      return scale === 4 ? letterToGpa4Num(scoreToLetter(best)) ?? 0 : best;
    };
    // Chia phần thiếu: môn có trần thấp hơn mức chung phải đạt tối đa, phần còn lại chia đều cho các môn khác
    let pool = open.map((c) => ({ c, cap: capOf(c) }));
    const capped = new Map<string, number>();
    for (;;) {
      const cr = pool.reduce((a, x) => a + x.c.credits, 0);
      if (cr <= 0) break;
      const avg = need / cr;
      const low = pool.filter((x) => x.cap < avg - 1e-9);
      if (low.length === 0) break;
      for (const x of low) {
        capped.set(x.c.code, x.cap);
        need -= x.cap * x.c.credits;
      }
      pool = pool.filter((x) => !capped.has(x.c.code));
    }
    const poolCr = pool.reduce((a, x) => a + x.c.credits, 0);
    const avg = poolCr > 0 ? need / poolCr : need > 1e-9 ? Infinity : 0;
    const impossible = (poolCr <= 0 && need > 1e-9) || avg > scale + 1e-9 || (maxAfter !== null && target > maxAfter + 1e-9);

    const perCourse = open.map((c) => {
      const cap = capped.get(c.code);
      const v = Math.max(0, cap ?? avg);
      if (scale === 4) {
        const letter = cap !== undefined ? scoreToLetter(scoreIfEmptyFilled(c, 10) ?? 0) : minLetterForGpa4(v);
        return { code: c.code, letter, score: letter ? minScoreForLetter(letter) : null, feasible: !impossible && letter !== null };
      }
      const score = cap !== undefined ? cap : roundScore(ceil(v, 1));
      return { code: c.code, letter: null, score: Number.isFinite(score) ? score : null, feasible: !impossible && score <= 10 };
    });
    semester = {
      status: req <= 0 ? "guaranteed" : impossible ? "impossible" : "ok",
      requiredAverage: req <= 0 ? 0 : ceil(req, scale === 4 ? 2 : 1),
      perCourse,
      maxAfter,
    };
  }

  // Đến tốt nghiệp: gốc = sau các môn đã đủ điểm; còn lại = tổng còn lại trừ phần đã có điểm kỳ này
  let graduation: GoalPlan["graduation"] = null;
  const doneNew = done.reduce((a, c) => a + c.credits, 0);
  const remaining = Math.max(0, input.remainingTotal - doneNew);
  if (cur !== null && remaining > 0) {
    const plan = cpaTargetPlan({ currentCpa: cur, gradedCredits: fixed.gradedAfter, remainingCredits: remaining, target, scale });
    graduation = {
      ...plan,
      remaining,
      mix: scale === 4 && plan.status === "ok" && plan.requiredAverage !== null ? letterMixFor(plan.requiredAverage, remaining) : null,
    };
  }

  return { semester, graduation };
}

/** Giá trị nhập "vắng thi" */
export const ABSENT = SPECIAL_SCORE.ABSENT;
