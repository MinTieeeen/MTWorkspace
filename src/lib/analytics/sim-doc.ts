// Kiểu dữ liệu và kiểm tra đầu vào của đợt mô phỏng điểm (dùng chung client + server, thuần).

import { LETTER_SCALE, SPECIAL_SCORE, type LetterGrade } from "@/lib/grade-scale";

export const SIM_PURPOSES = ["FORECAST", "CPA_TARGET"] as const;
export type SimPurpose = (typeof SIM_PURPOSES)[number];

/** CURRENT: TKB kỳ hiện tại · PLANNED: môn CTĐT · IMPROVE: môn CTĐT đã học (học lại) · FREE: tự chọn tự do tự nhập */
export const SIM_COURSE_KINDS = ["CURRENT", "PLANNED", "IMPROVE", "FREE"] as const;
export type SimCourseKind = (typeof SIM_COURSE_KINDS)[number];

/** Điểm người dùng nhập cho một thành phần; `base` = điểm thật trên myBK lúc nhập (null = chưa có) */
export interface SimScore {
  v: number | null;
  base: number | null;
}

export interface SimCustomComponent {
  key: string;
  label: string;
  weight: number;
}

/** Một môn trong đợt: chỉ phần người dùng nhập, điểm thật luôn đọc lại từ myBK */
export interface SimCourseDoc {
  code: string;
  name: string;
  credits: number;
  kind: SimCourseKind;
  /** Môn TKB bị ẩn khỏi đợt */
  removed?: boolean;
  targetLetter?: LetterGrade;
  /** Mục tiêu theo điểm hệ 10 (khi áp dụng mục tiêu điểm TBTL hệ 10); `targetLetter` được ưu tiên */
  targetScore?: number;
  /** Cách nhập: theo điểm thành phần (mặc định) hoặc nhập thẳng điểm tổng kết */
  mode?: "components" | "total";
  /** Điểm tổng kết nhập thẳng (hệ 10) khi `mode = "total"` */
  total?: number | null;
  /** Thành phần tự khai báo (môn không có thành phần trên myBK) */
  custom?: SimCustomComponent[];
  scores: Record<string, SimScore>;
}

export interface SimSettings {
  targetCpa?: number | null;
  targetScale: 4 | 10;
  /** Tín chỉ đang tính điểm TBTL (ước tính, người dùng sửa); null = mặc định */
  gradedCredits?: number | null;
  /** Tín chỉ còn lại đến tốt nghiệp (gồm kỳ này); null = mặc định */
  remainingCredits?: number | null;
  /** Tín chỉ dư ở khối tự chọn (vd tự chọn chuyên ngành) được chuyển sang Tự chọn tự do; mặc định bật */
  transferOverflow?: boolean;
  /** Khối tự chọn (blockId) → mã môn người dùng chọn tính vào khối; không có = tự động theo điểm */
  electiveSelections?: Record<string, string[]>;
  /** Mã môn người dùng xếp vào "Dư" (không chuyển sang Tự chọn tự do) */
  electiveExcess?: string[];
}

/** Một học kỳ trong đợt */
export interface SimSemesterDoc {
  code: string;
  courses: SimCourseDoc[];
}

export interface SimulationDoc {
  id: string;
  name: string;
  purpose: SimPurpose;
  note: string | null;
  /** Học kỳ đầu tiên của đợt */
  semesterCode: string;
  semesters: SimSemesterDoc[];
  settings: SimSettings;
  createdAt: string;
  updatedAt: string;
}

export interface SimulationSummary {
  id: string;
  name: string;
  purpose: SimPurpose;
  semesterCode: string;
  semesterCount: number;
  courseCount: number;
  updatedAt: string;
}

export const PURPOSE_LABEL: Record<SimPurpose, string> = {
  FORECAST: "Dự báo học kỳ",
  CPA_TARGET: "Mục tiêu điểm TBTL",
};

export const SIM_LIMITS = { courses: 30, semesters: 8, components: 12, name: 80, note: 1000 };

export class SimInputError extends Error {
  status = 400;
}

