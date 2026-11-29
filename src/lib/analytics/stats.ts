// Thống kê kết quả học tập (thuần, dùng ở client). Chỉ import kiểu từ các module server.

import type { RawMyBkCourse, RawMyBkSemester } from "@/lib/mybk";
import type { NormalizedCurriculumBlock } from "@/lib/mybk-curriculum";
import {
  LETTER_SCALE,
  classify,
  isGradedLetter,
  isPassFailLetter,
  letterToGpa4Num,
  nextClassification,
  type LetterGrade,
} from "@/lib/grade-scale";

const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : null;
};

/** Học kỳ thật (bỏ "BL" bảo lưu), mã dạng 20231, 20232, 20233 (hè) */
const isRegularSemesterCode = (code: string) => /^\d{5}$/.test(code);
const isSummer = (code: string) => code.endsWith("3");

// =============================================================================================
// Học kỳ: xu hướng và số liệu chính thức
// =============================================================================================

export interface SemesterPoint {
  code: string;
  name: string;
  /** Tín chỉ tích lũy trong học kỳ */
  credits: number;
  gpa4: number | null;
  gpa10: number | null;
  cpa4: number | null;
  cpa10: number | null;
  accumulated: number | null;
  summer: boolean;
}

/** Các học kỳ theo thời gian (cũ → mới), bỏ học kỳ chưa có kết quả (0 tín chỉ) */
export function semesterTrend(semesters: RawMyBkSemester[]): SemesterPoint[] {
  return semesters
    .filter((s) => isRegularSemesterCode(String(s.maNamHocHocKy)))
    .map((s) => ({
      code: String(s.maNamHocHocKy),
      name: String(s.namHocHocKyTen ?? ""),
      credits: Number(s.soTCTLHocKy || 0),
      gpa4: num(s.diemTBTLHocKy),
      gpa10: num(s.diemTBHocKyHe10),
      cpa4: num(s.diemTBTLChung),
      cpa10: num(s.diemTBTLChungHe10),
      accumulated: num(s.soTCTLChung),
      summer: isSummer(String(s.maNamHocHocKy)),
    }))
    .filter((p) => p.credits > 0)
    .sort((a, b) => a.code.localeCompare(b.code));
}

export interface OfficialSummary {
  cpa4: number;
  cpa10: number | null;
  accumulated: number;
  classification: string;
  next: { label: string; min: number; gap: number } | null;
}

/** Số liệu chính thức của học kỳ gần nhất có kết quả (gốc cho mọi mô phỏng) */
export function officialSummary(semesters: RawMyBkSemester[]): OfficialSummary | null {
  const trend = semesterTrend(semesters);
  const last = [...trend].reverse().find((p) => p.cpa4 !== null && p.accumulated !== null);
  if (!last || last.cpa4 === null || last.accumulated === null) return null;
  return {
    cpa4: last.cpa4,
    cpa10: last.cpa10,
    accumulated: last.accumulated,
    classification: classify(last.cpa4),
    next: nextClassification(last.cpa4),
  };
}

// =============================================================================================
// Môn học: lần học được tính, phân bố điểm
// =============================================================================================

/** Môn đã có điểm chữ (gồm MT/DT), mỗi mã môn lấy lần học gần nhất có điểm */
export function finalCourses(courses: RawMyBkCourse[]): RawMyBkCourse[] {
  const byCode = new Map<string, RawMyBkCourse>();
  for (const c of courses) {
    const letter = (c.diemChu ?? "").trim().toUpperCase();
    if (!isGradedLetter(letter) && !isPassFailLetter(letter)) continue;
    const key = c.maMonHoc.toUpperCase();
    const prev = byCode.get(key);
    if (!prev || String(c.maHocKy) > String(prev.maHocKy)) byCode.set(key, c);
  }
  return Array.from(byCode.values());
}

/** Môn đang học: có trong học kỳ nhưng chưa có điểm chữ */
export function inProgressCourses(courses: RawMyBkCourse[], codes?: string[]): RawMyBkCourse[] {
  const set = codes ? new Set(codes.map((c) => c.toUpperCase())) : null;
  return courses.filter((c) => {
    const letter = (c.diemChu ?? "").trim();
    if (letter) return false;
    return set ? set.has(c.maMonHoc.toUpperCase()) : true;
  });
}

