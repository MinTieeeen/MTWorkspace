// Giờ yên lặng (thuần, dùng chung trang cài đặt và bộ gửi Telegram). Bắt đầu = kết thúc nghĩa là tắt.

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const isQuietOn = (start: string, end: string) => start !== end;

/** Giờ `time` (HH:mm) có nằm trong khoảng yên lặng không; khoảng có thể qua nửa đêm */
export function isQuietAt(time: string, start: string, end: string): boolean {
  const [t, s, e] = [time, start, end].map(minutes);
  if (s === e) return false;
  return s < e ? t >= s && t < e : t >= s || t < e;
}