const LETTERS = new Set<string>(LETTER_SCALE.map((l) => l.letter));

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function str(x: unknown, max: number, field: string, required = true): string {
  if (typeof x !== "string") {
    if (!required && (x === undefined || x === null)) return "";
    throw new SimInputError(`Thiếu ${field}`);
  }
  const t = x.trim();
  if (required && !t) throw new SimInputError(`Thiếu ${field}`);
  return t.slice(0, max);
}

function num(x: unknown, min: number, max: number): number | null {
  if (x === null || x === undefined || x === "") return null;
  const n = Number(x);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

/** Điểm hợp lệ: 0–10 làm tròn 0.1, hoặc mã vắng thi */
export function cleanScore(x: unknown): number | null {
  if (x === SPECIAL_SCORE.ABSENT) return SPECIAL_SCORE.ABSENT;
  const n = num(x, 0, 10);
  return n === null ? null : Math.round(n * 10) / 10;
}

function parseCourse(x: unknown): SimCourseDoc {
  if (!isObj(x)) throw new SimInputError("Môn không hợp lệ");
  const code = str(x.code, 20, "mã môn").toUpperCase();
  const kind = SIM_COURSE_KINDS.includes(x.kind as SimCourseKind) ? (x.kind as SimCourseKind) : "PLANNED";
  const scores: Record<string, SimScore> = {};
  if (isObj(x.scores)) {
    for (const [k, v] of Object.entries(x.scores).slice(0, SIM_LIMITS.components * 2)) {
      if (!isObj(v)) continue;
      scores[k.slice(0, 40)] = { v: cleanScore(v.v), base: v.base === null || v.base === undefined ? null : num(v.base, 0, 100) };
    }
  }
  let custom: SimCustomComponent[] | undefined;
  if (Array.isArray(x.custom)) {
    custom = x.custom.slice(0, SIM_LIMITS.components).filter(isObj).map((c, i) => ({
      key: typeof c.key === "string" && c.key ? c.key.slice(0, 40) : `c${i}`,
      label: typeof c.label === "string" ? c.label.trim().slice(0, 40) : "",
      weight: num(c.weight, 0, 100) ?? 0,
    }));
  }
  return {
    code,
    name: str(x.name, 160, "tên môn", false) || code,
    credits: Math.round(num(x.credits, 0, 20) ?? 0),
    kind,
    ...(x.removed === true ? { removed: true } : {}),
    ...(typeof x.targetLetter === "string" && LETTERS.has(x.targetLetter) ? { targetLetter: x.targetLetter as LetterGrade } : {}),
    ...(num(x.targetScore, 0, 10) !== null ? { targetScore: Math.round(num(x.targetScore, 0, 10)! * 10) / 10 } : {}),
    ...(x.mode === "total" ? { mode: "total" as const } : {}),
    ...(cleanScore(x.total) !== null && cleanScore(x.total) !== SPECIAL_SCORE.ABSENT ? { total: cleanScore(x.total) } : {}),
    ...(custom ? { custom } : {}),
    scores,
  };
}

export function parseCourses(x: unknown): SimCourseDoc[] {
  if (!Array.isArray(x)) throw new SimInputError("Danh sách môn không hợp lệ");
  if (x.length > SIM_LIMITS.courses) throw new SimInputError(`Tối đa ${SIM_LIMITS.courses} môn`);
  const seen = new Set<string>();
  return x.map(parseCourse).filter((c) => (seen.has(c.code) ? false : (seen.add(c.code), true)));
}

const SEM_CODE = /^\d{4}[123]$/;

/** Danh sách học kỳ; nhận cả dạng cũ (mảng môn) với `fallbackCode` */
export function parseSemesters(x: unknown, fallbackCode?: string): SimSemesterDoc[] {
  if (!Array.isArray(x)) throw new SimInputError("Danh sách học kỳ không hợp lệ");
  const legacy = x.length > 0 && x.every((it) => isObj(it) && !Array.isArray(it.courses));
  if (legacy) return fallbackCode ? [{ code: fallbackCode, courses: parseCourses(x) }] : [];
  if (x.length > SIM_LIMITS.semesters) throw new SimInputError(`Tối đa ${SIM_LIMITS.semesters} học kỳ`);
  const seenSem = new Set<string>();
  const seenCourse = new Set<string>();
  const out: SimSemesterDoc[] = [];
  for (const it of x) {
    if (!isObj(it)) continue;
    const code = typeof it.code === "string" ? it.code.trim() : "";
    if (!SEM_CODE.test(code)) throw new SimInputError("Mã học kỳ không hợp lệ");
    if (seenSem.has(code)) continue;
    seenSem.add(code);
    // Mỗi môn chỉ xuất hiện ở một học kỳ trong đợt
    const courses = parseCourses(it.courses ?? []).filter((c) => (seenCourse.has(c.code) ? false : (seenCourse.add(c.code), true)));
    out.push({ code, courses });
  }
  return out.sort((a, b) => a.code.localeCompare(b.code));
}

function parseSelections(x: Record<string, unknown>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(x).slice(0, 40)) {
    if (!/^\d{1,12}$/.test(k) || !Array.isArray(v)) continue;
    out[k] = [...new Set(v.filter((c): c is string => typeof c === "string").map((c) => c.trim().toUpperCase().slice(0, 20)))].slice(0, 80);
  }
  return out;
}

