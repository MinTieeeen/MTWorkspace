// Tiến độ CTĐT khi cộng thêm các môn trong đợt mô phỏng (thuần):
// tín chỉ theo khối, chọn môn tính vào khối tự chọn, chuyển môn dư sang Tự chọn tự do (TCTD),
// và danh sách môn dư (không được tính tốt nghiệp, không tính vào điểm TBTL).

import type { NormalizedCurriculumBlock } from "@/lib/mybk-curriculum";
import { classify, letterToGpa4Num, nextClassification, scoreToLetter } from "@/lib/grade-scale";
import type { ResolvedCourse } from "./sim-engine";

const gpa4Of = (letter: string | null) => (letter ? letterToGpa4Num(letter) : null);

export const FREE_BLOCK_CODE = "TUCHON_TUDO";

export type CandidateStatus = "counted" | "transferred" | "excess";

/** Một môn có thể tính vào khối tự chọn */
export interface ElectiveCandidate {
  code: string;
  name: string;
  credits: number;
  score10: number | null;
  letter: string | null;
  gpa4: number | null;
  /** Đã đạt chính thức (official) hay môn trong đợt mô phỏng (sim) */
  source: "official" | "sim";
  /** Môn mô phỏng chưa đủ điểm */
  pending: boolean;
  status: CandidateStatus;
}

export interface BlockProjection {
  blockId: number;
  name: string;
  label: string;
  elective: boolean;
  isFree: boolean;
  required: number;
  /** Đã tích lũy chính thức */
  earned: number;
  /** Cộng thêm từ đợt mô phỏng (môn mới, dự kiến đạt) */
  added: number;
  /** Các môn của đợt rơi vào khối */
  courses: { code: string; name: string; credits: number; pending: boolean }[];
  /** Khối tự chọn (không phải TCTD): các môn có thể chọn tính vào khối */
  candidates: ElectiveCandidate[];
  /** Người dùng đã tự chọn môn (không phải tự động theo điểm) */
  manual: boolean;
  /** Tín chỉ dư (vượt yêu cầu) trước khi chuyển */
  overflow: number;
  /** Đã chuyển sang TCTD (khối nguồn) / nhận từ khối khác (TCTD) */
  transferredOut: number;
  transferredIn: number;
  /** Được tính cho tốt nghiệp */
  counted: number;
  /** Dư không được tính */
  excess: number;
}

export interface CtdtProjection {
  blocks: BlockProjection[];
  totalRequired: number;
  countedBefore: number;
  countedAfter: number;
  remaining: number;
  /** Tổng tín chỉ dư không được tính tốt nghiệp */
  excess: number;
  /** Môn học lại (đã đạt trước đó): không cộng tín chỉ */
  retakes: { code: string; name: string }[];
  /** Môn không thuộc khối nào trong CTĐT (tính vào TCTD) */
  outside: { code: string; name: string; credits: number }[];
  /** Môn dư không được tính (bỏ khỏi điểm TBTL) */
  excluded: ElectiveCandidate[];
}

/** Môn được tính tín chỉ: không trượt (môn chưa đủ điểm coi như dự kiến đạt) */
const passes = (c: ResolvedCourse) => c.credits > 0 && (c.letter === null ? !c.complete || Boolean(c.passFail) : c.letter !== "F");

/** Thứ tự ưu tiên tự động: điểm hệ 4 cao → hệ 10 cao → môn đã có điểm chính thức → nhiều tín chỉ */
function byScore(a: ElectiveCandidate, b: ElectiveCandidate) {
  return (
    (b.gpa4 ?? -1) - (a.gpa4 ?? -1) ||
    (b.score10 ?? -1) - (a.score10 ?? -1) ||
    Number(a.source === "sim") - Number(b.source === "sim") ||
    b.credits - a.credits
  );
}

/** Mã môn được tính vào khối khi tự động: điểm cao nhất trước, đến khi đủ tín chỉ yêu cầu */
export function autoSelection(candidates: ElectiveCandidate[], required: number): string[] {
  const out: string[] = [];
  let sum = 0;
  for (const c of [...candidates].sort(byScore)) {
    if (sum >= required) break;
    out.push(c.code);
    sum += c.credits;
  }
  return out;
}

