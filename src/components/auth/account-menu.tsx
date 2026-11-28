"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LogOut, Mail, Plus, Settings2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { startGoogleLink } from "@/lib/auth/links";
import { useConnections } from "@/components/connections/connections-provider";
import { StatusDot } from "@/components/connections/connection-bits";
import { STATE_LABEL, type ConnectionView } from "@/lib/connections/types";

function Avatar({ name, url, size = "h-9 w-9" }: { name: string; url: string | null; size?: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={name} referrerPolicy="no-referrer" className={cn(size, "shrink-0 rounded-full object-cover")} />
  ) : (
    <span
      className={cn(
        size,
        "flex shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground"
      )}
    >
      {name.slice(0, 2).toUpperCase()}
    </span>
  );
}

function Row({ icon, title, c }: { icon: React.ReactNode; title: string; c: ConnectionView }) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground [&>svg]:h-3.5 [&>svg]:w-3.5">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-foreground">{title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {c.state === "CONNECTED" ? c.label ?? STATE_LABEL[c.state] : STATE_LABEL[c.state]}
        </p>
      </div>
      <StatusDot state={c.state} />
    </div>
  );
}

/** Avatar ở header: chấm trạng thái tổng hợp + bảng nhanh các kết nối */
export function AccountMenu() {
  const { data, loading } = useConnections();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Kết quả trả về từ luồng liên kết Google (?auth_error= / ?auth_ok=): báo một lần rồi xóa khỏi URL
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("auth_error");
    const ok = url.searchParams.get("auth_ok");
    if (!code && !ok) return;
    const messages: Record<string, string> = {
      account_in_use: "Tài khoản Google này đã liên kết với người dùng khác",
      oauth_denied: "Bạn đã hủy liên kết tài khoản Google",
      state: "Phiên liên kết đã quá hạn, vui lòng thử lại",
      callback_failed: "Liên kết Google không thành công, vui lòng thử lại",
      scope_denied: "Chưa cấp đủ quyền. Hãy chọn đồng ý cho tất cả quyền trên màn hình của Google",
    };
    if (code) toast.error(messages[code] ?? "Liên kết Google không thành công");
    else if (ok === "linked") toast.success("Đã liên kết tài khoản Google");
    else if (ok === "scope_granted") toast.success("Đã cấp quyền cho workspace");
    url.searchParams.delete("auth_error");
    url.searchParams.delete("auth_ok");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  // Đóng khi bấm ra ngoài hoặc nhấn Esc
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (loading && !data) return <Skeleton className="h-9 w-9 rounded-full" />;
  if (!data) {
    return (
      <Link
        href="/login"
        className="inline-flex h-9 items-center rounded-full border bg-card px-3 text-[13px] font-semibold text-foreground hover:bg-muted/60"
      >
        Đăng nhập
      </Link>
    );
  }

  const { user, connections, overall } = data;
  const google = connections.filter((c) => c.provider === "GOOGLE");
  const mybk = connections.find((c) => c.provider === "MYBK");
  const thesis = connections.find((c) => c.provider === "PROJECT_CSE");

  const logout = async () => {
    const res = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    if (!res?.ok) {
      toast.error("Đăng xuất thất bại, thử lại sau");
      return;
    }
    setOpen(false);
    // Đăng xuất chỉ kết thúc phiên workspace; các kết nối vẫn được giữ cho lần đăng nhập sau
    window.location.assign("/login");
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={overall === "OK" ? "Tài khoản" : "Tài khoản (có kết nối cần chú ý)"}
        className={cn(
          "relative rounded-full ring-offset-2 ring-offset-background transition-shadow hover:ring-2 hover:ring-primary/40",
          open && "ring-2 ring-primary/60"
        )}
      >
        <Avatar name={user.name} url={user.avatarUrl} />
        {overall !== "OK" && (
          <span className="absolute -right-0.5 -top-0.5 flex rounded-full bg-background p-0.5">
            <StatusDot state={overall} pulse />
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-80 origin-top-right overflow-hidden rounded-2xl border bg-card shadow-xl animate-in fade-in zoom-in-95 slide-in-from-top-2 duration-150"
        >
          <div className="flex items-center gap-3 border-b px-4 py-3">
            <Avatar name={user.name} url={user.avatarUrl} size="h-10 w-10" />
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold text-foreground">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.primaryEmail}</p>
            </div>
          </div>

          <div className="space-y-0.5 p-2">
            <p className="px-2 pb-1 pt-1 text-xs font-semibold text-muted-foreground">Kết nối</p>
            {google.map((c) => (
              <Row
                key={c.key}
                icon={<Mail />}
                title={`Google ${c.accountType === "HCMUT" ? "HCMUT" : "cá nhân"}${c.isPrimary ? " · chính" : ""}`}
                c={c}
              />
            ))}
            {mybk && (
              <Row
                icon={
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src="/brand/hcmut.png" alt="" className="h-auto w-6 object-contain dark:brightness-0 dark:invert dark:opacity-80" />
                }
                title="myBK"
                c={mybk}
              />
            )}
            {thesis && (
              <Row
                icon={
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src="/brand/hcmut-cse.png" alt="" className="h-auto w-6 object-contain dark:brightness-0 dark:invert dark:opacity-80" />
                }
                title="Hệ thống đồ án"
                c={thesis}
              />
            )}
          </div>

          <div className="space-y-0.5 border-t p-2">
            <Link
              href="/settings/connections"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Settings2 className="h-4 w-4 text-primary" />
              Quản lý kết nối
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => startGoogleLink()}
              disabled={!data.isGoogleConfigured}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[13px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              <Plus className="h-4 w-4 text-primary" />
              Liên kết thêm tài khoản Google
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={logout}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[13px] font-medium text-danger-fg transition-colors hover:bg-danger/10"
            >
              <LogOut className="h-4 w-4" />
              Đăng xuất
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