/** Tín chỉ của môn miễn / đạt (không tính vào điểm TB) */
export function passFailCredits(courses: RawMyBkCourse[]): number {
  return finalCourses(courses)
    .filter((c) => isPassFailLetter(c.diemChu))
    .reduce((a, c) => a + (c.soTinChi || 0), 0);
}

/**
 * Ước tính số tín chỉ đang được tính vào điểm TBTL = tín chỉ tích lũy chính thức − tín chỉ miễn/đạt.
 * Chỉ là ước tính (myBK không trả trực tiếp con số này).
 */
export function estimateGradedCredits(accumulated: number, courses: RawMyBkCourse[]): number {
  return Math.max(0, accumulated - passFailCredits(courses));
}

export interface LetterBucket {
  letter: LetterGrade;
  count: number;
  credits: number;
}

export function letterDistribution(courses: RawMyBkCourse[]): {
  buckets: LetterBucket[];
  passFail: { count: number; credits: number };
  gradedCount: number;
  gradedCredits: number;
  /** Tỉ lệ môn đạt A trở lên (theo số môn có điểm) */
  shareAOrAbove: number;
} {
  const final = finalCourses(courses);
  const buckets: LetterBucket[] = LETTER_SCALE.map((s) => ({ letter: s.letter, count: 0, credits: 0 }));
  const passFail = { count: 0, credits: 0 };
  for (const c of final) {
    const l = (c.diemChu ?? "").trim().toUpperCase();
    if (isPassFailLetter(l)) {
      passFail.count++;
      passFail.credits += c.soTinChi || 0;
      continue;
    }
    const b = buckets.find((x) => x.letter === l);
    if (b) {
      b.count++;
      b.credits += c.soTinChi || 0;
    }
  }
  const gradedCount = buckets.reduce((a, b) => a + b.count, 0);
  const gradedCredits = buckets.reduce((a, b) => a + b.credits, 0);
  const aOrAbove = buckets.filter((b) => b.letter === "A+" || b.letter === "A").reduce((a, b) => a + b.count, 0);
  return { buckets, passFail, gradedCount, gradedCredits, shareAOrAbove: gradedCount ? aOrAbove / gradedCount : 0 };
}

// =============================================================================================
// Khối kiến thức
// =============================================================================================

export interface BlockStat {
  blockId: number;
  name: string;
  requiredCredits: number;
  earnedCredits: number;
  completed: boolean;
  /** Điểm TB hệ 10 / hệ 4 các môn có điểm trong khối (theo tín chỉ) */
  avg10: number | null;
  avg4: number | null;
  gradedCourses: number;
}

export function blockStats(blocks: NormalizedCurriculumBlock[]): BlockStat[] {
  return blocks.map((b) => {
    let c = 0;
    let s10 = 0;
    let s4 = 0;
    let n = 0;
    for (const course of b.courses) {
      const letter = (course.letterGrade ?? "").trim().toUpperCase();
      const g4 = letterToGpa4Num(letter);
      if (g4 === null || course.numericScore === null || course.numericScore > 10 || !course.credits) continue;
      c += course.credits;
      s10 += course.numericScore * course.credits;
      s4 += g4 * course.credits;
      n++;
    }
    return {
      blockId: b.blockId,
      name: b.subLabel ? `${b.blockName} · ${b.subLabel}` : b.blockName,
      requiredCredits: b.requiredCredits,
      earnedCredits: b.earnedCredits,
      completed: b.isBlockCompleted,
      avg10: c ? s10 / c : null,
      avg4: c ? s4 / c : null,
      gradedCourses: n,
    };
  });
}

// =============================================================================================
// Điểm thành phần
// =============================================================================================

export type ComponentCategory = "midterm" | "exercise" | "project" | "lab" | "final" | "other";

export const COMPONENT_CATEGORY_LABEL: Record<ComponentCategory, string> = {
  midterm: "Giữa kỳ",
  exercise: "Bài tập",
  project: "Bài tập lớn",
  lab: "Thí nghiệm",
  final: "Cuối kỳ",
  other: "Khác",
};

export function componentCategory(key: string): ComponentCategory {
  const k = key.toLowerCase();
  if (k === "thi" || k.startsWith("thi_") || k.includes("cuoiky")) return "final";
  if (k.includes("kiemtra")) return "midterm";
  if (k.includes("baitaplon") || k.includes("tieuluan")) return "project";
  if (k.includes("thinghiem")) return "lab";
  if (k.includes("baitap") || k.includes("thuchanh")) return "exercise";
  return "other";
}

