// Quyền Google của workspace, xin tăng dần:
//   đăng nhập chỉ xin BASE (tên, email); Gmail và Lịch chỉ xin khi người dùng bật tính năng tương ứng.

export type GoogleCapability = "gmail" | "calendar";

export const GOOGLE_BASE_SCOPES = ["openid", "email", "profile"];

export const CAPABILITY_SCOPES: Record<GoogleCapability, string> = {
  gmail: "https://www.googleapis.com/auth/gmail.modify",
  calendar: "https://www.googleapis.com/auth/calendar.events",
};

export const CAPABILITY_LABEL: Record<GoogleCapability, string> = {
  gmail: "Gmail",
  calendar: "Lịch",
};

export function parseCapabilities(raw: string | null | undefined): GoogleCapability[] {
  const out: GoogleCapability[] = [];
  for (const part of (raw ?? "").split(",")) {
    const c = part.trim();
    if ((c === "gmail" || c === "calendar") && !out.includes(c)) out.push(c);
  }
  return out;
}

/** Quyền đã cấp, suy ra từ chuỗi `scope` Google trả về */
export function googleCapabilities(scope: string | null | undefined): GoogleCapability[] {
  const s = scope ?? "";
  const caps: GoogleCapability[] = [];
  if (/auth\/gmail\.(modify|readonly)|mail\.google\.com/.test(s)) caps.push("gmail");
  if (/auth\/calendar(\.events)?\b/.test(s)) caps.push("calendar");
  return caps;
}

export function hasCapability(scope: string | null | undefined, cap: GoogleCapability): boolean {
  return googleCapabilities(scope).includes(cap);
}
