// Thông báo G1: môn vừa có điểm tổng kết, kèm mọi cột điểm thành phần (thuần).
// Chỉ báo khi điểm chữ xuất hiện lần đầu; sửa điểm về sau hay chỉ đổi điểm thành phần thì không báo.

import { SPECIAL_SCORE, isGradedLetter } from "@/lib/grade-scale";
import type { NotifyInput } from "./notify";

export interface GradeSnapshot {
  maHocKy: string;
  maMonHoc: string;
  tenMonHoc: string;
  soTinChi: number;
  diemSo: number | null;
  diemChu: string | null;
  /** JSON điểm thành phần (null nếu không có) */
  componentScoresJson: string | null;
}

/** Một môn trong tin; `result` là điểm đã định dạng, vd "8.5 (A)" */
export interface CourseResult {
  course: string;
  name: string;
  credits: number;
  result: string;
}

/** dataJson của G1: đủ để dựng tin Telegram */
export interface CourseGradeData extends CourseResult {
  semester: string;
  components: { label: string; weight: number; result: string }[];
  failed: boolean;
}

/** "8.5 (A)"; điểm số của MT, DT, RT... là mã đặc biệt của trường nên chỉ hiện điểm chữ */
export function gradeText(score: number | null, letter: string | null): string {
  const l = (letter ?? "").trim().toUpperCase();
  if (!l) return "chưa có điểm";
  return isGradedLetter(l) && score !== null && score <= 10 ? `${score.toFixed(1)} (${l})` : l;
}

function componentText(score: number | null): string {
  if (score === null) return "chưa có điểm";
  if (score === SPECIAL_SCORE.ABSENT) return "vắng thi";
  return Number.isInteger(score) ? score.toFixed(1) : String(score);
}

function parseComponents(json: string | null): { label: string; weight: number; score: number | null }[] {
  try {
    const list = json ? (JSON.parse(json) as { key: string; label?: string; weight?: number; score?: number | null }[]) : [];
    if (!Array.isArray(list)) return [];
    // Bỏ mã viết tắt ở cuối nhãn: "Kiểm tra giữa kỳ (KTR)"
    return list.map((c) => ({ label: (c.label ?? c.key).replace(/\s*\([A-Z]+\)$/, ""), weight: c.weight ?? 0, score: c.score ?? null }));
  } catch {
    return [];
  }
}

/** Một môn trước / sau đồng bộ. `before = null` là môn mới xuất hiện trong bảng điểm. */
export function gradeEvents(before: Pick<GradeSnapshot, "diemChu"> | null, after: GradeSnapshot): NotifyInput[] {
  const letter = (after.diemChu ?? "").trim().toUpperCase();
  if (!letter || before?.diemChu?.trim()) return [];

  // Cột 0% chưa có điểm là cột môn này không dùng
  const parsed = parseComponents(after.componentScoresJson).filter((c) => c.score !== null || c.weight > 0);
  const components = parsed.map((c) => ({ label: c.label, weight: c.weight, result: componentText(c.score) }));
  const data: CourseGradeData = {
    semester: after.maHocKy,
    course: after.maMonHoc,
    name: after.tenMonHoc,
    credits: after.soTinChi,
    result: gradeText(after.diemSo, letter),
    components,
    failed: letter === "F" || parsed.some((c) => c.score === SPECIAL_SCORE.ABSENT),
  };
  return [
    {
      type: "G1",
      title: `Điểm tổng kết ${after.maMonHoc}: ${data.result}`,
      body: [
        after.tenMonHoc,
        ...components.map((c) => `• ${c.label}${c.weight ? ` (${c.weight}%)` : ""}: ${c.result}`),
        ...(data.failed ? ["Không đạt, cần đăng ký học lại."] : []),
      ].join("\n"),
      link: `/academic-results?course=${encodeURIComponent(`${after.maHocKy}:${after.maMonHoc}`)}`,
      data: { ...data },
      dedupeKey: `${after.maHocKy}:${after.maMonHoc}:${after.diemSo ?? ""}:${letter}`,
    },
  ];
}
