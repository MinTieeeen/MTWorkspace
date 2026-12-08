"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  Globe,
  GraduationCap,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Modal, useRetained } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ErrorState } from "@/components/ui/state";
import { MyBkConnectModal } from "@/components/mybk/mybk-connect-modal";
import {
  notifyConnectionsChanged,
  useConnections,
} from "@/components/connections/connections-provider";
import {
  CseMark,
  HcmutMark,
  StateIcon,
  syncedLabel,
} from "@/components/connections/connection-bits";
import { PreviewFrame, SHOWCASE } from "@/components/connections/connection-showcase";
import { startGoogleGrant, startGoogleLink } from "@/lib/auth/links";
import { STATE_LABEL, type ConnectionView } from "@/lib/connections/types";

// =============================================================================================
// Gọi API
// =============================================================================================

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

interface Action {
  label: string;
  icon: LucideIcon;
  run: () => unknown;
}

interface Item {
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
const needsAction = (c: ConnectionView) => c.state === "NEEDS_REAUTH" || c.state === "NOT_CONNECTED";

function Avatar({ text }: { text: string }) {
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-muted font-display text-sm font-bold text-foreground">
      {text.slice(0, 1).toUpperCase()}
    </span>
  );
}

function CapIcons({ c }: { c: ConnectionView }) {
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

const CAPS = [
  { key: "gmail", label: "Gmail", icon: Mail },
  { key: "calendar", label: "Lịch", icon: CalendarDays },
] as const;

function googleItem(c: ConnectionView, total: number): Item {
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

function mybkItem(c: ConnectionView, openLogin: () => void): Item {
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

function thesisItem(c: ConnectionView, openThesis: () => void): Item {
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

// =============================================================================================
// Giao diện
// =============================================================================================

function useRunner() {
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

function Row({ item, onOpen }: { item: Item; onOpen: () => void }) {
  const { busy, run } = useRunner();
  const { c, primary } = item;
  return (
    <li className="flex items-center gap-2 pr-3 transition-colors hover:bg-muted/40">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left outline-none focus-visible:bg-muted/40"
      >
        <span className="flex h-9 w-16 shrink-0 items-center justify-center">{item.leading}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-foreground">{item.title}</span>
            {item.marks}
          </span>
          {item.subtitle && <span className="block truncate text-xs text-muted-foreground">{item.subtitle}</span>}
        </span>
      </button>
      {needsAction(c) && primary && (
        <Button size="sm" loading={busy === "p"} onClick={() => run("p", primary.run)}>
          {busy !== "p" && <primary.icon className="h-3.5 w-3.5" />}
          {primary.label}
        </Button>
      )}
      <StateIcon state={c.state} />
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50" aria-hidden />
    </li>
  );
}

function HeroMark({ provider }: { provider: ConnectionView["provider"] }) {
  if (provider === "MYBK") return <HcmutMark className="h-10" />;
  if (provider === "PROJECT_CSE") return <CseMark className="h-10" />;
  return (
    <span className="flex h-11 w-11 items-center justify-center rounded-xl border bg-background font-display text-xl font-bold text-foreground shadow-sm">
      G
    </span>
  );
}

/** Nửa trái: giới thiệu kết nối và các tính năng dùng dữ liệu của nó */
function Intro({ provider, onNavigate }: { provider: ConnectionView["provider"]; onNavigate: () => void }) {
  const sc = SHOWCASE[provider];
  const [active, setActive] = useState(0);
  const f = sc.features[Math.min(active, sc.features.length - 1)];
  return (
    <div className="flex flex-col gap-5 p-6 sm:p-7">
      <div className="space-y-3">
        <HeroMark provider={provider} />
        <div>
          <h2 className="font-display text-3xl font-bold tracking-tight text-foreground">{sc.name}</h2>
          <p className="mt-1 text-[15px] font-medium text-foreground/80">{sc.tagline}</p>
        </div>
        <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">{sc.description}</p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
          <Globe className="h-3 w-3" aria-hidden />
          {sc.source}
        </span>
      </div>

      <div className="space-y-3">
        <div role="tablist" aria-label="Tính năng" className="flex flex-wrap gap-1.5">
          {sc.features.map((x, i) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-semibold transition-colors",
                i === active
                  ? "border-transparent text-white"
                  : "bg-background text-muted-foreground hover:text-foreground"
              )}
              style={i === active ? { background: `hsl(${x.hue})` } : undefined}
            >
              <x.icon className="h-3.5 w-3.5" aria-hidden />
              {x.title}
            </button>
          ))}
        </div>

        <PreviewFrame url={`mtworkspace${f.href ?? ""}`} hue={f.hue} image={f.image} alt={f.title}>
          <f.Preview />
        </PreviewFrame>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{f.title}.</span> {f.text}
          </p>
          {f.href && (
            <Link
              href={f.href}
              onClick={onNavigate}
              className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-primary hover:underline"
            >
              Mở trang
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function PaneTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</h3>;
}

const STATUS_TONE: Record<ConnectionView["state"], string> = {
  CONNECTED: "border-success/30 bg-success/10",
  NOT_CONNECTED: "border-dashed bg-background",
  BACKOFF: "bg-muted/60",
  MISSING_SCOPE: "border-info/30 bg-info/10",
  NEEDS_REAUTH: "border-warning/40 bg-warning/10",
};

function ConnectionModal({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const shown = useRetained(item);
  const { busy, run } = useRunner();
  const [armed, setArmed] = useState(false);
  if (!shown) return null;
  const { c, primary, secondary, danger } = shown;
  const synced = syncedLabel(c.lastSyncedAt);
  const sc = SHOWCASE[c.provider];
  const close = () => {
    setArmed(false);
    onClose();
  };

  return (
    <Modal open={Boolean(item)} onClose={close} panelClassName="max-w-5xl" label={sc.name}>
      <Button variant="ghost" size="icon" onClick={close} aria-label="Đóng" className="absolute right-3 top-3 z-10">
        <X className="h-4 w-4" />
      </Button>

      <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_340px] lg:overflow-hidden">
        <div className="min-h-0 lg:overflow-y-auto">
          {/* Đổi kết nối thì về tính năng đầu tiên */}
          <Intro key={c.provider} provider={c.provider} onNavigate={close} />
        </div>

        {/* Nửa phải: trạng thái, quyền, thao tác */}
        <aside className="flex min-h-0 flex-col gap-5 border-t bg-muted/30 p-6 lg:overflow-y-auto lg:pt-14 lg:border-l lg:border-t-0">
          <div className={cn("rounded-xl border p-4", STATUS_TONE[c.state])}>
            <div className="flex items-center gap-2.5">
              <StateIcon state={c.state} className="[&>svg]:h-5 [&>svg]:w-5" />
              <span className="font-display text-base font-semibold text-foreground">{STATE_LABEL[c.state]}</span>
            </div>
            {shown.notice && <p className="mt-1.5 text-[13px] text-foreground/80">{shown.notice}</p>}
            {synced && (
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
                <RefreshCw className="h-3 w-3" aria-hidden />
                Đồng bộ lúc {synced}
              </p>
            )}
          </div>

          {(shown.subtitle || shown.details.length > 0) && (
            <div className="space-y-1">
              <PaneTitle>{c.provider === "GOOGLE" ? "Tài khoản" : "Thông tin"}</PaneTitle>
              <dl className="divide-y">
                {c.provider === "GOOGLE" && (
                  <p className="break-all pb-2 text-sm font-semibold text-foreground">{shown.title}</p>
                )}
                {shown.details.map((d) => (
                  <div key={d.label} className="flex min-h-10 items-center justify-between gap-3 py-2 text-sm">
                    <dt className="shrink-0 text-muted-foreground">{d.label}</dt>
                    <dd className="min-w-0 text-right font-medium text-foreground">{d.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {c.provider !== "GOOGLE" && (
            <div className="space-y-2">
              <PaneTitle>Quyền truy cập · chỉ đọc</PaneTitle>
              <ul className="space-y-1.5">
                {sc.reads.map((r) => (
                  <li key={r} className="flex items-center gap-2 text-sm text-foreground">
                    <Check
                      className={cn("h-3.5 w-3.5", c.state === "NOT_CONNECTED" ? "text-muted-foreground/40" : "text-success-fg")}
                      aria-hidden
                    />
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-auto space-y-2 pt-2">
            {primary && (
              <Button className="w-full" loading={busy === "p"} disabled={busy !== null} onClick={() => run("p", primary.run)}>
                {busy !== "p" && <primary.icon className="h-4 w-4" />}
                {primary.label}
              </Button>
            )}
            {secondary && (
              <Button
                variant="secondary"
                className="w-full"
                loading={busy === "s"}
                disabled={busy !== null}
                onClick={() => run("s", secondary.run)}
              >
                {busy !== "s" && <secondary.icon className="h-4 w-4" />}
                {secondary.label}
              </Button>
            )}
            {danger && (
              <Button
                variant="ghost"
                size="sm"
                disabled={Boolean(danger.disabled) || busy !== null}
                title={danger.disabled}
                loading={busy === "d"}
                onBlur={() => setArmed(false)}
                onClick={() => {
                  if (!armed) return setArmed(true);
                  run("d", async () => {
                    await danger.run();
                    close();
                  });
                }}
                className={cn("w-full text-danger-fg hover:bg-danger/10 hover:text-danger-fg", armed && "bg-danger/10")}
              >
                {busy !== "d" && <danger.icon className="h-3.5 w-3.5" />}
                {armed ? "Bấm lại để xác nhận" : danger.label}
              </Button>
            )}
          </div>
        </aside>
      </div>
    </Modal>
  );
}

function Group({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
        {action}
      </div>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{children}</ul>
    </section>
  );
}

export function ConnectionsCenter() {
  const router = useRouter();
  const { data, loading, error, refresh } = useConnections();
  const [mybkOpen, setMybkOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-28 w-full" />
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
  const thesis = data.connections.find((c) => c.provider === "PROJECT_CSE");

  const openMyBkLogin = () => {
    setSelected(null);
    setMybkOpen(true);
  };

  const googleItems = google.map((c) => googleItem(c, google.length));
  const schoolItems = [
    mybkItem(mybk, openMyBkLogin),
    ...(thesis ? [thesisItem(thesis, () => router.push("/thesis"))] : []),
  ];
  // Luôn lấy từ dữ liệu mới nhất để modal phản ánh đúng trạng thái sau mỗi thao tác
  const current = [...googleItems, ...schoolItems].find((i) => i.key === selected) ?? null;

  const logout = async () => {
    const res = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    if (!res?.ok) return toast.error("Đăng xuất thất bại, thử lại sau");
    window.location.assign("/login");
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="flex items-center gap-2">
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">Kết nối</h1>
        <StateIcon state={data.overall} className="mt-1" />
      </header>

      <div className="mt-stagger space-y-6">
        <Group
          title="Google"
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => startGoogleLink()}
              disabled={!data.isGoogleConfigured}
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm
            </Button>
          }
        >
          {googleItems.map((i) => (
            <Row key={i.key} item={i} onOpen={() => setSelected(i.key)} />
          ))}
        </Group>

        <Group title="Dịch vụ trường">
          {schoolItems.map((i) => (
            <Row key={i.key} item={i} onOpen={() => setSelected(i.key)} />
          ))}
        </Group>

        <div className="flex items-center justify-between gap-3 px-1 text-sm">
          <span className="min-w-0 truncate text-muted-foreground">{data.user.name}</span>
          <Button variant="ghost" size="sm" onClick={logout}>
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </Button>
        </div>
      </div>

      <ConnectionModal item={current} onClose={() => setSelected(null)} />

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
