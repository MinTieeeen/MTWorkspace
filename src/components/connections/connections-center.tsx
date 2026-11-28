"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Check,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Star,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/state";
import { MyBkConnectModal } from "@/components/mybk/mybk-connect-modal";
import {
  notifyConnectionsChanged,
  useConnections,
} from "@/components/connections/connections-provider";
import {
  CseMark,
  HcmutMark,
  StateBadge,
  StatusDot,
  syncedLabel,
} from "@/components/connections/connection-bits";
import { startGoogleGrant, startGoogleLink } from "@/lib/auth/links";
import type { ConnectionView } from "@/lib/connections/types";

async function call(url: string, method: string, body?: unknown): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const j = await res.json().catch(() => null);
      toast.error(j?.error ?? "Thao tác không thành công");
      return false;
    }
    notifyConnectionsChanged();
    return true;
  } catch {
    toast.error("Lỗi kết nối, vui lòng thử lại");
    return false;
  }
}

function Section({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-foreground">{title}</h2>
          {hint && <p className="text-[13px] text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Nút xóa bấm hai lần để xác nhận */
function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  disabled,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => Promise<unknown>;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={disabled || busy}
      onBlur={() => setArmed(false)}
      onClick={async () => {
        if (!armed) return setArmed(true);
        setBusy(true);
        await onConfirm();
        setBusy(false);
        setArmed(false);
      }}
      className={cn(armed && "bg-danger/10 text-danger-fg hover:bg-danger/15")}
    >
      <Trash2 className="h-3.5 w-3.5" />
      {armed ? confirmLabel : label}
    </Button>
  );
}

const CAPS = [
  { key: "gmail", label: "Gmail", icon: Mail },
  { key: "calendar", label: "Lịch", icon: CalendarDays },
] as const;

function GoogleCard({ c, canRemove }: { c: ConnectionView; canRemove: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-4 py-3.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted font-display text-sm font-bold text-foreground">
        {(c.label ?? "?").slice(0, 1).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="truncate text-sm font-semibold text-foreground">{c.label}</p>
          <Badge tone={c.accountType === "HCMUT" ? "info" : "success"}>
            {c.accountType === "HCMUT" ? "HCMUT" : "Cá nhân"}
          </Badge>
          {c.isPrimary && <Badge tone="primary">Chính</Badge>}
          {c.state !== "CONNECTED" && <StateBadge state={c.state} />}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {CAPS.map(({ key, label, icon: Icon }) => {
            const has = c.capabilities?.includes(key);
            return has ? (
              <span
                key={key}
                className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-px text-xs text-foreground"
                title={`Đã cấp quyền ${label}`}
              >
                <Icon className="h-3 w-3" />
                {label}
              </span>
            ) : (
              <button
                key={key}
                type="button"
                onClick={() => startGoogleGrant({ scopes: [key], accountId: c.accountId })}
                className="inline-flex items-center gap-1 rounded-md border border-dashed px-1.5 py-px text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
                title={`Cho phép workspace dùng ${label} của tài khoản này`}
              >
                <Plus className="h-3 w-3" />
                Cấp quyền {label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex items-center gap-1">
        {c.state === "NEEDS_REAUTH" && (
          <Button size="sm" onClick={() => startGoogleLink({ hint: c.accountType === "HCMUT" ? "hcmut" : undefined })}>
            Đăng nhập lại
          </Button>
        )}
        {!c.isPrimary && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => call("/api/connections/google/primary", "POST", { accountId: c.accountId })}
            title="Dùng làm tài khoản chính"
          >
            <Star className="h-3.5 w-3.5" />
            Đặt làm chính
          </Button>
        )}
        <ConfirmButton
          label="Gỡ"
          confirmLabel="Bấm lại để gỡ"
          disabled={!canRemove}
          onConfirm={async () => {
            if (await call(`/api/connections/google/${c.accountId}`, "DELETE")) toast.success("Đã gỡ tài khoản Google");
          }}
        />
      </div>
    </div>
  );
}

function MyBkCard({ c, onOpen }: { c: ConnectionView; onOpen: () => void }) {
  const [busy, setBusy] = useState(false);
  const connected = c.state !== "NOT_CONNECTED";
  const synced = syncedLabel(c.lastSyncedAt);

  const refresh = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/mybk/transcript", { method: "POST" });
      const j = await res.json().catch(() => null);
      if (!res.ok) toast.error(j?.error ?? "Đồng bộ thất bại");
      else toast.success("Đã đồng bộ dữ liệu myBK");
      window.dispatchEvent(new Event("mt-mybk-updated"));
      notifyConnectionsChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3.5">
        <span className="flex w-24 shrink-0 justify-center">
          <HcmutMark />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-sm font-semibold text-foreground">myBK · SSO HCMUT</p>
            <StateBadge state={c.state} />
          </div>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {connected ? (
              <>
                MSSV <span className="font-mono text-foreground">{c.label}</span>
                {synced && <> · đồng bộ lúc {synced}</>}
              </>
            ) : (
              "Thời khóa biểu, lịch thi, bảng điểm, chương trình đào tạo"
            )}
          </p>
          {c.state === "BACKOFF" && c.retryAt && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Hệ thống SSO tạm không phản hồi, sẽ tự thử lại lúc {syncedLabel(c.retryAt)}.
            </p>
          )}
          {c.state === "NEEDS_REAUTH" && (
            <p className="mt-0.5 text-xs text-warning-fg">
              {c.lastError === "SSO_CREDENTIALS"
                ? "Mật khẩu SSO đã lưu không còn đúng. Đăng nhập lại để tiếp tục đồng bộ."
                : "Phiên myBK đã hết hạn. Đăng nhập lại để cập nhật dữ liệu."}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1">
          {!connected ? (
            <Button size="sm" onClick={onOpen}>
              Kết nối myBK
            </Button>
          ) : c.state === "NEEDS_REAUTH" ? (
            <Button size="sm" onClick={onOpen}>
              Đăng nhập lại
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={refresh} loading={busy}>
              {!busy && <RefreshCw className="h-3.5 w-3.5" />}
              Làm mới
            </Button>
          )}
          {connected && (
            <ConfirmButton
              label="Ngắt"
              confirmLabel="Bấm lại để ngắt"
              onConfirm={async () => {
                if (await call("/api/connections/mybk", "DELETE")) {
                  toast.success("Đã ngắt kết nối myBK");
                  window.dispatchEvent(new Event("mt-mybk-updated"));
                }
              }}
            />
          )}
        </div>
      </div>

      {connected && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/20 px-4 py-3">
          <p className="min-w-0 text-[13px] font-semibold text-foreground">
            Tự động đăng nhập lại khi phiên myBK hết hạn
          </p>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(c.backgroundSync)}
            aria-label="Tự động đăng nhập lại khi phiên myBK hết hạn"
            onClick={async () => {
              if (c.backgroundSync) {
                if (await call("/api/connections/mybk", "PATCH", { backgroundSync: false })) {
                  toast.success("Đã tắt tự động đăng nhập lại và xóa mật khẩu đã lưu");
                }
              } else {
                // Bật cần nhập mật khẩu: mở modal đăng nhập (có ô "Đồng bộ nền")
                onOpen();
              }
            }}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
              c.backgroundSync ? "bg-primary" : "bg-muted-foreground/30"
            )}
          >
            <span
              className={cn(
                "inline-block h-5 w-5 rounded-full bg-white shadow transition-transform",
                c.backgroundSync ? "translate-x-5" : "translate-x-0.5"
              )}
            />
          </button>
        </div>
      )}
    </div>
  );
}

function ThesisCard({ c }: { c: ConnectionView }) {
  const dep = c.requires?.[0];
  const synced = syncedLabel(c.lastSyncedAt);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-4 py-3.5">
      <span className="flex w-24 shrink-0 justify-center">
        <CseMark />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="text-sm font-semibold text-foreground">Hệ thống đồ án (project-cse)</p>
          <StateBadge state={c.state} />
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
          {dep?.satisfied ? (
            <Check className="h-3.5 w-3.5 text-success-fg" />
          ) : (
            <span className="h-3.5 w-3.5 rounded-full border border-dashed border-muted-foreground/60" />
          )}
          Dùng tài khoản Google @hcmut.edu.vn
          {c.label && <span className="font-mono text-foreground">({c.label})</span>}
          {synced && <> · đồng bộ lúc {synced}</>}
        </p>
      </div>
      {dep?.satisfied ? (
        <Link
          href="/thesis"
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"
        >
          Mở Đồ án
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      ) : (
        <Button size="sm" onClick={() => startGoogleLink({ hint: "hcmut" })}>
          Liên kết Google HCMUT
        </Button>
      )}
    </div>
  );
}

