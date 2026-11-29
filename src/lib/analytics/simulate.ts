// Mô phỏng điểm (thuần): điểm thành phần → điểm tổng kết, điểm cần đạt, mục tiêu điểm TBTL, dự báo học kỳ.

import {
  LETTER_SCALE,
  SPECIAL_SCORE,
  classify,
  letterToGpa4Num,
  minScoreForLetter,
  roundScore,
  scoreToLetter,
  type LetterGrade,
} from "@/lib/grade-scale";

// =============================================================================================
// M1. Điểm thành phần → điểm tổng kết
// =============================================================================================

export interface SimComponent {
  key: string;
  label?: string;
  /** Trọng số (%), có thể không cộng đủ 100: được chuẩn hóa theo tổng */
  weight: number;
  /** null = chưa có điểm; 13 = vắng thi (tính 0) */
  score: number | null;
}

export interface CourseScoreResult {
  /** Điểm tổng kết đã làm tròn 0.1; null nếu còn thành phần chưa có điểm */
  score: number | null;
  letter: LetterGrade | null;
  gpa4: number | null;
  /** Điểm thô chưa làm tròn (chỉ khi đủ điểm) */
  raw: number | null;
  totalWeight: number;
  knownWeight: number;
  /** Phần điểm đã chắc chắn có (tổng trọng số × điểm / tổng trọng số) */
  securedPoints: number;
  /** Có thành phần vắng thi */
  hasAbsent: boolean;
}

/** Điểm thành phần dùng để tính: vắng thi = 0, mã lạ (>10) bỏ qua như chưa có */
export function effectiveScore(score: number | null): number | null {
  if (score === null || score === undefined || Number.isNaN(score)) return null;
  if (score === SPECIAL_SCORE.ABSENT) return 0;
  if (score < 0 || score > 10) return null;
  return score;
}

export function computeCourseScore(components: SimComponent[]): CourseScoreResult {
  const totalWeight = components.reduce((a, c) => a + Math.max(0, c.weight), 0);
  let knownWeight = 0;
  let sum = 0;
  let hasAbsent = false;
  for (const c of components) {
    if (c.score === SPECIAL_SCORE.ABSENT) hasAbsent = true;
    const s = effectiveScore(c.score);
    if (s === null || c.weight <= 0) continue;
    knownWeight += c.weight;
    sum += s * c.weight;
  }
  const securedPoints = totalWeight > 0 ? sum / totalWeight : 0;
  const complete = totalWeight > 0 && knownWeight >= totalWeight - 1e-9;
  const raw = complete ? sum / totalWeight : null;
  const score = raw === null ? null : roundScore(raw);
  const letter = score === null ? null : scoreToLetter(score);
  return {
    score,
    letter,
    gpa4: letter ? letterToGpa4Num(letter) : null,
    raw,
    totalWeight,
    knownWeight,
    securedPoints,
    hasAbsent,
  };
}

export type RequiredStatus = "ok" | "guaranteed" | "impossible" | "needs_input" | "no_target";

export interface RequiredResult {
  status: RequiredStatus;
  /** Điểm (làm tròn lên 0.1) mỗi thành phần cần đạt; null nếu không áp dụng */
  required: number | null;
  /** Các thành phần được giải */
  keys: string[];
}

/**
 * Điểm tối thiểu các thành phần cần đạt để môn đạt điểm chữ mục tiêu.
 * - Mặc định: mọi thành phần chưa có điểm cùng nhận một mức x.
 * - `onlyKey`: chỉ giải cho một thành phần; các thành phần chưa có điểm khác phải được điền trước.
 * Điểm tổng làm tròn 0.1 nửa lên ⇒ cần điểm thô ≥ ngưỡng − 0.05.
 */
export function requiredForTarget(
  components: SimComponent[],
  target: LetterGrade,
  onlyKey?: string
): RequiredResult {
  return requiredForScore(components, minScoreForLetter(target), onlyKey);
}

