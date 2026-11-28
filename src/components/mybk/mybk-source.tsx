"use client";

import { cn } from "@/lib/utils";
import { HcmutMark } from "@/components/connections/connection-bits";

/**
 * Chuẩn hóa thời điểm myBK trả về ("2026-11-20T14:05:00", "20/11/2026 14:05", …)
 * thành "14:05 20/11/2026". Không đổi múi giờ (myBK đã dùng giờ Việt Nam). Không nhận dạng được thì giữ nguyên.
 */
export function formatMyBkTime(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
  if (iso) {
    const [, y, mo, d, h, mi] = iso;
    return h ? `${h}:${mi} ${d}/${mo}/${y}` : `${d}/${mo}/${y}`;
  }
  return s;
}

/** Chân các modal lấy dữ liệu từ myBK: chỉ có logo HCMUT (nhận diện nguồn) */
export function MyBkFooter({ className }: { className?: string }) {
  return (
    <div
      className={cn("flex items-center border-t bg-muted/20 px-6 py-2.5", className)}
      title="Dữ liệu từ myBK"
    >
      <HcmutMark className="h-4 opacity-80" />
    </div>
  );
}

/** Dòng "Cập nhật lần cuối …" đặt ở cuối phần nội dung modal; không có thời điểm thì không hiện */
export function MyBkUpdated({
  at,
  label = "Cập nhật lần cuối",
  className,
}: {
  at: string | null | undefined;
  label?: string;
  className?: string;
}) {
  const text = formatMyBkTime(at);
  if (!text) return null;
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      {label}: <span className="font-mono">{text}</span>
    </p>
  );
}

/** Nút nhỏ "Thêm vào Google Calendar" đặt ở header modal */
export function GoogleCalendarLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-7 items-center gap-1.5 rounded-md bg-primary/10 px-2.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
    >
      <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 2v4M16 2v4M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8M3 10h18M16 19h6M19 16v6" />
      </svg>
      Thêm vào Google Calendar
    </a>
  );
}