export function ConnectionsCenter() {
  const { data, loading, error, refresh } = useConnections();
  const [mybkOpen, setMybkOpen] = useState(false);

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="mx-auto max-w-2xl pt-10">
        <ErrorState title="Không tải được trạng thái kết nối" message={error ?? undefined} onRetry={refresh} />
      </div>
    );
  }

  const google = data.connections.filter((c) => c.provider === "GOOGLE");
  const mybk = data.connections.find((c) => c.provider === "MYBK")!;
  // Chỉ có khi người dùng được dùng tính năng Đồ án
  const thesis = data.connections.find((c) => c.provider === "PROJECT_CSE");

  const logout = async () => {
    const res = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    if (!res?.ok) return toast.error("Đăng xuất thất bại, thử lại sau");
    window.location.assign("/login");
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">Kết nối tài khoản</h1>
          <p className="text-[13px] text-muted-foreground">
            Quản lý các tài khoản và dịch vụ workspace đang dùng.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
          <StatusDot state={data.overall} />
          {data.overall === "OK" ? "Mọi kết nối đều ổn" : "Có kết nối cần chú ý"}
        </span>
      </header>

      <div className="mt-stagger space-y-8">
        <Section
          title="Tài khoản Google"
          hint="Dùng để đăng nhập, đọc Gmail và xuất lịch. Đăng nhập bằng tài khoản nào trong danh sách cũng vào cùng workspace."
          action={
            <Button variant="secondary" size="sm" onClick={() => startGoogleLink()} disabled={!data.isGoogleConfigured}>
              <Plus className="h-3.5 w-3.5" />
              Thêm tài khoản Google
            </Button>
          }
        >
          <div className="space-y-2">
            {google.map((c) => (
              <GoogleCard key={c.key} c={c} canRemove={google.length > 1} />
            ))}
          </div>
          {google.length === 1 && (
            <p className="text-xs text-muted-foreground">Cần giữ ít nhất một tài khoản Google để đăng nhập.</p>
          )}
        </Section>

        <Section
          title="Dịch vụ của trường"
          hint={thesis ? "Dữ liệu học tập và đồ án từ các hệ thống của HCMUT." : "Dữ liệu học tập từ hệ thống của HCMUT."}
        >
          <div className="space-y-2">
            <MyBkCard c={mybk} onOpen={() => setMybkOpen(true)} />
            {thesis && <ThesisCard c={thesis} />}
          </div>
        </Section>

        <Section title="Thông báo" hint="Nhận nhắc lịch thi, điểm mới, cuộc họp qua kênh khác.">
          <div className="flex items-center gap-3 rounded-2xl border border-dashed px-4 py-3.5 text-muted-foreground">
            <span className="text-sm font-medium">Telegram, thông báo đẩy</span>
            <Badge className="ml-auto">Sắp có</Badge>
          </div>
        </Section>

        <Section title="Phiên làm việc">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">{data.user.name}</p>
              <p className="text-[13px] text-muted-foreground">
                Đăng xuất chỉ kết thúc phiên trên trình duyệt này, không gỡ các kết nối ở trên.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={logout}>
              <LogOut className="h-3.5 w-3.5" />
              Đăng xuất
            </Button>
          </div>
        </Section>
      </div>

      <MyBkConnectModal
        open={mybkOpen}
        onClose={() => setMybkOpen(false)}
        connectedStudentId={mybk.state !== "NOT_CONNECTED" ? mybk.label : null}
        lastSyncedAt={mybk.lastSyncedAt}
        onSuccess={notifyConnectionsChanged}
      />
    </div>
  );
}