/** Như `requiredForTarget` nhưng mục tiêu là điểm tổng kết hệ 10 (đã làm tròn 0.1) */
export function requiredForScore(
  components: SimComponent[],
  targetScore: number,
  onlyKey?: string
): RequiredResult {
  const unknown = components.filter((c) => effectiveScore(c.score) === null && c.weight > 0);
  const keys = onlyKey ? [onlyKey] : unknown.map((c) => c.key);
  if (keys.length === 0) return { status: "no_target", required: null, keys };
  if (onlyKey && unknown.some((c) => c.key !== onlyKey)) {
    return { status: "needs_input", required: null, keys };
  }

  const totalWeight = components.reduce((a, c) => a + Math.max(0, c.weight), 0);
  let fixedSum = 0;
  let solveWeight = 0;
  for (const c of components) {
    if (keys.includes(c.key)) solveWeight += Math.max(0, c.weight);
    else {
      const s = effectiveScore(c.score);
      if (s !== null) fixedSum += s * c.weight;
    }
  }
  if (solveWeight <= 0 || totalWeight <= 0) return { status: "no_target", required: null, keys };

  const needRaw = targetScore - 0.05;
  const x = (needRaw * totalWeight - fixedSum) / solveWeight;
  // Làm tròn lên 0.1, rồi kiểm tra lại để tránh sai số số thực
  let req = Math.max(0, Math.ceil(Number((x * 10).toFixed(6))) / 10);
  const check = (v: number) =>
    computeCourseScore(components.map((c) => (keys.includes(c.key) ? { ...c, score: v } : c)));
  while (req <= 10 && (check(req).score ?? 0) < targetScore - 1e-9) req = roundScore(req + 0.1);

  if (req <= 0 && (check(0).score ?? 0) >= targetScore - 1e-9) {
    return { status: "guaranteed", required: 0, keys };
  }
  if (req > 10) return { status: "impossible", required: req, keys };
  return { status: "ok", required: req, keys };
}

// =============================================================================================
// M2. Mục tiêu điểm TBTL với tín chỉ còn lại
// =============================================================================================

export type Scale = 4 | 10;

export interface CpaTargetInput {
  /** điểm TBTL chính thức hiện tại (theo thang `scale`) */
  currentCpa: number;
  /** Số tín chỉ đang được tính vào điểm TBTL */
  gradedCredits: number;
  /** Số tín chỉ còn lại sẽ tính điểm */
  remainingCredits: number;
  target: number;
  scale: Scale;
}

export interface CpaTargetResult {
  status: "ok" | "guaranteed" | "impossible" | "invalid";
  /** Điểm TB cần đạt trên số tín chỉ còn lại */
  requiredAverage: number | null;
  /** điểm TBTL cao nhất / thấp nhất có thể đạt */
  maxAchievable: number;
  minAchievable: number;
}

export function cpaTargetPlan(i: CpaTargetInput): CpaTargetResult {
  const N = Math.max(0, i.gradedCredits);
  const R = Math.max(0, i.remainingCredits);
  const top = i.scale;
  const total = N + R;
  if (R <= 0 || total <= 0) {
    return { status: "invalid", requiredAverage: null, maxAchievable: i.currentCpa, minAchievable: i.currentCpa };
  }
  const maxAchievable = (i.currentCpa * N + top * R) / total;
  const minAchievable = (i.currentCpa * N) / total;
  const required = (i.target * total - i.currentCpa * N) / R;
  const rounded = Math.ceil(Number((required * 100).toFixed(6))) / 100;
  if (required <= 0) return { status: "guaranteed", requiredAverage: 0, maxAchievable, minAchievable };
  if (required > top + 1e-9) return { status: "impossible", requiredAverage: rounded, maxAchievable, minAchievable };
  return { status: "ok", requiredAverage: rounded, maxAchievable, minAchievable };
}

/**
 * Gợi ý tổ hợp điểm chữ (hệ 4) cho `credits` tín chỉ để đạt TB ≥ `requiredAvg4`:
 * dùng hai bậc kề nhau quanh mức cần đạt, ưu tiên ít tín chỉ ở bậc cao nhất.
 */
