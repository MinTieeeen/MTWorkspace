"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Ban, Check, Clock, RefreshCw, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MyBkConnectModal } from "@/components/mybk/mybk-connect-modal";
import { notifyConnectionsChanged, useConnections } from "@/components/connections/connections-provider";
import { CseMark, HcmutMark, StateIcon, syncedLabel } from "@/components/connections/connection-bits";
import {
  OPEN_MYBK_LOGIN,
  STATUS_TONE,
  needsAction,
  useRunner,
  type Item,
} from "@/components/connections/app-items";
import { CATEGORY_LABEL, appHref, type AppDef } from "@/lib/connections/catalog";
import { STATE_LABEL } from "@/lib/connections/types";

// =============================================================================================
// Logo
// =============================================================================================

/** Logo ứng dụng; `className` quyết định chiều cao (vd h-8, h-12) */
export function AppLogo({ app, className }: { app: AppDef; className?: string }) {
  if (app.logo === "hcmut") return <HcmutMark className={className} />;
  if (app.logo === "cse") return <CseMark className={className} />;
  const tile = "flex aspect-square items-center justify-center rounded-xl text-white shadow-sm";
  if (app.logo === "telegram") {
    return (
      <span className={cn(tile, "rounded-full", className)} style={{ background: `hsl(${app.hue})` }}>
        <Send className="h-1/2 w-1/2 -translate-x-[6%]" aria-hidden />
      </span>
    );
  }
  return (
    <span className={cn(tile, className)} style={{ background: `hsl(${app.hue})` }}>
      <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden>
        <text x="20" y="24.5" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">
          {app.name}
        </text>
      </svg>
    </span>
  );
}

// =============================================================================================
// Thẻ ứng dụng ở chợ
// =============================================================================================

