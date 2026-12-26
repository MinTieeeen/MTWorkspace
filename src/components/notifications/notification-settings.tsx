"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Clock } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/state";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { isQuietAt, isQuietOn } from "@/lib/notifications/quiet";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  DEFAULT_SETTINGS,
  NOTIFICATION_TYPES,
  type NotificationType,
  type PreferenceView,
  type SettingsView,
} from "@/lib/notifications/types";
import { TelegramCard } from "./telegram-card";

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
  "h-9 rounded-lg border bg-background px-2.5 font-mono text-sm text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-ring/30 dark:[color-scheme:dark]";

/** Ô giờ: chỉ lưu khi ngừng gõ hoặc rời ô, để giờ gõ dở không bị lưu */
function TimeField({
  value,
  onCommit,
  label,
}: {
  value: string;
  /** Trả về false khi giờ không hợp lệ: ô quay lại giờ cũ */
  onCommit: (v: string) => boolean | void;
  label: string;
}) {
  const [draft, setDraft] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => setDraft(value), [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const commit = (v: string) => {
    clearTimeout(timer.current);
    if (v && v !== value && onCommit(v) === false) setDraft(value);
  };
  return (
    <input
      type="time"
      required
      value={draft}
      aria-label={label}
      onChange={(e) => {
        const v = e.target.value;
        setDraft(v);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => commit(v), 1_500);
      }}
      onBlur={() => {
        commit(draft);
        if (!draft) setDraft(value);
      }}
      className={timeCls}
    />
  );
}

/** Cài đặt › Thông báo: loại × kênh, thời gian nhắc, giờ yên lặng, quyền riêng tư. Lưu ngay khi đổi. */
export function NotificationSettingsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [linked, setLinked] = useState(false);

  /** Bản gần nhất máy chủ xác nhận, để quay lại khi lưu lỗi */
  const saved = useRef<Data | null>(null);
  /** Các lần lưu chạy lần lượt; chỉ lần thay đổi cuối cùng mới được ghi kết quả lên màn hình */
  const queue = useRef<Promise<void>>(Promise.resolve());
  const version = useRef(0);
  const waiting = useRef(0);
  /** Khoảng yên lặng trước khi tắt, để bật lại đúng giờ cũ */
  const lastQuiet = useRef({ quietStart: DEFAULT_SETTINGS.quietStart, quietEnd: DEFAULT_SETTINGS.quietEnd });

  const load = useCallback(async (silent = false) => {
    if (!silent) setError(null);
    const at = version.current;
    try {
      const res = await fetch("/api/notifications/preferences", { cache: "no-store" });
      if (!res.ok) throw new Error("Không tải được cài đặt");
      const fresh = (await res.json()) as Data;
      // Người dùng vừa đổi gì đó trong lúc tải: bản này đã cũ
      if (at !== version.current || waiting.current > 0) return;
      saved.current = fresh;
      setData(fresh);
      setError(null);
    } catch (e) {
      if (!silent) setError(e instanceof Error ? e.message : "Không tải được cài đặt");
    }
  }, []);
  useEffect(() => {
    void load();
    // Quay lại tab: có thể vừa tắt một loại bằng nút trong bot
    const onVisible = () => document.visibilityState === "visible" && void load(true);
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  /** Hiện thay đổi ngay rồi lưu; lỗi thì quay lại bản đã lưu */
  const apply = (change: (d: Data) => Data, body: unknown) => {
    const mine = ++version.current;
    waiting.current++;
    setData((d) => d && change(d));
    queue.current = queue.current.then(async () => {
      try {
        saved.current = await save(body);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Không lưu được");
      } finally {
        waiting.current--;
      }
      if (mine === version.current) setData(saved.current);
    });
  };

  // Chỉ gửi phần thay đổi, để không ghi đè lựa chọn vừa đổi ở nơi khác
  const setPref = (type: NotificationType, patch: Partial<PreferenceView>) =>
    apply(
      (d) => ({ ...d, preferences: d.preferences.map((x) => (x.type === type ? { ...x, ...patch } : x)) }),
      { preferences: [{ type, ...patch }] }
    );
  const setSetting = (patch: Partial<SettingsView>) =>
    apply((d) => ({ ...d, settings: { ...d.settings, ...patch } }), { settings: patch });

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
  const quietOn = isQuietOn(s.quietStart, s.quietEnd);
  const toggleQuiet = (on: boolean) => {
    if (!on) lastQuiet.current = { quietStart: s.quietStart, quietEnd: s.quietEnd };
    setSetting(on ? lastQuiet.current : { quietStart: "00:00", quietEnd: "00:00" });
  };
  const setQuiet = (patch: Partial<Pick<SettingsView, "quietStart" | "quietEnd">>) => {
    const next = { ...s, ...patch };
    if (isQuietOn(next.quietStart, next.quietEnd)) return setSetting(patch);
    toast.error("Giờ bắt đầu và kết thúc phải khác nhau");
    return false;
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <TelegramCard onLinkedChange={setLinked} />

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
                                key={p.leadMinutes}
                                defaultValue={p.leadMinutes ?? undefined}
                                placeholder={`Ví dụ: ${def.leadMinutes}`}
                                aria-label={`Số phút nhắc trước · ${def.label}`}
                                onBlur={(e) => {
                                  const v = Math.round(Math.min(1440, Math.max(5, Number(e.target.value) || def.leadMinutes)));
                                  e.target.value = String(v);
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
                          <Switch checked={linked && p.telegram} disabled={!linked} onChange={(v) => setPref(t, { telegram: v })} label={`${def.label} · Telegram`} />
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
        <CardHeader icon={<Clock />} title="Thời gian và quyền riêng tư" />
        <div className="space-y-4 px-5 py-4 text-[13px]">
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-foreground">Giờ yên lặng trên Telegram</span>
              <span className="block text-xs text-muted-foreground">Tin thường chờ đến hết giờ yên lặng; tin quan trọng sát giờ vẫn gửi</span>
            </span>
            <Switch checked={quietOn} onChange={toggleQuiet} label="Giờ yên lặng trên Telegram" />
          </div>
          {quietOn && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-foreground">Khoảng yên lặng *</span>
              <span className="flex items-center gap-2">
                <TimeField value={s.quietStart} onCommit={(v) => setQuiet({ quietStart: v })} label="Bắt đầu giờ yên lặng" />
                <span className="text-muted-foreground">đến</span>
                <TimeField value={s.quietEnd} onCommit={(v) => setQuiet({ quietEnd: v })} label="Kết thúc giờ yên lặng" />
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-foreground">Giờ gửi tóm tắt buổi sáng *</span>
              <span className="block text-xs text-muted-foreground">
                {isQuietAt(s.morningDigestAt, s.quietStart, s.quietEnd)
                  ? `Đang nằm trong giờ yên lặng nên tin Telegram sẽ tới lúc ${s.quietEnd}`
                  : "Lịch học và lịch thi trong ngày"}
              </span>
            </span>
            <TimeField value={s.morningDigestAt} onCommit={(v) => setSetting({ morningDigestAt: v })} label="Giờ gửi tóm tắt buổi sáng" />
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
              <span className="block text-xs text-muted-foreground">Tóm tắt buổi sáng, tóm tắt tuần</span>
            </span>
            <Switch checked={s.silentLowPriority} onChange={(v) => setSetting({ silentLowPriority: v })} label="Tin ít quan trọng gửi không chuông" />
          </div>
        </div>
      </Card>
    </div>
  );
}
