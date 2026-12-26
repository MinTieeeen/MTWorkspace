// G5: học kỳ đã đủ điểm, gửi bảng điểm của mọi môn. Phần thuần; trạng thái lưu qua notice-state.ts.

import { SPECIAL_SCORE, classify } from "@/lib/grade-scale";
import { gradeText, type CourseResult } from "./grade-events";
import type { NotifyInput } from "./notify";
import { semesterLabel } from "./vn-time";

export interface GradeState {
  /** Các học kỳ đã đủ điểm (đã báo, hoặc có sẵn từ lần lấy mốc) */
  completed: string[];
}

export interface TermSnapshot {
  /** Môn trong TKB theo học kỳ: căn cứ để biết học kỳ đã đủ điểm chưa (bảng điểm chỉ có môn đã nhập điểm) */
  timetable: { semester: string; course: string; credits: number }[];
  grades: { semester: string; course: string; name: string; letter: string | null; score: number | null; credits: number }[];
  semesters: { code: string; gpa4: string | null }[];
  cumulative: Cumulative | null;
}

export interface Cumulative {
  value: number;
  /** false: số chính thức của trường, chỉ có một chữ số thập phân */
  precise: boolean;
}

/** dataJson của G5: đủ để dựng tin Telegram */
export interface SemesterGradeData {
  semester: string;
  courses: CourseResult[];
  gpa: string | null;
  /** Điểm TBTL kèm xếp loại, vd "3.25 (Giỏi)" */
  total: string | null;
}

/** Xếp loại, hoặc null khi số đã làm tròn nằm sát ranh giới nên không chắc bậc nào */
export function certainClass(c: Cumulative): string | null {
  if (c.precise) return classify(c.value);
  const low = classify(c.value - 0.05);
  return low === classify(c.value + 0.049) ? low : null;
}

const isTerm = (code: string) => /^\d{5}$/.test(code);
const positive = (x: string | null) => Number(x) > 0;

export function cumulativeText(c: Cumulative): string {
  const cls = certainClass(c);
  return c.value.toFixed(c.precise ? 2 : 1) + (cls ? ` (${cls})` : "");
}

export const courseResults = (grades: TermSnapshot["grades"]): CourseResult[] =>
  [...grades]
    .sort((a, b) => a.course.localeCompare(b.course))
    .map((g) => ({ course: g.course, name: g.name, credits: g.credits, result: gradeText(g.score, g.letter) }));

export function completedSemesters(s: TermSnapshot): string[] {
  const done = (g: TermSnapshot["grades"][number]) => Boolean(g.letter?.trim()) || (g.score !== null && g.score > 10 && g.score !== SPECIAL_SCORE.ABSENT);
  return [...new Set(s.timetable.map((t) => t.semester))].filter((sem) => {
    if (!isTerm(sem) || !positive(s.semesters.find((x) => x.code === sem)?.gpa4 ?? null)) return false;
    const grades = s.grades.filter((g) => g.semester === sem);
    const need = s.timetable.filter((t) => t.semester === sem && t.credits > 0).map((t) => t.course);
    return need.length > 0 && need.every((c) => grades.some((g) => g.course === c)) && grades.every((g) => g.credits <= 0 || done(g));
  });
}

/** `state = null`: lần đầu, chỉ lấy mốc, không báo gì */
export function termEvents(state: GradeState | null, s: TermSnapshot): { events: NotifyInput[]; next: GradeState } {
  const events: NotifyInput[] = [];
  const completed = completedSemesters(s);
  // Học kỳ mới nhất đã có tổng kết (học kỳ đang học có thể đã xuất hiện với GPA "0.0")
  const newest = s.semesters.filter((x) => isTerm(x.code) && positive(x.gpa4)).map((x) => x.code).sort().pop();

  if (state) {
    for (const sem of completed.filter((c) => !state.completed.includes(c))) {
      // TKB học kỳ cũ vừa được tải khi người dùng xem lại: không phải tin mới
      if (sem !== newest) continue;
      const data: SemesterGradeData = {
        semester: sem,
        courses: courseResults(s.grades.filter((g) => g.semester === sem)),
        gpa: s.semesters.find((x) => x.code === sem)!.gpa4,
        total: s.cumulative && cumulativeText(s.cumulative),
      };
      events.push({
        type: "G5",
        title: `Đã đủ điểm ${semesterLabel(sem)}`,
        body: [
          `GPA học kỳ ${data.gpa}${data.total ? `, điểm TBTL ${data.total}` : ""}`,
          ...data.courses.map((c) => `• ${c.course} ${c.name}: ${c.result}`),
        ].join("\n"),
        link: "/academic-results",
        data: { ...data },
        dedupeKey: sem,
      });
    }
  }
  return {
    events,
    next: { completed: [...new Set([...(state?.completed ?? []), ...completed])].sort() },
  };
}
