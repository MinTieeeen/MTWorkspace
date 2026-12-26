"use client";

import { useMemo } from "react";
import { encode } from "uqr";

/** Mã QR của liên kết kết nối, vẽ ngay trên máy (mã dùng một lần không gửi cho dịch vụ nào). Ẩn trên điện thoại */
export function TelegramQr({ url }: { url: string }) {
  const { size, path } = useMemo(() => {
    const qr = encode(url, { border: 2 });
    return { size: qr.size, path: qr.data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join("") };
  }, [url]);
  return (
    // Luôn đen trên trắng, kể cả giao diện tối, để máy ảnh đọc được
    <svg
      role="img"
      aria-label="Mã QR mở bot Telegram"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="hidden h-36 w-36 shrink-0 rounded-lg border bg-white sm:block"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}
