// Đường dẫn bắt đầu đăng nhập / liên kết Google từ phía giao diện.

/** Trang hiện tại (đường dẫn + query), dùng làm `next` để quay lại sau khi xong */
function currentPath(): string {
  if (typeof window === "undefined") return "/";
  return window.location.pathname + window.location.search;
}

/**
 * Liên kết thêm một tài khoản Google vào người dùng đang đăng nhập, xong quay lại trang hiện tại.
 * `hint: "hcmut"` để Google chỉ gợi ý tài khoản @hcmut.edu.vn.
 */
export function googleLinkUrl(opts: { hint?: "hcmut"; next?: string } = {}): string {
  const sp = new URLSearchParams({ mode: "link", next: opts.next ?? currentPath() });
  if (opts.hint) sp.set("hint", opts.hint);
  return `/api/auth/google?${sp.toString()}`;
}

export function startGoogleLink(opts: { hint?: "hcmut"; next?: string } = {}) {
  window.location.assign(googleLinkUrl(opts));
}

/**
 * Xin thêm quyền Google (Gmail, Lịch) cho một tài khoản đã liên kết, xong quay lại trang hiện tại.
 * Google chỉ hỏi phần quyền còn thiếu; các quyền đã cấp được giữ nguyên.
 */
export function googleGrantUrl(opts: {
  scopes: ("gmail" | "calendar")[];
  accountId?: string;
  next?: string;
}): string {
  const sp = new URLSearchParams({
    mode: "link",
    scopes: opts.scopes.join(","),
    next: opts.next ?? currentPath(),
  });
  if (opts.accountId) sp.set("account", opts.accountId);
  return `/api/auth/google?${sp.toString()}`;
}

export function startGoogleGrant(opts: {
  scopes: ("gmail" | "calendar")[];
  accountId?: string;
  next?: string;
}) {
  window.location.assign(googleGrantUrl(opts));
}
