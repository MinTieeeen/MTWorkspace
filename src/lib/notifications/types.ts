// Danh mục các trường hợp thông báo (NOTIFICATIONS_PLAN.md mục 5). Thuần, dùng chung client + server.

export type NotificationCategory = "GRADE" | "EXAM" | "TIMETABLE" | "SYSTEM";
export type NotificationSeverity = "low" | "normal" | "high";

export interface NotificationTypeDef {
  category: NotificationCategory;
  severity: NotificationSeverity;
  /** Tên ngắn hiển thị trong cài đặt */
  label: string;
  /** Mô tả một dòng */
  hint: string;
  /** Kênh mặc định */
  inApp: boolean;
  telegram: boolean;
  /** Có thời gian nhắc trước chỉnh được (phút) */
  leadMinutes?: number;
}

export const NOTIFICATION_TYPES = {
  // ---- Điểm số
  G1: { category: "GRADE", severity: "normal", label: "Điểm tổng kết mới", hint: "Môn vừa có điểm tổng kết", inApp: true, telegram: true },
  G2: { category: "GRADE", severity: "high", label: "Điểm tổng kết thay đổi", hint: "Phúc khảo, sửa điểm", inApp: true, telegram: true },
  G3: { category: "GRADE", severity: "low", label: "Điểm thành phần", hint: "Có điểm thành phần mới hoặc thay đổi", inApp: true, telegram: false },
  G4: { category: "GRADE", severity: "high", label: "Trượt môn / vắng thi", hint: "Môn có điểm F hoặc vắng thi", inApp: true, telegram: true },
  G5: { category: "GRADE", severity: "normal", label: "Đủ điểm học kỳ", hint: "GPA học kỳ, điểm TBTL, xếp loại", inApp: true, telegram: true },
  G6: { category: "GRADE", severity: "normal", label: "Xếp loại thay đổi", hint: "Lên hoặc xuống bậc xếp loại", inApp: true, telegram: true },
  // ---- Lịch thi
  E1: { category: "EXAM", severity: "normal", label: "Lịch thi mới", hint: "Môn mới có lịch thi", inApp: true, telegram: true },
  E2: { category: "EXAM", severity: "high", label: "Lịch thi thay đổi", hint: "Đổi ngày, giờ, phòng, cơ sở", inApp: true, telegram: true },
  E3: { category: "EXAM", severity: "high", label: "Lịch thi bị hủy", hint: "Lịch thi không còn trên myBK", inApp: true, telegram: true },
  E4: { category: "EXAM", severity: "normal", label: "Nhắc thi hôm trước", hint: "20:00 ngày trước buổi thi", inApp: true, telegram: true },
  E5: { category: "EXAM", severity: "high", label: "Nhắc trước giờ thi", hint: "Trước giờ thi (mặc định 2 giờ)", inApp: false, telegram: true, leadMinutes: 120 },
  E6: { category: "EXAM", severity: "high", label: "Trùng giờ thi", hint: "Hai môn thi cùng lúc", inApp: true, telegram: true },
  // ---- Thời khóa biểu
  T1: { category: "TIMETABLE", severity: "normal", label: "Thời khóa biểu mới", hint: "TKB học kỳ mới đã có", inApp: true, telegram: true },
  T2: { category: "TIMETABLE", severity: "high", label: "Buổi học thay đổi", hint: "Đổi phòng, tiết, tuần học, giảng viên", inApp: true, telegram: true },
  T3: { category: "TIMETABLE", severity: "normal", label: "Thêm / hủy môn", hint: "Môn được thêm hoặc bỏ khỏi TKB", inApp: true, telegram: true },
  T4: { category: "TIMETABLE", severity: "low", label: "Tóm tắt buổi sáng", hint: "Lịch học trong ngày", inApp: false, telegram: true },
  T5: { category: "TIMETABLE", severity: "normal", label: "Nhắc trước giờ học", hint: "Trước giờ học (mặc định 30 phút)", inApp: false, telegram: true, leadMinutes: 30 },
  T6: { category: "TIMETABLE", severity: "low", label: "Tóm tắt tuần", hint: "Chủ nhật 20:00", inApp: true, telegram: true },
  // ---- Hệ thống
  S1: { category: "SYSTEM", severity: "high", label: "Phiên myBK hết hạn", hint: "Cần đăng nhập lại để tiếp tục đồng bộ", inApp: true, telegram: true },
  S2: { category: "SYSTEM", severity: "low", label: "Liên kết Telegram", hint: "Kết nối / ngắt kết nối Telegram", inApp: true, telegram: true },
  S3: { category: "SYSTEM", severity: "normal", label: "Telegram bị chặn", hint: "Bot bị chặn hoặc cuộc trò chuyện không còn", inApp: true, telegram: false },
  S4: { category: "SYSTEM", severity: "normal", label: "Đồng bộ lỗi", hint: "Đồng bộ ngầm lỗi liên tục quá 24 giờ", inApp: true, telegram: false },
} as const satisfies Record<string, NotificationTypeDef>;

export type NotificationType = keyof typeof NOTIFICATION_TYPES;

export const isNotificationType = (x: unknown): x is NotificationType => typeof x === "string" && x in NOTIFICATION_TYPES;

export const CATEGORY_LABEL: Record<NotificationCategory, string> = {
  GRADE: "Điểm số",
  EXAM: "Lịch thi",
  TIMETABLE: "Thời khóa biểu",
  SYSTEM: "Hệ thống",
};

export const CATEGORIES: NotificationCategory[] = ["GRADE", "EXAM", "TIMETABLE", "SYSTEM"];

/** Thông báo trả về cho client */
export interface NotificationView {
  id: string;
  category: NotificationCategory;
  type: string;
  severity: NotificationSeverity;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface PreferenceView {
  type: NotificationType;
  inApp: boolean;
  telegram: boolean;
  leadMinutes: number | null;
}

export interface SettingsView {
  quietStart: string;
  quietEnd: string;
  hideScores: boolean;
  silentLowPriority: boolean;
  morningDigestAt: string;
}

export const DEFAULT_SETTINGS: SettingsView = {
  quietStart: "22:00",
  quietEnd: "06:30",
  hideScores: false,
  silentLowPriority: true,
  morningDigestAt: "06:30",
};

/** Sự kiện trình duyệt khi thông báo thay đổi (đồng bộ chuông và trang thông báo) */
export const NOTIFICATIONS_CHANGED_EVENT = "mt-notifications-changed";
