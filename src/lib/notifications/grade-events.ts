// Phân loại thay đổi điểm giữa hai lần đồng bộ thành các trường hợp thông báo G1–G4 (thuần).

import { createHash } from "node:crypto";
import { SPECIAL_SCORE, isGradedLetter } from "@/lib/grade-scale";
import type { NotifyInput } from "./notify";

export interface GradeSnapshot {
  maHocKy: string;
  maMonHoc: string;
  tenMonHoc: string;
  diemSo: number | null;
  diemChu: string | null;
  /** JSON điểm thành phần (null nếu không có) */
  componentScoresJson: string | null;
}

const letterOf = (s: GradeSnapshot) => (s.diemChu ?? "").trim().toUpperCase();
const fmtScore = (s: GradeSnapshot) => (s.diemSo !== null && s.diemSo <= 10 ? s.diemSo.toFixed(1) : "--");
const shortHash = (x: string | null) => createHash("sha1").update(x ?? "").digest("hex").slice(0, 12);
const link = (s: GradeSnapshot) => `/academic-results?course=${encodeURIComponent(`${s.maHocKy}:${s.maMonHoc}`)}`;

/** Có thành phần vắng thi trong JSON điểm thành phần */
function hasAbsent(json: string | null): boolean {
  if (!json) return false;
  try {
    const arr = JSON.parse(json) as { score?: number | null }[];
    return Array.isArray(arr) && arr.some((c) => c?.score === SPECIAL_SCORE.ABSENT);
  } catch {
    return false;
  }
}

/** Nhãn thành phần đổi (so sánh theo key) để ghi vào nội dung */
function changedComponents(oldJson: string | null, newJson: string | null): string[] {
  const parse = (j: string | null) => {
    try {
      const a = j ? (JSON.parse(j) as { key: string; label?: string; score?: number | null; weight?: number }[]) : [];
      return Array.isArray(a) ? a : [];
    } catch {
      return [];
    }
  };
  const before = new Map(parse(oldJson).map((c) => [c.key, c.score ?? null]));
  return parse(newJson)
    .filter((c) => (c.score ?? null) !== null && (c.score ?? null) !== (before.get(c.key) ?? null))
    .map((c) => {
      const v = c.score === SPECIAL_SCORE.ABSENT ? "vắng thi" : String(c.score);
      return `${c.label ?? c.key} ${v}${c.weight ? ` (${c.weight}%)` : ""}`;
    });
}

/**
 * Một môn trước / sau đồng bộ → các thông báo. `before = null` là môn mới xuất hiện trong bảng điểm.
 * - Có điểm chữ lần đầu: G1 (hoặc G4 nếu F / vắng thi)
 * - Điểm tổng kết / điểm chữ đổi: G2 (hoặc G4 nếu đổi thành F)
 * - Chỉ điểm thành phần đổi: G3
 */
export function gradeEvents(before: GradeSnapshot | null, after: GradeSnapshot): NotifyInput[] {
  const out: NotifyInput[] = [];
  const name = `${after.maMonHoc} ${after.tenMonHoc}`;
  const newLetter = letterOf(after);
  const oldLetter = before ? letterOf(before) : "";
  const hadGrade = Boolean(oldLetter);
  const hasGrade = Boolean(newLetter);
  const fail = newLetter === "F" || (hasGrade && hasAbsent(after.componentScoresJson));
  const key = `${after.maHocKy}:${after.maMonHoc}`;

  if (hasGrade && !hadGrade) {
    const shown = isGradedLetter(newLetter) ? `${fmtScore(after)} (${newLetter})` : newLetter;
    out.push({
      type: fail ? "G4" : "G1",
      title: fail ? `Trượt môn ${after.maMonHoc}` : `Có điểm ${after.maMonHoc}`,
      body: fail ? `${name}: ${shown}. Cần đăng ký học lại.` : `${name}: ${shown}`,
      link: link(after),
      data: { semester: after.maHocKy, course: after.maMonHoc, score: after.diemSo, letter: newLetter },
      dedupeKey: `${key}:${after.diemSo ?? ""}:${newLetter}`,
    });
    return out;
  }

  if (before && hasGrade && (before.diemSo !== after.diemSo || oldLetter !== newLetter)) {
    out.push({
      type: fail ? "G4" : "G2",
      title: fail ? `Trượt môn ${after.maMonHoc}` : `Điểm ${after.maMonHoc} thay đổi`,
      body: `${name}: ${fmtScore(before)} (${oldLetter || "--"}) → ${fmtScore(after)} (${newLetter})`,
      link: link(after),
      data: { semester: after.maHocKy, course: after.maMonHoc, from: before.diemSo, to: after.diemSo },
      dedupeKey: `${key}:${before.diemSo ?? ""}>${after.diemSo ?? ""}:${newLetter}`,
    });
    return out;
  }

  const compChanged = (before?.componentScoresJson ?? null) !== (after.componentScoresJson ?? null);
  if (compChanged && after.componentScoresJson) {
    const parts = changedComponents(before?.componentScoresJson ?? null, after.componentScoresJson);
    if (parts.length === 0) return out;
    out.push({
      type: "G3",
      title: `Điểm thành phần ${after.maMonHoc}`,
      body: `${name}: ${parts.join(" · ")}`,
      link: link(after),
      data: { semester: after.maHocKy, course: after.maMonHoc },
      dedupeKey: `${key}:${shortHash(after.componentScoresJson)}`,
    });
  }
  return out;
}
