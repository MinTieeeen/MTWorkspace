"use client";

// Trạng thái và thao tác của từng kết nối, mô tả theo một khuôn chung (Item) để mọi giao diện
// (thẻ ở chợ, trang chi tiết, popup Google) hiển thị nhất quán.
// Ứng dụng mới có backend: thêm một builder ở đây và đăng ký trong useAppItem.

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  GraduationCap,
  KeyRound,
  LogIn,
  Mail,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { Switch } from "@/components/ui/switch";
import { notifyConnectionsChanged, useConnections } from "@/components/connections/connections-provider";
import { CseMark, HcmutMark, syncedLabel } from "@/components/connections/connection-bits";
import { startGoogleGrant, startGoogleLink } from "@/lib/auth/links";
import type { ConnectionView, ConnectionsPayload } from "@/lib/connections/types";
import type { AppDef } from "@/lib/connections/catalog";

// =============================================================================================
// Gọi API
// =============================================================================================

export async function call(url: string, method: string, body?: unknown): Promise<boolean> {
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

async function refreshMyBk() {
  try {
    const res = await fetch("/api/mybk/transcript", { method: "POST" });
    const j = await res.json().catch(() => null);
    if (!res.ok) toast.error(j?.error ?? "Đồng bộ thất bại");
    else toast.success("Đã đồng bộ myBK");
  } catch {
    toast.error("Lỗi kết nối, vui lòng thử lại");
  } finally {
    window.dispatchEvent(new Event("mt-mybk-updated"));
    notifyConnectionsChanged();
  }
}

/** Đồng bộ đồ án ngay; trường từ chối phiên thì chuyển sang đăng nhập lại Google HCMUT */
async function refreshThesis() {
  try {
    const res = await fetch("/api/thesis?force=1", { cache: "no-store" });
    const j = await res.json().catch(() => null);
    const code = j?.errorCode ?? j?.code;
    if (code === "NEEDS_REAUTH" || code === "NOT_CONNECTED") {
      startGoogleLink({ hint: "hcmut" });
      return;
    }
    if (!res.ok || code) toast.error(j?.warning ?? j?.error ?? "Không đồng bộ được Đồ án");
    else toast.success("Đã đồng bộ Đồ án");
  } catch {
    toast.error("Lỗi kết nối, vui lòng thử lại");
  } finally {
    notifyConnectionsChanged();
  }
}

// =============================================================================================
// Mô tả thống nhất cho mọi kết nối: dòng danh sách và modal chi tiết dùng chung
// =============================================================================================

export interface Action {
  label: string;
  icon: LucideIcon;
  run: () => unknown;
}

export interface Item {
  key: string;
  c: ConnectionView;
  leading: React.ReactNode;
  title: string;
  subtitle: string | null;
  /** Biểu tượng nhỏ cạnh tên (quyền, tài khoản chính…) */
  marks?: React.ReactNode;
  details: { label: string; value: React.ReactNode }[];
  /** Một dòng giải thích ngắn khi trạng thái không ổn */
  notice?: string | null;
  /** Hành động chính: Đăng nhập lại / Kết nối / Làm mới */
  primary?: Action;
  secondary?: Action;
  danger?: Action & { disabled?: string };
}

/** Cần người dùng thao tác ngay: hiện nút trên dòng danh sách */
export const needsAction = (c: ConnectionView) => c.state === "NEEDS_REAUTH" || c.state === "NOT_CONNECTED";

export function Avatar({ text }: { text: string }) {
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-muted font-display text-sm font-bold text-foreground">
      {text.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function CapIcons({ c }: { c: ConnectionView }) {
  return (
    <>
      {CAPS.map(({ key, label, icon: Icon }) => {
        const has = c.capabilities?.includes(key);
        return (
          <span key={key} title={has ? `Đã cấp quyền ${label}` : `Chưa cấp quyền ${label}`}>
            <Icon className={cn("h-3.5 w-3.5", has ? "text-foreground/70" : "text-muted-foreground/30")} aria-hidden />
            <span className="sr-only">{has ? `Có ${label}` : `Không có ${label}`}</span>
          </span>
        );
      })}
    </>
  );
}

export const CAPS = [
  { key: "gmail", label: "Gmail", icon: Mail },
  { key: "calendar", label: "Lịch", icon: CalendarDays },
] as const;

export function googleItem(c: ConnectionView, total: number): Item {
  const hcmut = c.accountType === "HCMUT";
  const relogin = () => startGoogleLink({ hint: hcmut ? "hcmut" : undefined });
  return {
    key: c.key,
    c,
    leading: <Avatar text={c.label ?? "?"} />,
    title: c.label ?? "Google",
    subtitle: null,
    marks: (
      <>
        {c.isPrimary && (
          <span title="Tài khoản chính">
            <Star className="h-3.5 w-3.5 fill-primary text-primary" aria-hidden />
            <span className="sr-only">Tài khoản chính</span>
          </span>
        )}
        {hcmut && (
          <span title="Tài khoản HCMUT">
            <GraduationCap className="h-3.5 w-3.5 text-info-fg" aria-hidden />
            <span className="sr-only">HCMUT</span>
          </span>
        )}
        <CapIcons c={c} />
      </>
    ),
    details: [
      { label: "Loại", value: hcmut ? "HCMUT" : "Cá nhân" },
      {
        label: "Tài khoản chính",
        value: c.isPrimary ? (
          <span className="inline-flex items-center gap-1 text-primary">
            <Star className="h-3.5 w-3.5 fill-primary" />
            Có
          </span>
        ) : (
          "Không"
        ),
      },
      ...CAPS.map(({ key, label, icon: Icon }) => ({
        label,
        value: c.capabilities?.includes(key) ? (
          <span className="inline-flex items-center gap-1 text-success-fg">
            <Icon className="h-3.5 w-3.5" />
            Đã cấp
          </span>
        ) : (
          <button
            type="button"
            onClick={() => startGoogleGrant({ scopes: [key], accountId: c.accountId })}
            className="inline-flex items-center gap-1 rounded-md border border-dashed px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
          >
            <Plus className="h-3 w-3" />
            Cấp quyền
          </button>
        ),
      })),
    ],
    notice: c.state === "NEEDS_REAUTH" ? "Google đã thu hồi phiên, cần đăng nhập lại" : null,
    primary: c.state === "NEEDS_REAUTH" ? { label: "Đăng nhập lại", icon: LogIn, run: relogin } : undefined,
    secondary: !c.isPrimary
      ? {
          label: "Đặt làm chính",
          icon: Star,
          run: async () => {
            if (await call("/api/connections/google/primary", "POST", { accountId: c.accountId })) {
              toast.success("Đã đặt làm tài khoản chính");
            }
          },
        }
      : undefined,
    danger: {
      label: "Gỡ",
      icon: Trash2,
      disabled: total <= 1 ? "Cần giữ ít nhất một tài khoản Google" : undefined,
      run: async () => {
        if (await call(`/api/connections/google/${c.accountId}`, "DELETE")) toast.success("Đã gỡ tài khoản Google");
      },
    },
  };
}

export function mybkItem(c: ConnectionView, openLogin: () => void): Item {
  const connected = c.state !== "NOT_CONNECTED";
  const msg =
    c.state === "NEEDS_REAUTH"
      ? c.lastError === "SSO_CREDENTIALS"
        ? "Mật khẩu SSO đã đổi"
        : "Phiên đã hết hạn"
      : c.state === "BACKOFF" && c.retryAt
      ? `SSO tạm lỗi, thử lại lúc ${syncedLabel(c.retryAt)}`
      : null;
  return {
    key: c.key,
    c,
    leading: <HcmutMark className="h-6 max-w-full" />,
    title: "myBK",
    subtitle: connected ? `MSSV ${c.label}` : null,
    details: connected
      ? [
          { label: "MSSV", value: <span className="font-mono">{c.label}</span> },
          {
            label: "Tự đăng nhập lại",
            value: (
              <Switch
                checked={Boolean(c.backgroundSync)}
                label="Tự động đăng nhập lại khi phiên myBK hết hạn"
                onChange={async (on) => {
                  // Bật cần nhập mật khẩu SSO: mở form đăng nhập
                  if (on) return openLogin();
                  if (await call("/api/connections/mybk", "PATCH", { backgroundSync: false })) {
                    toast.success("Đã tắt và xóa mật khẩu đã lưu");
                  }
                }}
              />
            ),
          },
        ]
      : [],
    notice: msg,
    primary: !connected
      ? { label: "Kết nối", icon: LogIn, run: openLogin }
      : c.state === "NEEDS_REAUTH"
      ? { label: "Đăng nhập lại", icon: LogIn, run: openLogin }
      : { label: "Làm mới", icon: RefreshCw, run: refreshMyBk },
    danger: connected
      ? {
          label: "Ngắt",
          icon: Trash2,
          run: async () => {
            if (await call("/api/connections/mybk", "DELETE")) {
              toast.success("Đã ngắt kết nối myBK");
              window.dispatchEvent(new Event("mt-mybk-updated"));
            }
          },
        }
      : undefined,
  };
}

export function thesisItem(c: ConnectionView, openThesis: () => void): Item {
  const linked = Boolean(c.requires?.[0]?.satisfied);
  return {
    key: c.key,
    c,
    leading: <CseMark className="h-6 max-w-full" />,
    title: "Hệ thống đồ án",
    subtitle: c.label,
    details: linked && c.label
      ? [
          {
            label: "Tài khoản",
            value: (
              <span className="break-words">
                {c.label.split("@")[0]}
                <wbr />@{c.label.split("@")[1]}
              </span>
            ),
          },
        ]
      : [],
    notice: !linked
      ? "Cần liên kết tài khoản Google @hcmut.edu.vn"
      : c.state === "NEEDS_REAUTH"
      ? "Hệ thống đồ án từ chối phiên đăng nhập"
      : null,
    primary: !linked
      ? { label: "Liên kết Google HCMUT", icon: KeyRound, run: () => startGoogleLink({ hint: "hcmut" }) }
      : c.state === "NEEDS_REAUTH"
      ? { label: "Đăng nhập lại", icon: LogIn, run: refreshThesis }
      : { label: "Làm mới", icon: RefreshCw, run: refreshThesis },
    secondary: linked ? { label: "Mở Đồ án", icon: ArrowRight, run: openThesis } : undefined,
  };
}

export function telegramItem(c: ConnectionView, openSettings: () => void): Item {
  const connected = c.state === "CONNECTED";
  return {
    key: c.key,
    c,
    leading: <Avatar text="T" />,
    title: "Telegram",
    subtitle: c.label,
    details: connected && c.label ? [{ label: "Tài khoản", value: c.label }] : [],
    notice: c.lastError === "BLOCKED" ? "Bot bị chặn, cần bỏ chặn rồi kết nối lại" : null,
    primary: connected
      ? { label: "Cài đặt thông báo", icon: Bell, run: openSettings }
      : { label: "Kết nối", icon: LogIn, run: openSettings },
    danger: connected
      ? {
          label: "Ngắt",
          icon: Trash2,
          run: async () => {
            if (await call("/api/telegram/link", "DELETE")) toast.success("Đã ngắt kết nối Telegram");
          },
        }
      : undefined,
  };
}

export function useRunner() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (id: string, fn: () => unknown) => {
    setBusy(id);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

export const STATUS_TONE: Record<ConnectionView["state"], string> = {
  CONNECTED: "border-success/30 bg-success/10",
  NOT_CONNECTED: "border-dashed bg-background",
  BACKOFF: "bg-muted/60",
  MISSING_SCOPE: "border-info/30 bg-info/10",
  NEEDS_REAUTH: "border-warning/40 bg-warning/10",
};

/** Sự kiện mở form đăng nhập myBK (form nằm ở layout trang Kết nối) */
export const OPEN_MYBK_LOGIN = "mt-open-mybk-login";
export const openMyBkLogin = () => window.dispatchEvent(new Event(OPEN_MYBK_LOGIN));

/** Trạng thái + thao tác của một ứng dụng trong danh mục; null nếu chưa có backend / chưa tải */
export function buildAppItem(
  app: AppDef,
  data: ConnectionsPayload | null,
  nav: { openThesis: () => void; openNotificationSettings: () => void }
): Item | null {
  if (!app.provider || !data) return null;
  const c = data.connections.find((x) => x.provider === app.provider);
  if (!c) return null;
  switch (app.provider) {
    case "MYBK":
      return mybkItem(c, openMyBkLogin);
    case "PROJECT_CSE":
      return thesisItem(c, nav.openThesis);
    case "TELEGRAM":
      return telegramItem(c, nav.openNotificationSettings);
    default:
      return null;
  }
}

export function useAppItem(app: AppDef | null): Item | null {
  const { data } = useConnections();
  const router = useRouter();
  return app
    ? buildAppItem(app, data, {
        openThesis: () => router.push("/thesis"),
        openNotificationSettings: () => router.push("/settings/notifications"),
      })
    : null;
}