export function projectCurriculum(
  blocks: NormalizedCurriculumBlock[],
  courses: ResolvedCourse[],
  transferOverflow: boolean,
  /** blockId → mã môn người dùng chọn tính vào khối tự chọn */
  selections?: Record<string, string[]> | null,
  /** Mã môn người dùng xếp vào "Dư" (không chuyển sang TCTD) */
  forcedExcess?: string[] | null
): CtdtProjection {
  const keepExcess = new Set((forcedExcess ?? []).map((c) => c.toUpperCase()));
  const real = blocks.filter((b) => b.requiredCredits > 0);
  const byCode = new Map<string, NormalizedCurriculumBlock>();
  const passed = new Set<string>();
  for (const b of real) {
    for (const c of b.courses) {
      const k = c.subjectCode.toUpperCase();
      if (!byCode.has(k) || c.isPassed) byCode.set(k, b);
      if (c.isPassed) passed.add(k);
    }
  }
  const free = real.find((b) => b.blockCode === FREE_BLOCK_CODE);
  const isSelectable = (b: NormalizedCurriculumBlock) => !b.isRequiredBlock && b.blockCode !== FREE_BLOCK_CODE;

  const rows = new Map<number, BlockProjection>(
    real.map((b) => [
      b.blockId,
      {
        blockId: b.blockId,
        name: b.blockName,
        label: b.subLabel ?? b.blockTypeLabel,
        elective: !b.isRequiredBlock,
        isFree: b.blockCode === FREE_BLOCK_CODE,
        required: b.requiredCredits,
        earned: b.earnedCredits,
        added: 0,
        courses: [],
        candidates: [],
        manual: false,
        overflow: 0,
        transferredOut: 0,
        transferredIn: 0,
        counted: 0,
        excess: 0,
      },
    ])
  );

  // Khối tự chọn: các môn đã đạt chính thức là ứng viên
  for (const b of real) {
    if (!isSelectable(b)) continue;
    const row = rows.get(b.blockId)!;
    const seen = new Set<string>();
    for (const c of b.courses) {
      const k = c.subjectCode.toUpperCase();
      if (!c.isPassed || c.credits <= 0 || seen.has(k)) continue;
      seen.add(k);
      const s10 = c.numericScore !== null && c.numericScore <= 10 ? c.numericScore : null;
      row.candidates.push({
        code: k,
        name: c.subjectName,
        credits: c.credits,
        score10: s10,
        letter: c.letterGrade,
        gpa4: gpa4Of(c.letterGrade),
        source: "official",
        pending: false,
        status: "counted",
      });
    }
  }

  const retakes: CtdtProjection["retakes"] = [];
  const outside: CtdtProjection["outside"] = [];
  for (const c of courses) {
    if (!passes(c)) continue;
    const code = c.code.toUpperCase();
    if (passed.has(code)) {
      retakes.push({ code: c.code, name: c.name });
      continue;
    }
    let target = c.doc.kind === "FREE" ? free : byCode.get(code);
    if (!target) {
      outside.push({ code: c.code, name: c.name, credits: c.credits });
      target = free;
    }
    const row = target ? rows.get(target.blockId) : undefined;
    if (!row) continue;
    row.added += c.credits;
    row.courses.push({ code: c.code, name: c.name, credits: c.credits, pending: !c.complete });
    if (target && isSelectable(target)) {
      row.candidates.push({
        code,
        name: c.name,
        credits: c.credits,
        score10: c.score10,
        letter: c.letter ?? (c.score10 !== null ? scoreToLetter(c.score10) : null),
        gpa4: c.gpa4,
        source: "sim",
        pending: !c.complete,
        status: "counted",
      });
    }
  }

  // Phân bổ trong từng khối tự chọn: môn được chọn tính vào khối (đến khi đủ yêu cầu), còn lại là dư
  const freeRow = free ? rows.get(free.blockId) : undefined;
  let freeRoom = freeRow ? Math.max(0, freeRow.required - freeRow.earned - freeRow.added) : 0;
  const overflowCandidates: ElectiveCandidate[] = [];
  for (const r of rows.values()) {
    if (r.isFree) continue;
    if (r.candidates.length > 0) {
      const chosen = selections?.[String(r.blockId)];
      r.manual = Array.isArray(chosen);
      const pick = new Set(r.manual ? chosen! : autoSelection(r.candidates, r.required));
      let sum = 0;
      for (const c of [...r.candidates].sort(byScore)) {
        if (pick.has(c.code) && sum < r.required) {
          c.status = "counted";
          sum += c.credits;
        } else {
          c.status = "excess";
          overflowCandidates.push(c);
        }
      }
      r.counted = Math.min(r.required, sum);
      r.overflow = r.candidates.filter((c) => c.status === "excess").reduce((a, c) => a + c.credits, 0);
    } else {
      r.overflow = Math.max(0, r.earned + r.added - r.required);
      r.counted = Math.min(r.required, r.earned + r.added);
    }
  }

  // Môn dư của khối tự chọn chuyển sang TCTD (điểm cao trước, cả môn phải vừa chỗ trống)
  if (transferOverflow && freeRow) {
    for (const c of [...overflowCandidates].sort(byScore)) {
      if (keepExcess.has(c.code) || c.credits > freeRoom) continue;
      c.status = "transferred";
      freeRoom -= c.credits;
      freeRow.transferredIn += c.credits;
      const src = [...rows.values()].find((r) => r.candidates.includes(c));
      if (src) src.transferredOut += c.credits;
    }
  }
  for (const r of rows.values()) {
    if (r.isFree) continue;
    if (r.candidates.length > 0) r.excess = r.candidates.filter((c) => c.status === "excess").reduce((a, c) => a + c.credits, 0);
    else {
      // Khối không chọn môn (bắt buộc): phần dư chỉ tính theo tín chỉ
      if (transferOverflow && freeRow && r.elective && r.overflow > 0 && freeRoom > 0) {
        const move = Math.min(r.overflow, freeRoom);
        r.transferredOut = move;
        freeRow.transferredIn += move;
        freeRoom -= move;
      }
      r.excess = r.overflow - r.transferredOut;
    }
  }
  if (freeRow) {
    const total = freeRow.earned + freeRow.added + freeRow.transferredIn;
    freeRow.overflow = Math.max(0, total - freeRow.required);
    freeRow.counted = Math.min(freeRow.required, total);
    freeRow.excess = freeRow.overflow;
  }

  const list = [...rows.values()];
  const totalRequired = list.reduce((a, r) => a + r.required, 0);
  const countedBefore = list.reduce((a, r) => a + Math.min(r.required, r.earned), 0);
  const countedAfter = list.reduce((a, r) => a + r.counted, 0);
  return {
    blocks: list,
    totalRequired,
    countedBefore,
    countedAfter,
    remaining: Math.max(0, totalRequired - countedAfter),
    excess: list.reduce((a, r) => a + r.excess, 0),
    retakes,
    outside,
    excluded: list.flatMap((r) => r.candidates.filter((c) => c.status === "excess")),
  };
}