export function parseSettings(x: unknown): SimSettings {
  const o = isObj(x) ? x : {};
  const scale = o.targetScale === 10 ? 10 : 4;
  return {
    targetScale: scale,
    targetCpa: num(o.targetCpa, 0, scale),
    gradedCredits: o.gradedCredits === null || o.gradedCredits === undefined ? null : Math.round(num(o.gradedCredits, 0, 400) ?? 0),
    remainingCredits:
      o.remainingCredits === null || o.remainingCredits === undefined ? null : Math.round(num(o.remainingCredits, 0, 400) ?? 0),
    transferOverflow: o.transferOverflow !== false,
    ...(isObj(o.electiveSelections) ? { electiveSelections: parseSelections(o.electiveSelections) } : {}),
    ...(Array.isArray(o.electiveExcess)
      ? {
          electiveExcess: [
            ...new Set(o.electiveExcess.filter((c): c is string => typeof c === "string").map((c) => c.trim().toUpperCase().slice(0, 20))),
          ].slice(0, 80),
        }
      : {}),
  };
}

export interface SimCreateInput {
  name: string;
  purpose: SimPurpose;
  note: string | null;
  semesters: SimSemesterDoc[];
  settings: SimSettings;
}

export type SimPatchInput = Partial<SimCreateInput>;

function requireSemesters(s: SimSemesterDoc[]): SimSemesterDoc[] {
  if (s.length === 0) throw new SimInputError("Cần ít nhất một học kỳ");
  return s;
}

/** Học kỳ kế tiếp: 1 → 2 → Hè → 1 năm sau */
export function nextSemesterCode(code: string): string {
  const y = Number(code.slice(0, 4));
  const t = Number(code.slice(4));
  return t >= 3 ? `${y + 1}1` : `${y}${t + 1}`;
}

const parsePurpose = (x: unknown): SimPurpose => (SIM_PURPOSES.includes(x as SimPurpose) ? (x as SimPurpose) : "FORECAST");

export function parseCreate(x: unknown): SimCreateInput {
  if (!isObj(x)) throw new SimInputError("Dữ liệu không hợp lệ");
  return {
    name: str(x.name, SIM_LIMITS.name, "tên đợt"),
    purpose: parsePurpose(x.purpose),
    note: str(x.note, SIM_LIMITS.note, "ghi chú", false) || null,
    semesters: requireSemesters(parseSemesters(x.semesters ?? [])),
    settings: parseSettings(x.settings),
  };
}

export function parsePatch(x: unknown): SimPatchInput {
  if (!isObj(x)) throw new SimInputError("Dữ liệu không hợp lệ");
  const out: SimPatchInput = {};
  if ("name" in x) out.name = str(x.name, SIM_LIMITS.name, "tên đợt");
  if ("purpose" in x) out.purpose = parsePurpose(x.purpose);
  if ("note" in x) out.note = str(x.note, SIM_LIMITS.note, "ghi chú", false) || null;
  if ("semesters" in x) out.semesters = requireSemesters(parseSemesters(x.semesters));
  if ("settings" in x) out.settings = parseSettings(x.settings);
  return out;
}
