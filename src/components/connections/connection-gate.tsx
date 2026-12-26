"use client";

import { KeyRound, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { HcmutMark } from "@/components/connections/connection-bits";
import { startGoogleLink } from "@/lib/auth/links";
import type { ProviderId } from "@/lib/connections/types";

type GateState = "NOT_CONNECTED" | "NEEDS_REAUTH";

/**
 * Khung kết nối dùng chung khi một trang / widget cần dịch vụ chưa nối hoặc phiên đã hỏng.
 * Mỗi trạng thái có đúng một hành động chính. myBK mang nhận diện HCMUT.
 */
export function ConnectionPrompt({
  provider,
  state,
  what,
  onAction,
  className,
}: {
  provider: Exclude<ProviderId, "TELEGRAM">;
  state: GateState;
  /** Thứ trang cần, vd "lịch thi" */
  what: string;
  /** Hành động chính (myBK: mở modal kết nối); bỏ trống thì dùng mặc định của dịch vụ */
  onAction?: () => void;
  className?: string;
}) {
  const expired = state === "NEEDS_REAUTH";

  const copy = {
    MYBK: {
      title: expired ? "Phiên myBK đã hết hạn" : "Kết nối myBK để xem " + what,
      desc: expired
        ? `Đăng nhập lại SSO HCMUT để cập nhật ${what}. Dữ liệu đã lưu vẫn được giữ.`
        : "Đăng nhập một lần bằng tài khoản SSO HCMUT, dùng chung cho thời khóa biểu, lịch thi, bảng điểm và chương trình đào tạo.",
      action: expired ? "Đăng nhập lại" : "Kết nối myBK",
    },
    GOOGLE: {
      title: expired ? "Cần đăng nhập lại Google" : "Liên kết Google để xem " + what,
      desc: "Tài khoản Google được thêm vào workspace của bạn, không tạo tài khoản mới.",
      action: expired ? "Đăng nhập lại" : "Liên kết Google",
    },
    PROJECT_CSE: {
      title: expired ? "Không đăng nhập được hệ thống đồ án" : "Liên kết Google HCMUT để xem " + what,
      desc: "Hệ thống đồ án của trường dùng tài khoản Google @hcmut.edu.vn.",
      action: "Liên kết Google HCMUT",
    },
  }[provider];

  const run =
    onAction ??
    (() => startGoogleLink(provider === "PROJECT_CSE" ? { hint: "hcmut" } : {}));

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border bg-card px-6 py-10 text-center animate-in fade-in duration-200",
        className
      )}
    >
      {provider === "MYBK" ? (
        <HcmutMark className="h-11" />
      ) : (
        <span
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-xl [&>svg]:h-5 [&>svg]:w-5",
            expired ? "bg-warning/10 text-warning-fg" : "bg-muted text-muted-foreground"
          )}
        >
          <KeyRound />
        </span>
      )}
      <div className="space-y-1">
        <p className="font-display text-sm font-semibold text-foreground">{copy.title}</p>
        <p className="mx-auto max-w-sm text-[13px] text-muted-foreground">{copy.desc}</p>
      </div>
      <Button onClick={run} className={cn(expired && "bg-warning text-white hover:bg-warning/90")}>
        {copy.action}
      </Button>
      {provider === "MYBK" && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5" />
          Mặc định không lưu mật khẩu SSO
        </p>
      )}
    </div>
  );
}