export function componentStats(courses: RawMyBkCourse[]): {
  byCategory: { category: ComponentCategory; label: string; avg: number; count: number }[];
  /** TB (điểm thi − điểm quá trình) trên các môn có cả hai; âm = thi thấp hơn quá trình */
  examVsCoursework: { avgGap: number; courses: number } | null;
} {
  const acc = new Map<ComponentCategory, { sum: number; count: number }>();
  let gapSum = 0;
  let gapN = 0;
  for (const c of finalCourses(courses)) {
    const comps = (c.componentScores ?? []).filter((x) => x.score !== null && x.score >= 0 && x.score <= 10);
    let examW = 0, examS = 0, workW = 0, workS = 0;
    for (const comp of comps) {
      const cat = componentCategory(comp.key);
      const a = acc.get(cat) ?? { sum: 0, count: 0 };
      a.sum += comp.score!;
      a.count++;
      acc.set(cat, a);
      if (cat === "final") { examW += comp.weight; examS += comp.score! * comp.weight; }
      else { workW += comp.weight; workS += comp.score! * comp.weight; }
    }
    if (examW > 0 && workW > 0) {
      gapSum += examS / examW - workS / workW;
      gapN++;
    }
  }
  const order: ComponentCategory[] = ["midterm", "exercise", "project", "lab", "final", "other"];
  return {
    byCategory: order
      .filter((cat) => acc.has(cat))
      .map((cat) => ({
        category: cat,
        label: COMPONENT_CATEGORY_LABEL[cat],
        avg: acc.get(cat)!.sum / acc.get(cat)!.count,
        count: acc.get(cat)!.count,
      })),
    examVsCoursework: gapN ? { avgGap: gapSum / gapN, courses: gapN } : null,
  };
}

// =============================================================================================
// Môn nổi bật, ảnh hưởng tới điểm TBTL, học lại
// =============================================================================================

export interface CourseHighlight {
  code: string;
  name: string;
  credits: number;
  score10: number;
  gpa4: number;
  letter: string;
  semester: string;
}

function gradedHighlights(courses: RawMyBkCourse[]): CourseHighlight[] {
  return finalCourses(courses)
    .filter((c) => isGradedLetter(c.diemChu) && c.diemSo !== null && c.diemSo <= 10)
    .map((c) => ({
      code: c.maMonHoc,
      name: c.tenMonHoc,
      credits: c.soTinChi || 0,
      score10: c.diemSo as number,
      gpa4: letterToGpa4Num(c.diemChu) ?? 0,
      letter: (c.diemChu ?? "").trim().toUpperCase(),
      semester: String(c.maHocKy),
    }));
}

/** Môn thể chất (PE...) không tính vào top */
const isPhysicalEd = (c: CourseHighlight) => /^PE/i.test(c.code);

/**
 * Top môn ảnh hưởng nhiều nhất tới điểm TBTL: tín chỉ × (điểm − điểm TBTL) theo thang `scale`.
 * Hòa thì xét tín chỉ, điểm chữ (hệ 4), điểm hệ 10. Bỏ môn thể chất.
 */
export function topCourses(courses: RawMyBkCourse[], cpa: number | null, n = 10, scale: 4 | 10 = 10) {
  const list = gradedHighlights(courses).filter((c) => !isPhysicalEd(c) && c.credits > 0);
  const val = (c: CourseHighlight) => (scale === 4 ? c.gpa4 : c.score10);
  const totalCr = list.reduce((a, c) => a + c.credits, 0);
  const base = cpa ?? (totalCr ? list.reduce((a, c) => a + c.credits * val(c), 0) / totalCr : 0);
  const withImpact = list.map((c) => ({ ...c, impact: c.credits * (val(c) - base) }));
  const best = [...withImpact]
    .sort((a, b) => b.impact - a.impact || b.credits - a.credits || b.gpa4 - a.gpa4 || b.score10 - a.score10)
    .slice(0, n);
  const worst = [...withImpact]
    .sort((a, b) => a.impact - b.impact || b.credits - a.credits || a.gpa4 - b.gpa4 || a.score10 - b.score10)
    .filter((c) => !best.includes(c))
    .slice(0, n);
  return { best, worst };
}