export function letterMixFor(
  requiredAvg4: number,
  credits: number
): { letter: LetterGrade; credits: number }[] | null {
  const R = Math.round(credits);
  if (R <= 0) return null;
  // Các mức hệ 4 riêng biệt (A+ và A cùng 4.0: dùng A)
  const levels = LETTER_SCALE.filter((x) => x.letter !== "A+").map((x) => ({ letter: x.letter, gpa4: x.gpa4 }));
  if (requiredAvg4 > 4 + 1e-9) return null;
  if (requiredAvg4 <= 0) return [{ letter: "F", credits: R }];
  const exact = levels.find((l) => Math.abs(l.gpa4 - requiredAvg4) < 1e-9);
  if (exact) return [{ letter: exact.letter, credits: R }];
  const high = [...levels].reverse().find((l) => l.gpa4 > requiredAvg4)!;
  const low = levels.find((l) => l.gpa4 < requiredAvg4)!;
  // Số tín chỉ tối thiểu ở bậc cao: high*h + low*(R-h) ≥ req*R
  const h = Math.min(R, Math.max(0, Math.ceil(((requiredAvg4 - low.gpa4) * R) / (high.gpa4 - low.gpa4) - 1e-9)));
  return [
    { letter: high.letter, credits: h },
    { letter: low.letter, credits: R - h },
  ].filter((x) => x.credits > 0);
}

// =============================================================================================
// M3. Dự báo học kỳ
// =============================================================================================

export interface ProjectedCourse {
  credits: number;
  /** Điểm hệ 10 dự kiến (đã làm tròn) */
  score10: number | null;
  /**
   * Môn học lại: lần học cũ đang được tính trong điểm TBTL (bị thay bằng lần này).
   * Ước tính: giả định lần học mới thay hoàn toàn lần cũ.
   */
  replaces?: { credits: number; score10: number | null; gpa4: number } | null;
}

export interface SemesterProjection {
  /** Tín chỉ đã có điểm dự kiến (được tính vào dự báo) */
  semesterCredits: number;
  semesterGpa4: number | null;
  semesterGpa10: number | null;
  cpa4: number;
  cpa10: number | null;
  /** Tín chỉ tính điểm TBTL sau học kỳ */
  gradedAfter: number;
  classificationBefore: string;
  classificationAfter: string;
}

/**
 * điểm TBTL sau học kỳ nếu các môn đang học đạt điểm dự kiến. Môn chưa có điểm dự kiến bị bỏ qua.
 * Gốc là điểm TBTL chính thức hiện tại (hệ 4, và hệ 10 nếu có) trên `gradedCredits` tín chỉ.
 * Môn học lại: bỏ phần đóng góp của lần học cũ rồi cộng lần mới.
 */
export function projectSemester(input: {
  baseCpa4: number;
  baseCpa10: number | null;
  gradedCredits: number;
  courses: ProjectedCourse[];
}): SemesterProjection {
  const counted = input.courses.filter((c) => c.score10 !== null && c.credits > 0);
  const semCredits = counted.reduce((a, c) => a + c.credits, 0);
  const gpa4Of = (s10: number) => letterToGpa4Num(scoreToLetter(s10)) ?? 0;
  const N = Math.max(0, input.gradedCredits);
  let sum4 = input.baseCpa4 * N;
  let sum10 = input.baseCpa10 === null ? null : input.baseCpa10 * N;
  let total = N;
  let semSum4 = 0;
  let semSum10 = 0;
  for (const c of counted) {
    const g4 = gpa4Of(c.score10!);
    semSum4 += g4 * c.credits;
    semSum10 += c.score10! * c.credits;
    const old = c.replaces;
    if (old && old.credits > 0 && total - old.credits >= 0) {
      sum4 -= old.gpa4 * old.credits;
      if (sum10 !== null) sum10 = old.score10 === null ? null : sum10 - old.score10 * old.credits;
      total -= old.credits;
    }
    sum4 += g4 * c.credits;
    if (sum10 !== null) sum10 += c.score10! * c.credits;
    total += c.credits;
  }
  const cpa4 = total > 0 ? sum4 / total : input.baseCpa4;
  const cpa10 = sum10 === null ? null : total > 0 ? sum10 / total : input.baseCpa10;
  return {
    semesterCredits: semCredits,
    semesterGpa4: semCredits > 0 ? semSum4 / semCredits : null,
    semesterGpa10: semCredits > 0 ? semSum10 / semCredits : null,
    cpa4,
    cpa10,
    gradedAfter: total,
    classificationBefore: classify(input.baseCpa4),
    classificationAfter: classify(cpa4),
  };
}
