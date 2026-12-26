"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Plus, Search, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/state";
import { useConnections, useFeatures } from "@/components/connections/connections-provider";
import { StateIcon } from "@/components/connections/connection-bits";
import { buildAppItem, googleItem, type Item } from "@/components/connections/app-items";
import { AppCard, MyBkLoginHost } from "@/components/connections/app-ui";
import { GoogleAccountModal } from "@/components/connections/google-account-modal";
import { startGoogleLink } from "@/lib/auth/links";
import { APPS, CATEGORY_LABEL, type AppCategory, type AppDef } from "@/lib/connections/catalog";

/** Bỏ dấu để tìm kiếm không phân biệt dấu */
const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

type Filter = "all" | AppCategory;
const FILTERS: Filter[] = ["all", "school", "productivity", "notify"];

function GoogleChip({ item, onOpen }: { item: Item; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-w-0 max-w-full items-center gap-2.5 rounded-full border bg-card py-1.5 pl-1.5 pr-3 text-left transition-colors hover:border-primary/40 hover:bg-accent"
    >
      <span className="shrink-0 [&>span]:h-7 [&>span]:w-7 [&>span]:text-xs">{item.leading}</span>
      <span className="min-w-0 truncate text-sm font-medium text-foreground">{item.title}</span>
      {item.c.isPrimary && (
        <span title="Tài khoản chính" className="shrink-0">
          <Star className="h-3.5 w-3.5 fill-primary text-primary" aria-hidden />
          <span className="sr-only">Tài khoản chính</span>
        </span>
      )}
      <StateIcon state={item.c.state} />
    </button>
  );
}

function Grid({ title, apps, items }: { title: string; apps: AppDef[]; items: Map<string, Item | null> }) {
  if (apps.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {apps.map((a) => (
          <AppCard key={a.slug} app={a} item={items.get(a.slug) ?? null} />
        ))}
      </div>
    </section>
  );
}

export function ConnectionsCenter() {
  const router = useRouter();
  const { data, loading, error, refresh } = useConnections();
  const features = useFeatures();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [googleKey, setGoogleKey] = useState<string | null>(null);

  const google = useMemo(() => {
    const list = data?.connections.filter((c) => c.provider === "GOOGLE") ?? [];
    return list.map((c) => googleItem(c, list.length));
  }, [data]);

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-12 w-full max-w-xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-56 w-full" />
          ))}
        </div>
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

  // Ứng dụng người dùng được thấy (ẩn ứng dụng gắn tính năng không đủ điều kiện)
  const visible = APPS.filter((a) => !a.feature || features[a.feature]);
  const items = new Map(
    visible.map(
      (a) =>
        [
          a.slug,
          buildAppItem(a, data, {
            openThesis: () => router.push("/thesis"),
            openNotificationSettings: () => router.push("/settings/notifications"),
          }),
        ] as const
    )
  );

  const q = fold(query.trim());
  const shown = visible.filter(
    (a) =>
      (filter === "all" || a.category === filter) &&
      (!q || fold(`${a.name} ${a.vendor} ${a.summary} ${CATEGORY_LABEL[a.category]}`).includes(q))
  );
  const isConnected = (a: AppDef) => {
    const s = items.get(a.slug)?.c.state;
    return Boolean(s && s !== "NOT_CONNECTED");
  };
  const connected = shown.filter(isConnected);
  // Khám phá: chưa kết nối trước, sắp có sau
  const explore = shown
    .filter((a) => !isConnected(a))
    .sort((a, b) => Number(a.status === "soon") - Number(b.status === "soon"));

  const logout = async () => {
    const res = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    if (!res?.ok) return toast.error("Đăng xuất thất bại, thử lại sau");
    window.location.assign("/login");
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header className="space-y-1.5">
        <div className="flex items-center gap-2">
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">Kết nối</h1>
          <StateIcon state={data.overall} className="mt-1" />
        </div>
        <p className="max-w-2xl text-[15px] text-muted-foreground">
          Nối các dịch vụ bạn đang dùng ở trường để workspace tự gom lịch học, lịch thi, điểm số và đồ án về một chỗ.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tài khoản Google</h2>
        <div className="flex flex-wrap items-center gap-2">
          {google.map((g) => (
            <GoogleChip key={g.key} item={g} onOpen={() => setGoogleKey(g.key)} />
          ))}
          <button
            type="button"
            onClick={() => startGoogleLink()}
            disabled={!data.isGoogleConfigured}
            className="inline-flex items-center gap-1.5 rounded-full border border-dashed px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm tài khoản
          </button>
        </div>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm ứng dụng"
            aria-label="Tìm ứng dụng"
            className="h-10 w-full rounded-xl border bg-card pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary/60 focus:ring-2 focus:ring-ring/30"
          />
        </label>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Danh mục">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors",
                filter === f
                  ? "border-transparent bg-foreground text-background"
                  : "bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {f === "all" ? "Tất cả" : CATEGORY_LABEL[f]}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-8">
        <Grid title="Đã kết nối" apps={connected} items={items} />
        <Grid title="Khám phá" apps={explore} items={items} />
        {shown.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">Không tìm thấy ứng dụng phù hợp.</p>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t pt-4 text-sm">
        <span className="min-w-0 truncate text-muted-foreground">{data.user.name}</span>
        <Button variant="ghost" size="sm" onClick={logout}>
          <LogOut className="h-3.5 w-3.5" />
          Đăng xuất
        </Button>
      </div>

      <GoogleAccountModal item={google.find((g) => g.key === googleKey) ?? null} onClose={() => setGoogleKey(null)} />
      <MyBkLoginHost />
    </div>
  );
}