/** Mức kéo lên / kéo xuống điểm TBTL của từng môn: tín chỉ × (điểm − điểm TBTL), theo thang `scale` */
export function cpaImpact(courses: RawMyBkCourse[], cpa: number, n = 5, scale: 4 | 10 = 10) {
  const list = gradedHighlights(courses).map((c) => ({
    ...c,
    impact: c.credits * ((scale === 4 ? c.gpa4 : c.score10) - cpa),
  }));
  const sorted = [...list].sort((a, b) => a.impact - b.impact);
  return { draggingDown: sorted.slice(0, n).filter((x) => x.impact < 0), liftingUp: [...sorted].reverse().slice(0, n).filter((x) => x.impact > 0) };
}

/** Môn đã học có thể học cải thiện (đã có điểm chữ thang 4, thấp hơn A), thấp nhất trước */
export function improvementCandidates(courses: RawMyBkCourse[], exclude: string[] = []): CourseHighlight[] {
  const ex = new Set(exclude.map((c) => c.toUpperCase()));
  return gradedHighlights(courses)
    .filter((c) => !ex.has(c.code.toUpperCase()) && c.gpa4 < 4 && c.credits > 0)
    .sort((a, b) => a.gpa4 - b.gpa4 || b.credits - a.credits);
}

export interface RetakeHistory {
  code: string;
  name: string;
  attempts: { semester: string; letter: string; score10: number | null }[];
  /** Chênh lệch hệ 10 giữa lần cuối và lần đầu có điểm (null nếu không đủ dữ liệu) */
  improvement: number | null;
}

export function retakeHistory(courses: RawMyBkCourse[]): RetakeHistory[] {
  const groups = new Map<string, RawMyBkCourse[]>();
  for (const c of courses) {
    if (!isRegularSemesterCode(String(c.maHocKy))) continue;
    const key = c.maMonHoc.toUpperCase();
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const out: RetakeHistory[] = [];
  for (const [, list] of groups) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => String(a.maHocKy).localeCompare(String(b.maHocKy)));
    const attempts = sorted.map((c) => ({
      semester: String(c.maHocKy),
      letter: (c.diemChu ?? "").trim().toUpperCase(),
      score10: isGradedLetter(c.diemChu) && c.diemSo !== null && c.diemSo <= 10 ? c.diemSo : null,
    }));
    // Môn đạt/miễn lặp lại theo học kỳ (vd sinh hoạt) không phải học lại
    if (attempts.every((a) => isPassFailLetter(a.letter))) continue;
    const scored = attempts.filter((a) => a.score10 !== null);
    out.push({
      code: sorted[0].maMonHoc,
      name: sorted[sorted.length - 1].tenMonHoc,
      attempts,
      improvement: scored.length >= 2 ? scored[scored.length - 1].score10! - scored[0].score10! : null,
    });
  }
  return out;
}

// =============================================================================================
// Tiến độ tốt nghiệp
// =============================================================================================

export function graduationProgress(semesters: RawMyBkSemester[], totalRequired: number | null) {
  const trend = semesterTrend(semesters);
  const accumulated = officialSummary(semesters)?.accumulated ?? 0;
  const regular = trend.filter((p) => !p.summer);
  const avgPerSemester = regular.length ? regular.reduce((a, p) => a + p.credits, 0) / regular.length : null;
  const remaining = totalRequired !== null ? Math.max(0, totalRequired - accumulated) : null;
  return {
    accumulated,
    totalRequired,
    remaining,
    avgPerSemester,
    /** Số học kỳ chính còn lại nếu giữ tốc độ trung bình */
    semestersLeft:
      remaining !== null && avgPerSemester ? Math.ceil(remaining / avgPerSemester) : null,
  };
}

/** "116/128" → 128 */
export function parseTotalRequired(sotctl: string | null | undefined): number | null {
  const m = /\/\s*(\d+)/.exec(sotctl ?? "");
  return m ? Number(m[1]) : null;
}

/**
 * Tín chỉ còn lại mặc định cho mô phỏng mục tiêu điểm TBTL: số lớn hơn giữa
 * tín chỉ còn thiếu để tốt nghiệp và tín chỉ đang học (học kỳ này có thể học nhiều hơn phần còn thiếu,
 * vd học lại / học thêm). Người dùng vẫn sửa tay được.
 */
