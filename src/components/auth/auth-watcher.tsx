"use client";

import { useEffect } from "react";

let redirecting = false;

/** Chuyển về trang đăng nhập, giữ lại trang đang xem; chỉ chạy một lần dù nhiều request cùng lỗi */
export function goToLogin() {
  if (redirecting || typeof window === "undefined") return;
  redirecting = true;
  const here = window.location.pathname + window.location.search;
  const url = here === "/" ? "/login" : `/login?next=${encodeURIComponent(here)}`;
  window.location.assign(url);
}

/**
 * Bắt mọi phản hồi 401 `UNAUTHENTICATED` từ API của workspace (phiên hết hạn giữa chừng)
 * và chuyển về trang đăng nhập. Các lỗi 401 khác (vd chưa kết nối myBK) không bị ảnh hưởng.
 */
export function AuthWatcher() {
  useEffect(() => {
    const original = window.fetch;
    const patched: typeof window.fetch = async (input, init) => {
      const res = await original(input, init);
      if (res.status === 401) {
        const url =
          typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        const sameOriginApi = url.startsWith("/api/") || url.startsWith(`${window.location.origin}/api/`);
        if (sameOriginApi) {
          res
            .clone()
            .json()
            .then((j: { code?: string } | null) => {
              if (j?.code === "UNAUTHENTICATED") goToLogin();
            })
            .catch(() => undefined);
        }
      }
      return res;
    };
    window.fetch = patched;
    return () => {
      if (window.fetch === patched) window.fetch = original;
    };
  }, []);
  return null;
}
