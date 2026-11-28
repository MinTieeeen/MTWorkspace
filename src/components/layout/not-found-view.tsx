"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Hình "404": hai số 4 vẽ bằng nét liền, số 0 ở giữa là vòng tròn có chấm vàng (chấm mốc của logo)
 * chạy quanh như đang tìm đường. Màu theo token nên tự đổi theo chế độ sáng / tối.
 */
function Illustration() {
  return (
    <svg
      viewBox="0 0 560 220"
      role="img"
      aria-label="404"
      className="mx-auto h-auto w-full max-w-[26rem] select-none overflow-visible"
    >
      <defs>
        {/* Chuyển sắc theo chiều dọc, chung cho hai số 4 và số 0 */}
        <linearGradient id="nf-stroke" x1="0" y1="0" x2="0" y2="220" gradientUnits="userSpaceOnUse">
          <stop offset="0.1" stopColor="hsl(var(--primary))" />
          <stop offset="0.9" stopColor="hsl(var(--primary))" stopOpacity="0.35" />
        </linearGradient>
        <radialGradient id="nf-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.22" />
          <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Quầng sáng sau số 0 */}
      <circle cx="280" cy="110" r="120" fill="url(#nf-glow)" />

      {/* Hai số 4: nét liền đầu tròn, cùng kiểu với logo */}
      {["M138 182 V38 L64 136 H172", "M462 182 V38 L388 136 H496"].map((d) => (
        <path
          key={d}
          d={d}
          fill="none"
          stroke="url(#nf-stroke)"
          strokeWidth="26"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}

      {/* Số 0: vòng tròn + vòng nét đứt xoay chậm + chấm mốc chạy quanh */}
      <circle cx="280" cy="110" r="64" fill="none" stroke="url(#nf-stroke)" strokeWidth="26" />
      <g className="nf-spin-slow" style={{ transformOrigin: "280px 110px" }}>
        <circle
          cx="280"
          cy="110"
          r="96"
          fill="none"
          stroke="hsl(var(--muted-foreground))"
          strokeOpacity="0.35"
          strokeWidth="1.5"
          strokeDasharray="2 10"
          strokeLinecap="round"
        />
      </g>
      <g className="nf-orbit" style={{ transformOrigin: "280px 110px" }}>
        <circle cx="280" cy="46" r="13" fill="#fbbf24" />
        <circle cx="280" cy="46" r="22" fill="#fbbf24" opacity="0.18" />
      </g>
    </svg>
  );
}

/**
 * Giao diện "Không tìm thấy trang" dùng chung cho mọi đường dẫn không hợp lệ.
 */
export function NotFoundView({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();

  const goBack = () => {
    if (window.history.length > 1) window.history.back();
    else window.location.assign("/");
  };

  return (
    <div className={cn("mt-page mx-auto w-full max-w-xl text-center", compact && "pt-8")}>
      <Illustration />

      <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
        Lạc đường rồi
      </h1>
      <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-muted-foreground">
        Trang bạn tìm không tồn tại hoặc đã được chuyển đi chỗ khác.
      </p>
      {pathname && pathname !== "/" && (
        <p className="mx-auto mt-4 inline-flex max-w-full items-center rounded-full border bg-card px-3 py-1 font-mono text-xs text-muted-foreground">
          <span className="truncate">{pathname}</span>
        </p>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:bg-primary/90 hover:shadow-md"
        >
          Về Tổng quan
        </Link>
        <button
          type="button"
          onClick={goBack}
          className="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại
        </button>
      </div>
    </div>
  );
}
