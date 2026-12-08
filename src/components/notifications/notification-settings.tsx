"use client";

import { useEffect, useState } from "react";
import { Bell, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/state";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  NOTIFICATION_TYPES,
  type NotificationType,
  type PreferenceView,
  type SettingsView,
} from "@/lib/notifications/types";

type Data = { preferences: PreferenceView[]; settings: SettingsView };

async function save(body: unknown): Promise<Data> {
  const res = await fetch("/api/notifications/preferences", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || "Không lưu được");
  return data as Data;
}

const timeCls =
  "h-9 rounded-lg border bg-background px-2.5 font-mono text-sm text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-ring/30";

/** Cài đặt › Thông báo: loại × kênh, thời gian nhắc, giờ yên lặng, quyền riêng tư. Lưu ngay khi đổi. */
export function NotificationSettingsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const res = await fetch("/api/notifications/preferences", { cache: "no-store" });
      if (!res.ok) throw new Error("Không tải được cài đặt");
      setData((await res.json()) as Data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được cài đặt");
    }
  };
  useEffect(() => {
    void load();
  }, []);

  /** Cập nhật lạc quan rồi lưu; lỗi thì quay lại bản cũ */
  const apply = async (next: Data, body: unknown) => {
    const prev = data;
    setData(next);
    try {
      setData(await save(body));
    } catch (e) {
      setData(prev);
      toast.error(e instanceof Error ? e.message : "Không lưu được");
    }
  };

  const setPref = (type: NotificationType, patch: Partial<PreferenceView>) => {
    if (!data) return;
    const p = { ...data.preferences.find((x) => x.type === type)!, ...patch };
    void apply({ ...data, preferences: data.preferences.map((x) => (x.type === type ? p : x)) }, { preferences: [p] });
  };
  const setSetting = (patch: Partial<SettingsView>) => {
    if (!data) return;
    void apply({ ...data, settings: { ...data.settings, ...patch } }, { settings: patch });
  };

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) {
    return (
      <div className="mx-auto max-w-3xl space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  const s = data.settings;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Kênh Telegram (liên kết ở N4) */}
      <Card className="hover:border-border">
        <CardHeader icon={<Send />} title="Telegram" action={<Badge>Chưa kết nối</Badge>} />
        <p className="px-5 py-4 text-[13px] text-muted-foreground">Kết nối Telegram sẽ có ở bản cập nhật tiếp theo. Tùy chọn kênh Telegram bên dưới được lưu sẵn.</p>
      </Card>

      {/* Loại × kênh */}
      <Card className="hover:border-border">
        <CardHeader icon={<Bell />} title="Loại thông báo" />
        <div className="divide-y">
          {CATEGORIES.map((cat) => {
            const types = (Object.keys(NOTIFICATION_TYPES) as NotificationType[]).filter((t) => NOTIFICATION_TYPES[t].category === cat);
            return (
              <section key={cat} className="px-5 py-4">
                <div className="mb-2 grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-end gap-3">
                  <h3 className="text-[13px] font-semibold text-foreground">{CATEGORY_LABEL[cat]}</h3>
                  <span className="text-center text-xs text-muted-foreground">Trong app</span>
                  <span className="text-center text-xs text-muted-foreground">Telegram</span>
                </div>
                <ul className="space-y-2.5">
                  {types.map((t) => {
                    const def = NOTIFICATION_TYPES[t];
                    const p = data.preferences.find((x) => x.type === t)!;
                    return (
                      <li key={t} className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-center gap-3">
                        <span className="min-w-0">
                          <span className="block text-[13px] text-foreground">{def.label}</span>
                          <span className="block text-xs text-muted-foreground">{def.hint}</span>
                          {"leadMinutes" in def && (
                            <label className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                              Trước
                              <input
                                type="number"
                                min={5}
                                max={1440}
                                step={5}
                                defaultValue={p.leadMinutes ?? undefined}
                                placeholder={`Ví dụ: ${def.leadMinutes}`}
                                aria-label={`Số phút nhắc trước · ${def.label}`}
                                onBlur={(e) => {
                                  const v = e.target.value.trim() === "" ? def.leadMinutes : Number(e.target.value);
                                  if (v !== p.leadMinutes) setPref(t, { leadMinutes: v });
                                }}
                                className="h-7 w-20 rounded-md border bg-background px-2 text-right font-mono text-xs text-foreground outline-none placeholder:font-sans focus:border-primary/60"
                              />
                              phút
                            </label>
                          )}
                        </span>
                        <span className="flex justify-center">
                          <Switch checked={p.inApp} onChange={(v) => setPref(t, { inApp: v })} label={`${def.label} · trong app`} />
                        </span>
                        <span className="flex justify-center">
                          <Switch checked={p.telegram} onChange={(v) => setPref(t, { telegram: v })} label={`${def.label} · Telegram`} />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </Card>

      {/* Thời gian và quyền riêng tư */}
      <Card className="hover:border-border">
        <CardHeader icon={<Bell />} title="Thời gian và quyền riêng tư" />
        <div className="space-y-4 px-5 py-4 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-foreground">Giờ yên lặng *</span>
              <span className="block text-xs text-muted-foreground">Tin thường chờ đến hết giờ yên lặng; tin quan trọng sát giờ vẫn gửi</span>
            </span>
            <span className="flex items-center gap-2">
              <input type="time" required value={s.quietStart} onChange={(e) => e.target.value && setSetting({ quietStart: e.target.value })} aria-label="Bắt đầu giờ yên lặng" className={timeCls} />
              <span className="text-muted-foreground">đến</span>
              <input type="time" required value={s.quietEnd} onChange={(e) => e.target.value && setSetting({ quietEnd: e.target.value })} aria-label="Kết thúc giờ yên lặng" className={timeCls} />
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-foreground">Giờ gửi tóm tắt buổi sáng *</span>
              <span className="block text-xs text-muted-foreground">Lịch học trong ngày</span>
            </span>
            <input type="time" required value={s.morningDigestAt} onChange={(e) => e.target.value && setSetting({ morningDigestAt: e.target.value })} aria-label="Giờ gửi tóm tắt buổi sáng" className={timeCls} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-foreground">Ẩn số điểm trên Telegram</span>
              <span className="block text-xs text-muted-foreground">Chỉ báo có điểm mới, xem điểm trong workspace</span>
            </span>
            <Switch checked={s.hideScores} onChange={(v) => setSetting({ hideScores: v })} label="Ẩn số điểm trên Telegram" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-foreground">Tin ít quan trọng gửi không chuông</span>
              <span className="block text-xs text-muted-foreground">Tóm tắt, điểm thành phần</span>
            </span>
            <Switch checked={s.silentLowPriority} onChange={(v) => setSetting({ silentLowPriority: v })} label="Tin ít quan trọng gửi không chuông" />
          </div>
        </div>
      </Card>
    </div>
  );
}
