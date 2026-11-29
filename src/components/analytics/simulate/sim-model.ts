// Các phép sửa một môn trong đợt mô phỏng (thuần, trả bản mới).

import type { LetterGrade } from "@/lib/grade-scale";
import type { SimCourseDoc, SimCustomComponent } from "@/lib/analytics/sim-doc";
import type { ResolvedCourse, SimCell } from "@/lib/analytics/sim-engine";

const withScores = (doc: SimCourseDoc, scores: SimCourseDoc["scores"]): SimCourseDoc => ({ ...doc, scores });

/** Ghi điểm cho một ô: ô có điểm thật thì nhớ `base` để biết khi myBK đổi */
export function setCellScore(doc: SimCourseDoc, cell: SimCell, v: number | null): SimCourseDoc {
  const scores = { ...doc.scores };
  if (cell.real === null && v === null) delete scores[cell.key];
  else scores[cell.key] = { v, base: cell.real };
  return withScores(doc, scores);
}

/** Mở khóa ô điểm thật để sửa (bắt đầu từ chính điểm thật) */
export const unlockCell = (doc: SimCourseDoc, cell: SimCell) =>
  withScores(doc, { ...doc.scores, [cell.key]: { v: cell.real, base: cell.real } });

/** Trả ô về điểm thật / bỏ giá trị nhập */
export function revertCell(doc: SimCourseDoc, key: string): SimCourseDoc {
  const scores = { ...doc.scores };
  delete scores[key];
  return withScores(doc, scores);
}

/** Điền mọi ô còn trống bằng `v` */
export function fillEmpty(doc: SimCourseDoc, course: ResolvedCourse, v: number): SimCourseDoc {
  let next = doc;
  for (const c of course.cells) if (c.value === null && c.weight > 0) next = setCellScore(next, c, v);
  return next;
}

export const setTarget = (doc: SimCourseDoc, letter: LetterGrade | null): SimCourseDoc => {
  const { targetLetter: _l, targetScore: _s, ...rest } = doc;
  return letter ? { ...rest, targetLetter: letter } : rest;
};

export const setTargetScore = (doc: SimCourseDoc, score: number | null): SimCourseDoc => {
  const { targetLetter: _l, targetScore: _s, ...rest } = doc;
  return score === null ? rest : { ...rest, targetScore: score };
};

/** Xóa điểm đã nhập và mục tiêu (giữ thành phần tự khai báo) */
export function resetCourse(doc: SimCourseDoc): SimCourseDoc {
  const { targetLetter: _l, targetScore: _s, total: _t, ...rest } = doc;
  return { ...rest, scores: {} };
}

export const customOf = (doc: SimCourseDoc): SimCustomComponent[] => doc.custom ?? [];

export function setCustom(doc: SimCourseDoc, custom: SimCustomComponent[]): SimCourseDoc {
  // Bỏ điểm của thành phần đã xóa
  const keys = new Set(custom.map((c) => c.key));
  const scores = Object.fromEntries(Object.entries(doc.scores).filter(([k]) => keys.has(k)));
  return { ...doc, custom, scores };
}

export const newComponentKey = (custom: SimCustomComponent[]) => {
  let i = custom.length + 1;
  while (custom.some((c) => c.key === `c${i}`)) i++;
  return `c${i}`;
};

/** Đổi cách nhập của môn: theo điểm thành phần / nhập thẳng điểm tổng kết */
export const setMode = (doc: SimCourseDoc, mode: "components" | "total"): SimCourseDoc => {
  const { mode: _m, ...rest } = doc;
  return mode === "total" ? { ...rest, mode: "total" } : rest;
};

export const setTotal = (doc: SimCourseDoc, total: number | null): SimCourseDoc => {
  const { total: _t, ...rest } = doc;
  return total === null ? rest : { ...rest, total };
};
