"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { notifyConnectionsChanged } from "@/components/connections/connections-provider";
import type { TelegramLinkView } from "@/lib/telegram/types";
import { TelegramQr } from "./telegram-qr";
import { emitNotificationsChanged } from "./use-notifications";

async function request<T>(url: string, method = "GET"): Promise<T> {
  const res = await fetch(url, { method, cache: "no-store" });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error((body && body.error) || "Đã có lỗi xảy ra");
  return body as T;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "Đã có lỗi xảy ra");

/** Thẻ kết nối Telegram: tạo liên kết, chờ người dùng bấm Start, gửi thử, ngắt */
export function TelegramCard({ onLinkedChange }: { onLinkedChange: (linked: boolean) => void }) {
  const [view, setView] = useState<TelegramLinkView | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<{ url: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState<"link" | "test" | "unlink" | null>(null);
  const [armed, setArmed] = useState(false);

  const load = useCallback(async () => {
    const v = await request<TelegramLinkView>("/api/telegram/link");
    setView(v);
    setFailed(false);
    onLinkedChange(v.status === "ACTIVE");
    return v;
  }, [onLinkedChange]);

  useEffect(() => {
    load().catch(() => setFailed(true));
  }, [load]);

  // Chờ người dùng bấm Start trong Telegram
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(async () => {
      if (Date.now() > Date.parse(pending.expiresAt)) {
        setPending(null);
        toast.error("Liên kết đã hết hạn, hãy tạo lại");
        return;
      }
      const v = await load().catch(() => null);
      if (v?.status === "ACTIVE") {
        setPending(null);
        toast.success("Đã kết nối Telegram");
        notifyConnectionsChanged();
        emitNotificationsChanged();
      }
    }, 3_000);
    return () => clearInterval(t);
  }, [pending, load]);

  const run = async (id: NonNullable<typeof busy>, fn: () => Promise<void>) => {
    setBusy(id);
    try {
      await fn();
    } catch (e) {
      toast.error(message(e));
      // Gửi thử có thể phát hiện bot bị chặn: lấy lại trạng thái
      if (id === "test") await load().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  };

  const connect = () => run("link", async () => setPending(await request("/api/telegram/link", "POST")));
  const test = () =>
    run("test", async () => {
      await request("/api/telegram/test", "POST");
      toast.success("Đã gửi tin thử");
    });
  const unlink = () => {
    if (!armed) return setArmed(true);
    setArmed(false);
    void run("unlink", async () => {
      await request("/api/telegram/link", "DELETE");
      await load();
      toast.success("Đã ngắt kết nối Telegram");
      notifyConnectionsChanged();
      emitNotificationsChanged();
    });
  };

  const active = view?.status === "ACTIVE";
  const who = view?.username ? `@${view.username}` : view?.firstName;

  return (
    <Card className="hover:border-border">
      <CardHeader
        icon={<Send />}
        title="Telegram"
        action={
          view && (
            <Badge tone={active ? "success" : view.status === "BLOCKED" ? "warning" : "neutral"}>
              {active ? "Đã kết nối" : view.status === "BLOCKED" ? "Bot bị chặn" : "Chưa kết nối"}
            </Badge>
          )
        }
      />
      <div className="space-y-3 px-5 py-4 text-[13px] text-muted-foreground">
        {failed ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>Không tải được trạng thái Telegram.</p>
            <Button size="sm" variant="secondary" onClick={() => load().catch(() => setFailed(true))}>
              Thử lại
            </Button>
          </div>
        ) : !view ? (
          <p>Đang tải…</p>
        ) : active ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              Tin được gửi tới <span className="font-medium text-foreground">{who ?? "Telegram của bạn"}</span>.
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" loading={busy === "test"} disabled={busy !== null} onClick={test}>
                Gửi thử
              </Button>
              <Button
                size="sm"
                variant="ghost"
                loading={busy === "unlink"}
                disabled={busy !== null}
                onClick={unlink}
                onBlur={() => setArmed(false)}
                className="text-danger-fg hover:bg-danger/10 hover:text-danger-fg"
              >
                {armed ? "Bấm lại để xác nhận" : "Ngắt kết nối"}
              </Button>
            </div>
          </div>
        ) : !view.configured ? (
          <p>Máy chủ chưa cấu hình bot Telegram.</p>
        ) : pending ? (
          <>
            <div className="flex items-center gap-4">
              <TelegramQr url={pending.url} />
              <p className="min-w-0">
                Mở Telegram rồi bấm Start<span className="hidden sm:inline">, hoặc quét mã bằng điện thoại</span>. Trang này tự cập nhật khi kết nối
                xong. Liên kết dùng một lần, hết hạn sau 10 phút.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={pending.url} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}>
                <ExternalLink className="h-3.5 w-3.5" />
                Mở Telegram
              </a>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  navigator.clipboard.writeText(pending.url).then(
                    () => toast.success("Đã sao chép liên kết"),
                    () => toast.error("Không sao chép được")
                  )
                }
              >
                Sao chép liên kết
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
                Hủy
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 max-w-md">
              {view.status === "BLOCKED"
                ? "Không gửi được tin vì bot bị chặn hoặc cuộc trò chuyện không còn. Bỏ chặn bot trong Telegram rồi kết nối lại."
                : "Nhận thông báo qua Telegram. Khi kết nối, bạn đồng ý để bot gửi các loại tin đã bật bên dưới."}
            </p>
            <Button size="sm" loading={busy === "link"} onClick={connect}>
              Kết nối Telegram
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
