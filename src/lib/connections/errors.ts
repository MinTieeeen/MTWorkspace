// Mã lỗi dùng chung cho mọi API của workspace (server và giao diện).
//
//   UNAUTHENTICATED  chưa có / hết phiên workspace          → về /login
//   NOT_CONNECTED    chưa nối dịch vụ (myBK, Google HCMUT…)  → khung kết nối tại chỗ
//   MISSING_SCOPE    đã nối Google nhưng thiếu quyền          → nút "Cấp quyền"
//   NEEDS_REAUTH     phiên dịch vụ hỏng, người dùng phải làm lại → nút "Đăng nhập lại"
//   UPSTREAM         dịch vụ bên kia tạm lỗi, hệ thống tự thử lại → dải "dữ liệu đã lưu"
//   UNKNOWN          lỗi khác

export type ConnErrorCode =
  | "UNAUTHENTICATED"
  | "NOT_CONNECTED"
  | "MISSING_SCOPE"
  | "NEEDS_REAUTH"
  | "UPSTREAM"
  | "UNKNOWN";

export const CONN_ERROR_STATUS: Record<ConnErrorCode, number> = {
  UNAUTHENTICATED: 401,
  NOT_CONNECTED: 401,
  MISSING_SCOPE: 403,
  NEEDS_REAUTH: 401,
  UPSTREAM: 502,
  UNKNOWN: 500,
};

/** Mã cần người dùng tự làm gì đó (khác với lỗi tạm thời, hệ thống tự thử lại) */
export function needsUserAction(code: string | null | undefined): boolean {
  return code === "NOT_CONNECTED" || code === "MISSING_SCOPE" || code === "NEEDS_REAUTH";
}