// =============================================================================================
// Điểm TBTL chính xác (đủ chữ số thập phân) cho mô phỏng
// =============================================================================================

export interface PreciseCumulative {
  cpa4: number;
  cpa10: number;
  /** Tín chỉ có điểm chữ được tính vào điểm TBTL */
  graded: number;
}

/**
 * Tính lại điểm TBTL từ các môn đã đạt trong CTĐT (mỗi môn một lần, điểm chữ thang 4; bỏ MT/DT).
 * API trường chỉ trả hệ 4 một chữ số thập phân, hệ 10 hai chữ số; giá trị tính lại chỉ được dùng
 * khi làm tròn khớp số chính thức, ngược lại trả null (dùng số chính thức).
 */
export function preciseCumulative(
  blocks: NormalizedCurriculumBlock[],
  official: { cpa4: number; cpa10: number | null }
): PreciseCumulative | null {
  const seen = new Set<string>();
  let credits = 0;
  let sum4 = 0;
  let sum10 = 0;
  for (const b of blocks) {
    for (const c of b.courses) {
      const k = c.subjectCode.toUpperCase();
      if (seen.has(k) || !c.isPassed) continue;
      seen.add(k);
      const g4 = gpa4Of(c.letterGrade);
      if (g4 === null || c.numericScore === null || c.numericScore > 10 || c.credits <= 0) continue;
      credits += c.credits;
      sum4 += g4 * c.credits;
      sum10 += c.numericScore * c.credits;
    }
  }
  if (credits <= 0) return null;
  const cpa4 = sum4 / credits;
  const cpa10 = sum10 / credits;
  const ok4 = Math.abs(Math.round(cpa4 * 10) / 10 - official.cpa4) < 0.051 || Math.abs(cpa4 - official.cpa4) < 0.006;
  const ok10 = official.cpa10 === null || Math.abs(cpa10 - official.cpa10) < 0.0051;
  return ok4 && ok10 ? { cpa4, cpa10, graded: credits } : null;
}