export function defaultRemainingCredits(remainingToGraduate: number | null, inProgressCredits: number): number {
  return Math.max(remainingToGraduate ?? 0, inProgressCredits);
}

/**
 * Môn của học kỳ hiện tại (theo thời khóa biểu myBK) chưa có điểm chữ.
 * Lấy điểm thành phần từ bảng điểm nếu đã có dòng của học kỳ đó.
 */
export function currentSemesterCourses(
  courses: RawMyBkCourse[],
  current?: {
    semesterCode: string;
    /** Mã môn trong thời khóa biểu học kỳ hiện tại (môn mới + học lại) */
    codes: string[];
    /** Danh mục môn từ CTĐT để lấy tên / tín chỉ khi bảng điểm chưa có dòng của học kỳ này */
    catalog?: { subjectCode: string; subjectName: string; credits: number }[];
  }
): RawMyBkCourse[] {
  // Không có thông tin học kỳ hiện tại (CTĐT chưa tải) thì không đoán: bảng điểm có thể
  // còn môn của học kỳ cũ chưa có điểm chữ (vd học hè), không phải môn đang học.
  if (!current || current.codes.length === 0) return [];
  const sem = String(current.semesterCode);
  const byCode = new Map<string, { subjectName: string; credits: number }>();
  for (const c of current.catalog ?? []) {
    const k = c.subjectCode.toUpperCase();
    if (!byCode.has(k)) byCode.set(k, { subjectName: c.subjectName, credits: c.credits });
  }
  const out: RawMyBkCourse[] = [];
  const seen = new Set<string>();
  for (const raw of current.codes) {
    const code = raw.toUpperCase();
    if (seen.has(code)) continue;
    seen.add(code);
    const row = courses.find((c) => String(c.maHocKy) === sem && c.maMonHoc.toUpperCase() === code);
    const info = byCode.get(code);
    // Bỏ môn 0 tín chỉ (sinh hoạt sinh viên…): chỉ đạt / không đạt, không có điểm để mô phỏng
    if (Number(row?.soTinChi ?? info?.credits ?? 0) <= 0) continue;
    if (row) {
      if ((row.diemChu ?? "").trim()) continue; // đã có điểm tổng kết
      out.push(row);
      continue;
    }
    // Bảng điểm chưa có dòng của môn này: tạo dòng rỗng để mô phỏng điểm tổng dự kiến
    out.push({
      sinhVienId: 0,
      namHocHocKyId: 0,
      maHocKy: sem,
      monHocId: 0,
      maMonHoc: code,
      tenMonHoc: info?.subjectName || code,
      soTinChi: info?.credits ?? 0,
      diemChu: null,
      diemSo: null,
      diemDat: null,
      tinhTrangDiem: null,
      diemKhongIn: null,
      nhomTo: null,
      ghiChu: null,
      componentScores: [],
    });
  }
  return out;
}

/**
 * Môn của học kỳ hiện tại theo thời khóa biểu (gồm cả môn đã có điểm tổng kết), bỏ môn 0 tín chỉ.
 * Tên / tín chỉ ưu tiên bảng điểm học kỳ đó, rồi danh mục (TKB, CTĐT).
 */
export function semesterSubjectList(
  courses: RawMyBkCourse[],
  current: { semesterCode: string; codes: string[]; catalog?: { subjectCode: string; subjectName: string; credits: number }[] }
): { code: string; name: string; credits: number }[] {
  const sem = String(current.semesterCode);
  const byCode = new Map<string, { subjectName: string; credits: number }>();
  for (const c of current.catalog ?? []) {
    const k = c.subjectCode.toUpperCase();
    if (!byCode.has(k)) byCode.set(k, { subjectName: c.subjectName, credits: c.credits });
  }
  const out: { code: string; name: string; credits: number }[] = [];
  const seen = new Set<string>();
  for (const raw of current.codes) {
    const code = raw.toUpperCase();
    if (seen.has(code)) continue;
    seen.add(code);
    const row = courses.find((c) => String(c.maHocKy) === sem && c.maMonHoc.toUpperCase() === code);
    const info = byCode.get(code);
    const credits = Number(row?.soTinChi || info?.credits || 0);
    if (credits <= 0) continue;
    out.push({ code, name: row?.tenMonHoc || info?.subjectName || code, credits });
  }
  return out;
}