export function AppCard({ app, item }: { app: AppDef; item: Item | null }) {
  const { busy, run } = useRunner();
  const soon = app.status === "soon";
  const quick = item && needsAction(item.c) ? item.primary : undefined;

  return (
    <div
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border bg-card transition-all hover:-translate-y-0.5 hover:shadow-lg",
        soon && "opacity-80 hover:opacity-100"
      )}
    >
      <div
        className="flex h-24 items-center px-5"
        style={{ background: `linear-gradient(135deg, hsl(${app.hue} / 0.12), hsl(${app.hue} / 0.03))` }}
      >
        <AppLogo app={app} className="h-11" />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5 pt-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              href={appHref(app)}
              className="font-display text-base font-semibold text-foreground outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
            >
              {app.name}
            </Link>
            <p className="truncate text-xs text-muted-foreground">{app.vendor}</p>
          </div>
          {soon ? (
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
              Sắp có
            </span>
          ) : item ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-muted-foreground">
              <StateIcon state={item.c.state} />
              {STATE_LABEL[item.c.state]}
            </span>
          ) : null}
        </div>
        <p className="line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{app.summary}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <span className="rounded-md bg-muted px-1.5 py-px text-[11px] font-medium text-muted-foreground">
            {CATEGORY_LABEL[app.category]}
          </span>
          {quick && (
            <Button size="sm" className="relative z-10" loading={busy === "q"} onClick={() => run("q", quick.run)}>
              {busy !== "q" && <quick.icon className="h-3.5 w-3.5" />}
              {quick.label}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

// =============================================================================================
// Card trạng thái (cột phải của trang chi tiết)
// =============================================================================================

function PaneTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</h3>;
}

function AccessList({ app, active }: { app: AppDef; active: boolean }) {
  return (
    <>
      <div className="space-y-2">
        <PaneTitle>Workspace được đọc</PaneTitle>
        <ul className="space-y-1.5">
          {app.access.reads.map((r) => (
            <li key={r} className="flex items-start gap-2 text-sm text-foreground">
              <Check className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", active ? "text-success-fg" : "text-muted-foreground/50")} aria-hidden />
              {r}
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-2">
        <PaneTitle>Không bao giờ</PaneTitle>
        <ul className="space-y-1.5">
          {app.access.never.map((r) => (
            <li key={r} className="flex items-start gap-2 text-sm text-muted-foreground">
              <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger-fg/70" aria-hidden />
              {r}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

export function StatusPanel({ app, item }: { app: AppDef; item: Item | null }) {
  const { loading } = useConnections();
  const { busy, run } = useRunner();
  const [armed, setArmed] = useState(false);

  if (app.status === "soon") {
    return (
      <div className="space-y-5">
        <div className="rounded-xl border border-dashed bg-background p-4">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-muted-foreground" aria-hidden />
            <span className="font-display text-base font-semibold text-foreground">Sắp có</span>
          </div>
          <p className="mt-1.5 text-[13px] text-muted-foreground">Ứng dụng đang được phát triển và sẽ sớm có mặt tại đây.</p>
        </div>
        <AccessList app={app} active={false} />
        <Button className="w-full" disabled>
          Sắp ra mắt
        </Button>
      </div>
    );
  }

  if (!item) {
    return loading ? (
      <div className="space-y-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    ) : (
      <p className="text-sm text-muted-foreground">Không tải được trạng thái kết nối.</p>
    );
  }

  const { c, primary, secondary, danger } = item;
  const synced = syncedLabel(c.lastSyncedAt);

  return (
    <div className="space-y-5">
      <div className={cn("rounded-xl border p-4", STATUS_TONE[c.state])}>
        <div className="flex items-center gap-2.5">
          <StateIcon state={c.state} className="[&>svg]:h-5 [&>svg]:w-5" />
          <span className="font-display text-base font-semibold text-foreground">{STATE_LABEL[c.state]}</span>
        </div>
        {item.notice && <p className="mt-1.5 text-[13px] text-foreground/80">{item.notice}</p>}
        {synced && (
          <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
            <RefreshCw className="h-3 w-3" aria-hidden />
            Đồng bộ lúc {synced}
          </p>
        )}
      </div>

      {(primary || secondary) && (
        <div className="space-y-2">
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
        </div>
      )}

      {item.details.length > 0 && (
        <div className="space-y-1">
          <PaneTitle>Thông tin</PaneTitle>
          <dl className="divide-y">
            {item.details.map((d) => (
              <div key={d.label} className="flex min-h-10 items-center justify-between gap-3 py-2 text-sm">
                <dt className="shrink-0 text-muted-foreground">{d.label}</dt>
                <dd className="min-w-0 text-right font-medium text-foreground">{d.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <AccessList app={app} active={c.state !== "NOT_CONNECTED"} />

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
              setArmed(false);
            });
          }}
          className={cn("w-full text-danger-fg hover:bg-danger/10 hover:text-danger-fg", armed && "bg-danger/10")}
        >
          {busy !== "d" && <danger.icon className="h-3.5 w-3.5" />}
          {armed ? "Bấm lại để xác nhận" : danger.label}
        </Button>
      )}
    </div>
  );
}

// =============================================================================================
// Form đăng nhập myBK dùng chung (mở bằng openMyBkLogin() từ bất kỳ đâu trong trang Kết nối)
// =============================================================================================

export function MyBkLoginHost() {
  const { data } = useConnections();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_MYBK_LOGIN, onOpen);
    return () => window.removeEventListener(OPEN_MYBK_LOGIN, onOpen);
  }, []);
  const mybk = data?.connections.find((c) => c.provider === "MYBK");
  return (
    <MyBkConnectModal
      open={open}
      onClose={() => setOpen(false)}
      connectedStudentId={mybk && mybk.state !== "NOT_CONNECTED" ? mybk.label : null}
      lastSyncedAt={mybk?.lastSyncedAt}
      onSuccess={notifyConnectionsChanged}
    />
  );
}
