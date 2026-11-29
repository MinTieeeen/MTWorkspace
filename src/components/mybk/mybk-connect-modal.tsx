"use client";

import { useEffect, useState } from "react";
import {
  CalendarClock,
  Eye,
  EyeOff,
  FileCheck2,
  GraduationCap,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { notifyConnectionsChanged } from "@/components/connections/connections-provider";

interface MyBkConnectModalProps {
  open: boolean;
  onClose: () => void;
  connectedStudentId?: string | null;
  /** Không còn hiển thị; giữ để tương thích với nơi gọi */
  lastSyncedAt?: string | null;
  onSuccess?: () => void;
}

const FEATURES = [
  { icon: CalendarClock, text: "Thời khóa biểu theo tuần" },
  { icon: FileCheck2, text: "Lịch thi giữa kỳ, cuối kỳ" },
  { icon: GraduationCap, text: "Bảng điểm, GPA, tiến độ CTĐT" },
];

const inputCls =
  "h-11 w-full rounded-xl border bg-background px-3.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary/60 focus:ring-2 focus:ring-ring/30";

function notifyChanged() {
  window.dispatchEvent(new Event("mt-mybk-updated"));
  notifyConnectionsChanged();
}

export function MyBkConnectModal({
  open,
  onClose,
  connectedStudentId,
  onSuccess,
}: MyBkConnectModalProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [storePassword, setStorePassword] = useState(false);
  const [loading, setLoading] = useState<"connect" | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Mỗi lần mở: xóa mật khẩu và lỗi cũ
  useEffect(() => {
    if (!open) return;
    setPassword("");
    setShowPassword(false);
    setError(null);
  }, [open]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Vui lòng nhập tài khoản và mật khẩu SSO");
      return;
    }
    setLoading("connect");
    setError(null);
    try {
      const res = await fetch("/api/connections/mybk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "sso", username: username.trim(), password, storePassword }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || "Kết nối myBK thất bại");
        return;
      }
      setPassword("");
      toast.success("Đã kết nối và đồng bộ myBK");
      notifyChanged();
      onSuccess?.();
      onClose();
    } catch {
      setError("Lỗi kết nối máy chủ, vui lòng thử lại");
    } finally {
      setLoading(null);
    }
  };

  return (
    <Modal open={open} onClose={onClose} panelClassName="max-w-3xl" label="Kết nối SSO HCMUT">
      <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* ===== Nửa trái: nhận diện HCMUT ===== */}
        <aside className="relative flex flex-col gap-6 overflow-hidden border-b bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-6 md:border-b-0 md:border-r md:p-8">
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-primary/10 blur-2xl"
          />
          <div className="relative space-y-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/hcmut.png"
              alt="Trường Đại học Bách khoa - ĐHQG TP.HCM"
              width={4000}
              height={1482}
              className="h-12 w-auto object-contain md:h-14 dark:brightness-0 dark:invert dark:opacity-90"
            />
            <div>
              <h2 className="font-display text-lg font-bold leading-snug text-foreground">
                Đăng nhập myBK
              </h2>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Dùng tài khoản SSO của trường, một lần cho tất cả.
              </p>
            </div>
            <ul className="hidden space-y-2.5 md:block">
              {FEATURES.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2.5 text-[13px] text-foreground">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-sm ring-1 ring-border">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* ===== Nửa phải: form ===== */}
        <section className="relative flex flex-col p-6 md:p-8">
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="absolute right-4 top-4 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>

          <h3 className="pr-8 font-display text-base font-semibold text-foreground">
            {connectedStudentId ? "Đăng nhập lại" : "Tài khoản SSO HCMUT"}
          </h3>

          <form onSubmit={handleConnect} className="mt-4 flex flex-1 flex-col gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground">Tên đăng nhập (BKNetID) *</span>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ví dụ: an.nguyenvan"
                required
                className={inputCls}
                autoFocus
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground">Mật khẩu *</span>
              <span className="relative block">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={cn(inputCls, "pr-11")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>

            <div className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-foreground">
                  Tự động đăng nhập lại khi hết phiên
                </p>
                <p className="text-xs text-muted-foreground">
                  {storePassword
                    ? "Ghi nhớ mật khẩu (đã mã hóa) để dữ liệu luôn tự cập nhật."
                    : "Không ghi nhớ mật khẩu. Khi phiên myBK hết hạn bạn sẽ nhập lại."}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={storePassword}
                aria-label="Tự động đăng nhập lại khi hết phiên"
                onClick={() => setStorePassword((v) => !v)}
                className={cn(
                  "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                  storePassword ? "bg-primary" : "bg-muted-foreground/30"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-5 w-5 rounded-full bg-white shadow transition-transform",
                    storePassword ? "translate-x-5" : "translate-x-0.5"
                  )}
                />
              </button>
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger-fg animate-in fade-in duration-200">
                {error}
              </p>
            )}

            <Button type="submit" className="mt-auto h-11 w-full" loading={loading === "connect"} disabled={loading !== null}>
              {loading === "connect" ? "Đang đăng nhập và đồng bộ…" : connectedStudentId ? "Đăng nhập lại" : "Kết nối"}
            </Button>
          </form>
        </section>
      </div>
    </Modal>
  );
}
