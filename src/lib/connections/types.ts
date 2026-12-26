// Kiểu dữ liệu của Trung tâm kết nối (dùng chung server và giao diện).

export type ProviderId = "GOOGLE" | "MYBK" | "PROJECT_CSE" | "TELEGRAM";

export type ConnState =
  | "NOT_CONNECTED"
  | "CONNECTED"
  | "MISSING_SCOPE"
  | "NEEDS_REAUTH"
  | "BACKOFF";

import type { GoogleCapability } from "./scopes";
export type { GoogleCapability };

export interface ConnectionView {
  provider: ProviderId;
  /** Khóa duy nhất trong danh sách (GOOGLE có thể nhiều tài khoản) */
  key: string;
  /** id tài khoản (GOOGLE) */
  accountId?: string;
  /** Email / MSSV / mô tả ngắn */
  label: string | null;
  state: ConnState;
  /** GOOGLE: tài khoản chính, loại HCMUT / cá nhân, quyền đã cấp */
  isPrimary?: boolean;
  accountType?: "HCMUT" | "PERSONAL";
  capabilities?: GoogleCapability[];
  /** MYBK: đang bật đồng bộ nền (lưu mật khẩu mã hóa) */
  backgroundSync?: boolean;
  /** Dịch vụ này cần dịch vụ khác (vd hệ thống đồ án cần Google HCMUT) */
  requires?: { provider: ProviderId; accountType?: "HCMUT"; satisfied: boolean }[];
  lastSyncedAt: string | null;
  /** BACKOFF: thời điểm hệ thống tự thử lại */
  retryAt?: string | null;
  /** Mã lỗi gần nhất (không có nội dung nhạy cảm) */
  lastError?: string | null;
}

export interface ConnectionsPayload {
  user: {
    id: string;
    name: string;
    primaryEmail: string;
    avatarUrl: string | null;
  };
  connections: ConnectionView[];
  /** Trạng thái xấu nhất (để hiện chấm trên avatar) */
  overall: ConnState | "OK";
  isGoogleConfigured: boolean;
  /** Tính năng người dùng được dùng (không kèm lý do) */
  features: { thesis: boolean };
}

/** Thứ tự nghiêm trọng (cao hơn = cần chú ý hơn) */
const SEVERITY: Record<ConnState, number> = {
  CONNECTED: 0,
  NOT_CONNECTED: 1,
  BACKOFF: 2,
  MISSING_SCOPE: 3,
  NEEDS_REAUTH: 4,
};

/** Trạng thái xấu nhất trong các kết nối đã thiết lập (bỏ qua dịch vụ chưa nối) */
export function worstState(list: ConnectionView[]): ConnState | "OK" {
  let worst: ConnState | "OK" = "OK";
  for (const c of list) {
    if (c.state === "NOT_CONNECTED" || c.state === "CONNECTED") continue;
    if (worst === "OK" || SEVERITY[c.state] > SEVERITY[worst]) worst = c.state;
  }
  return worst;
}

export const PROVIDER_LABEL: Record<ProviderId, string> = {
  GOOGLE: "Google",
  MYBK: "myBK",
  PROJECT_CSE: "Hệ thống đồ án",
  TELEGRAM: "Telegram",
};

export const STATE_LABEL: Record<ConnState, string> = {
  NOT_CONNECTED: "Chưa kết nối",
  CONNECTED: "Đã kết nối",
  MISSING_SCOPE: "Thiếu quyền",
  NEEDS_REAUTH: "Cần đăng nhập lại",
  BACKOFF: "Tạm lỗi",
};
