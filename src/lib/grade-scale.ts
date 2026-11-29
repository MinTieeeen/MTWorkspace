// Thang điểm HCMUT (thuần, dùng được ở client và server).
// Đã kiểm chứng với dữ liệu myBK thật (29/11/2026): điểm tổng kết = TB có trọng số điểm thành phần,
// làm tròn 0.1; ngưỡng điểm chữ bên dưới khớp mọi môn có điểm.

export type LetterGrade = "A+" | "A" | "B+" | "B" | "C+" | "C" | "D+" | "D" | "F";

/** Ngưỡng điểm chữ (hệ 10, từ cao xuống thấp) và quy đổi hệ 4 */
export const LETTER_SCALE: { letter: LetterGrade; min: number; gpa4: number }[] = [
  { letter: "A+", min: 9.5, gpa4: 4.0 },
  { letter: "A", min: 8.5, gpa4: 4.0 },
  { letter: "B+", min: 8.0, gpa4: 3.5 },
  { letter: "B", min: 7.0, gpa4: 3.0 },
  { letter: "C+", min: 6.5, gpa4: 2.5 },
  { letter: "C", min: 5.5, gpa4: 2.0 },
  { letter: "D+", min: 5.0, gpa4: 1.5 },
  { letter: "D", min: 4.0, gpa4: 1.0 },
  { letter: "F", min: 0, gpa4: 0 },
];

/** Mã đặc biệt của myBK */
export const SPECIAL_SCORE = {
  /** Điểm môn: miễn (MT) */
  EXEMPT: 12,
  /** Điểm môn: rút môn (RT) */
  WITHDRAWN: 17,
  /** Điểm môn: đạt (DT) */
  PASSED: 21,
  /** Điểm thành phần: vắng thi */
  ABSENT: 13,
} as const;

/** Môn miễn / đạt: tính tín chỉ tích lũy nhưng không tính vào điểm trung bình */
export function isPassFailLetter(letter: string | null | undefined): boolean {
  const l = (letter ?? "").trim().toUpperCase();
  return l === "MT" || l === "DT";
}

/** Điểm chữ thuộc thang có điểm (A+ … F) */
export function isGradedLetter(letter: string | null | undefined): letter is LetterGrade {
  const l = (letter ?? "").trim().toUpperCase();
  return LETTER_SCALE.some((s) => s.letter === l);
}

/** Làm tròn tới 0.1 (nửa lên), tránh sai số số thực như 8.45 * 10 = 84.4999… */
export function roundScore(x: number): number {
  return Math.round(Number((x * 10).toFixed(6))) / 10;
}

/** Điểm hệ 10 (đã làm tròn) → điểm chữ */
export function scoreToLetter(score10: number): LetterGrade {
  const s = roundScore(score10);
  return (LETTER_SCALE.find((x) => s >= x.min) ?? LETTER_SCALE[LETTER_SCALE.length - 1]).letter;
}

export function letterToGpa4Num(letter: string | null | undefined): number | null {
  const l = (letter ?? "").trim().toUpperCase();
  return LETTER_SCALE.find((x) => x.letter === l)?.gpa4 ?? null;
}

/** Điểm hệ 10 tối thiểu để đạt điểm chữ */
export function minScoreForLetter(letter: LetterGrade): number {
  return LETTER_SCALE.find((x) => x.letter === letter)!.min;
}

// ---------------------------------------------------------------------------------------------
// Xếp loại (hệ 4). Theo quy chế đào tạo; cần đối chiếu khi áp dụng, chưa xét điều kiện hạ bậc.
// ---------------------------------------------------------------------------------------------

export const CLASSIFICATION: { label: string; min: number }[] = [
  { label: "Xuất sắc", min: 3.6 },
  { label: "Giỏi", min: 3.2 },
  { label: "Khá", min: 2.5 },
  { label: "Trung bình", min: 2.0 },
];

export function classify(cpa4: number): string {
  return CLASSIFICATION.find((c) => cpa4 >= c.min)?.label ?? "Dưới trung bình";
}

/** Bậc xếp loại kế tiếp và khoảng cách còn thiếu (null nếu đã ở bậc cao nhất) */
export function nextClassification(cpa4: number): { label: string; min: number; gap: number } | null {
  const higher = [...CLASSIFICATION].reverse().find((c) => c.min > cpa4);
  return higher ? { ...higher, gap: Number((higher.min - cpa4).toFixed(2)) } : null;
}
