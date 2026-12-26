// Đọc chuỗi tuần học của myBK (thuần, dùng được ngoài mybk-timetable).

/**
 * Parses Bách Khoa's weekSeriesDisplay (e.g. "35|--|37|38|39|40|41|--|43|...")
 * into an array of active calendar week numbers (e.g. [35, 37, 38, 39, 40, 41, 43, ...]).
 */
export function parseActiveWeeks(
  weekSeriesDisplay: string,
  weeksCalendarBegin = 35
): number[] {
  if (!weekSeriesDisplay) return [];
  const tokens = weekSeriesDisplay
    .split("|")
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  const active: number[] = [];
  tokens.forEach((token, idx) => {
    if (token !== "--") {
      const parsed = Number(token);
      if (!Number.isNaN(parsed) && parsed > 0) {
        active.push(parsed);
      } else {
        active.push(weeksCalendarBegin + idx);
      }
    }
  });
  return active;
}