/** Số chính thức (dạng chuỗi từ API) → số; "--"/rỗng → null */
const num = (x: string | number | null | undefined) => {
  const n = Number(String(x ?? "").split("/")[0].trim());
  return Number.isFinite(n) && String(x ?? "").trim() !== "" ? n : null;
};

/**
 * Điểm TBTL hiển thị (2 chữ số thập phân): ưu tiên giá trị tính lại từ CTĐT (khi khớp số chính thức),
 * không có thì dùng nguyên số chính thức. Trả chuỗi đã định dạng.
 */
export function displayCumulative(
  blocks: NormalizedCurriculumBlock[] | null | undefined,
  official4: string | number | null | undefined,
  official10: string | number | null | undefined
): { cpa4: string | null; cpa10: string | null; precise: boolean } {
  const o4 = num(official4);
  const o10 = num(official10);
  if (o4 === null) return { cpa4: null, cpa10: o10 === null ? null : String(official10), precise: false };
  const p = blocks?.length ? preciseCumulative(blocks, { cpa4: o4, cpa10: o10 }) : null;
  if (p) return { cpa4: p.cpa4.toFixed(2), cpa10: p.cpa10.toFixed(2), precise: true };
  return { cpa4: String(official4).split("/")[0].trim(), cpa10: o10 === null ? null : String(official10).split("/")[0].trim(), precise: false };
}

/** Thay điểm TBTL trong tóm tắt chính thức bằng giá trị chính xác (giữ nguyên nếu không tính được) */
export function refineSummary<T extends { cpa4: number; cpa10: number | null; classification: string; next: unknown }>(
  summary: T | null,
  blocks: NormalizedCurriculumBlock[] | null | undefined
): T | null {
  if (!summary || !blocks?.length) return summary;
  const p = preciseCumulative(blocks, summary);
  if (!p) return summary;
  return { ...summary, cpa4: p.cpa4, cpa10: p.cpa10, classification: classify(p.cpa4), next: nextClassification(p.cpa4) };
}

/** Bỏ các môn đã đạt chính thức nhưng bị chọn thành dư khỏi điểm TBTL gốc */
export function excludeFromBase<T extends { cpa4: number; cpa10: number | null; graded: number }>(
  base: T,
  excluded: ElectiveCandidate[]
): T {
  const off = excluded.filter((c) => c.source === "official" && c.gpa4 !== null && c.credits > 0);
  if (off.length === 0) return base;
  const cr = off.reduce((a, c) => a + c.credits, 0);
  const n = base.graded - cr;
  if (n <= 0) return base;
  const sum4 = base.cpa4 * base.graded - off.reduce((a, c) => a + (c.gpa4 ?? 0) * c.credits, 0);
  const has10 = base.cpa10 !== null && off.every((c) => c.score10 !== null);
  const sum10 = has10 ? base.cpa10! * base.graded - off.reduce((a, c) => a + (c.score10 ?? 0) * c.credits, 0) : null;
  return { ...base, cpa4: sum4 / n, cpa10: sum10 === null ? null : sum10 / n, graded: n };
}
