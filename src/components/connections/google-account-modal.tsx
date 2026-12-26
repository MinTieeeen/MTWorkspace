"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Modal, useRetained } from "@/components/ui/modal";
import { StateIcon } from "@/components/connections/connection-bits";
import { STATUS_TONE, useRunner, type Item } from "@/components/connections/app-items";
import { STATE_LABEL } from "@/lib/connections/types";

/** Popup nhỏ quản lý một tài khoản Google (không có trang chi tiết riêng) */
export function GoogleAccountModal({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const shown = useRetained(item);
  const { busy, run } = useRunner();
  const [armed, setArmed] = useState(false);
  if (!shown) return null;
  const { c, primary, secondary, danger } = shown;
  const close = () => {
    setArmed(false);
    onClose();
  };

  return (
    <Modal open={Boolean(item)} onClose={close} size="sm" label={`Tài khoản Google ${shown.title}`}>
      <div className="flex items-center gap-3 border-b px-5 py-4">
        {shown.leading}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-muted-foreground">Tài khoản Google</p>
          <p className="break-all text-sm font-semibold text-foreground">{shown.title}</p>
        </div>
        <Button variant="ghost" size="icon" onClick={close} aria-label="Đóng">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="space-y-3 px-5 py-4">
        <div className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm", STATUS_TONE[c.state])}>
          <StateIcon state={c.state} />
          <span className="font-semibold text-foreground">{STATE_LABEL[c.state]}</span>
          {shown.notice && <span className="truncate text-muted-foreground">· {shown.notice}</span>}
        </div>
        <dl className="divide-y">
          {shown.details.map((d) => (
            <div key={d.label} className="flex min-h-10 items-center justify-between gap-3 py-2 text-sm">
              <dt className="text-muted-foreground">{d.label}</dt>
              <dd className="font-medium text-foreground">{d.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t bg-muted/20 px-5 py-3">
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
            className={cn("text-danger-fg hover:bg-danger/10 hover:text-danger-fg", armed && "bg-danger/10")}
          >
            {busy !== "d" && <danger.icon className="h-3.5 w-3.5" />}
            {armed ? "Bấm lại để gỡ" : danger.label}
          </Button>
        )}
        <div className="ml-auto flex items-center gap-2">
          {secondary && (
            <Button variant="secondary" size="sm" loading={busy === "s"} disabled={busy !== null} onClick={() => run("s", secondary.run)}>
              {busy !== "s" && <secondary.icon className="h-3.5 w-3.5" />}
              {secondary.label}
            </Button>
          )}
          {primary && (
            <Button size="sm" loading={busy === "p"} disabled={busy !== null} onClick={() => run("p", primary.run)}>
              {busy !== "p" && <primary.icon className="h-3.5 w-3.5" />}
              {primary.label}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
