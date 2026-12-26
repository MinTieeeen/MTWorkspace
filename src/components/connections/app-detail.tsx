"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { Collapse } from "@/components/ui/collapse";
import { AppLogo, MyBkLoginHost, StatusPanel } from "@/components/connections/app-ui";
import { useAppItem } from "@/components/connections/app-items";
import { PREVIEWS, PreviewFrame } from "@/components/connections/previews";
import { CATEGORY_LABEL, findApp, type AppDef, type AppFeature } from "@/lib/connections/catalog";

function FeatureBlock({ f, flip }: { f: AppFeature; flip: boolean }) {
  const Preview = PREVIEWS[f.id];
  return (
    <section className="grid items-center gap-5 2xl:grid-cols-2 2xl:gap-10">
      <div className={cn("max-w-2xl space-y-3", flip && "2xl:order-last")}>
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
          style={{ background: `hsl(${f.hue} / 0.14)`, color: `hsl(${f.hue})` }}
        >
          <f.icon className="h-3.5 w-3.5" aria-hidden />
          {f.title}
        </span>
        <h3 className="font-display text-xl font-bold leading-snug tracking-tight text-foreground">{f.headline}</h3>
        {f.body.map((p) => (
          <p key={p} className="text-[15px] leading-7 text-muted-foreground">
            {p}
          </p>
        ))}
        <ul className="space-y-1.5 pt-1">
          {f.bullets.map((b) => (
            <li key={b} className="flex items-start gap-2 text-sm text-foreground">
              <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: `hsl(${f.hue})` }} aria-hidden />
              {b}
            </li>
          ))}
        </ul>
        {f.href && (
          <Link href={f.href} className="inline-flex items-center gap-1 pt-1 text-sm font-semibold text-primary hover:underline">
            Mở {f.title}
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
      {(Preview || f.image) && (
        <PreviewFrame url={`mtworkspace${f.href ?? ""}`} hue={f.hue} image={f.image} alt={f.title}>
          {Preview && <Preview />}
        </PreviewFrame>
      )}
    </section>
  );
}

function Faq({ app }: { app: AppDef }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-bold tracking-tight text-foreground">Câu hỏi thường gặp</h2>
      <div className="divide-y rounded-xl border">
        {app.faq.map((x, i) => (
          <div key={x.q}>
            <button
              type="button"
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-foreground hover:bg-muted/40"
            >
              {x.q}
              <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open === i && "rotate-180")} />
            </button>
            <Collapse open={open === i}>
              <p className="px-4 pb-4 text-sm leading-relaxed text-muted-foreground">{x.a}</p>
            </Collapse>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AppDetail({ slug }: { slug: string }) {
  const app = findApp(slug);
  const item = useAppItem(app);
  if (!app) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Link
        href="/settings/connections"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Kết nối
      </Link>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Card trái: giới thiệu */}
        <article className="overflow-hidden rounded-2xl border bg-card">
          <header
            className="space-y-4 px-6 py-8 sm:px-10 sm:py-10"
            style={{ background: `linear-gradient(160deg, hsl(${app.hue} / 0.13), hsl(${app.hue} / 0.02) 70%)` }}
          >
            <AppLogo app={app} className="h-14" />
            <div className="space-y-2">
              <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{app.name}</h1>
              <p className="text-sm text-muted-foreground">{app.vendor}</p>
              <p className="max-w-2xl text-lg font-medium leading-snug text-foreground/90">{app.tagline}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-background/80 px-2.5 py-0.5 text-xs font-semibold text-foreground">
                {CATEGORY_LABEL[app.category]}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-background/80 px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                <Globe className="h-3 w-3" aria-hidden />
                {app.source}
              </span>
              {app.status === "soon" && (
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">Sắp có</span>
              )}
            </div>
          </header>

          <div className="space-y-12 px-6 py-8 sm:px-10 sm:py-10">
            <section className="max-w-3xl space-y-4">
              {app.about.map((p) => (
                <p key={p} className="text-[15px] leading-7 text-foreground/85">
                  {p}
                </p>
              ))}
            </section>

            <section className="grid gap-3 sm:grid-cols-3">
              {app.highlights.map((h) => (
                <div key={h.title} className="rounded-xl border bg-muted/20 p-4">
                  <span
                    className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg"
                    style={{ background: `hsl(${app.hue} / 0.12)`, color: `hsl(${app.hue})` }}
                  >
                    <h.icon className="h-[18px] w-[18px]" aria-hidden />
                  </span>
                  <p className="text-sm font-semibold text-foreground">{h.title}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{h.text}</p>
                </div>
              ))}
            </section>

            <div className="space-y-14">
              {app.features.map((f, i) => (
                <FeatureBlock key={f.id} f={f} flip={i % 2 === 1} />
              ))}
            </div>

            <Faq app={app} />
          </div>
        </article>

        {/* Card phải: trạng thái, quyền, thao tác (trên điện thoại hiện trước) */}
        <aside className="order-first rounded-2xl border bg-card p-5 lg:sticky lg:top-20 lg:order-none">
          <StatusPanel app={app} item={item} />
        </aside>
      </div>

      <MyBkLoginHost />
    </div>
  );
}
