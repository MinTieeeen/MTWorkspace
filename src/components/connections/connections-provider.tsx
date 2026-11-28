"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ConnectionsPayload, ConnectionView, ProviderId } from "@/lib/connections/types";

/** Phát sự kiện này sau mọi thao tác làm đổi kết nối (liên kết, gỡ, đăng nhập myBK…) */
export const CONNECTIONS_EVENT = "mt-connections-changed";
export const notifyConnectionsChanged = () => window.dispatchEvent(new Event(CONNECTIONS_EVENT));

// Các sự kiện cũ cũng làm thay đổi kết nối
const LEGACY_EVENTS = ["mt-auth-updated", "mt-mybk-updated"];

interface Ctx {
  data: ConnectionsPayload | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const ConnectionsContext = createContext<Ctx | null>(null);

/** Nguồn sự thật duy nhất về trạng thái kết nối phía giao diện (đặt trong layout của app) */
export function ConnectionsProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<ConnectionsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reqId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const res = await fetch("/api/connections", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (id !== reqId.current) return;
      if (res.ok && json) {
        setData(json as ConnectionsPayload);
        setError(null);
      } else {
        setError(json?.error ?? "Không tải được trạng thái kết nối");
      }
    } catch {
      if (id === reqId.current) setError("Lỗi kết nối, vui lòng kiểm tra mạng");
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onChange = () => refresh();
    const onFocus = () => document.visibilityState === "visible" && refresh();
    for (const e of [CONNECTIONS_EVENT, ...LEGACY_EVENTS]) window.addEventListener(e, onChange);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      for (const e of [CONNECTIONS_EVENT, ...LEGACY_EVENTS]) window.removeEventListener(e, onChange);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refresh]);

  const value = useMemo(() => ({ data, loading, error, refresh }), [data, loading, error, refresh]);
  return <ConnectionsContext.Provider value={value}>{children}</ConnectionsContext.Provider>;
}

export function useConnections(): Ctx {
  const ctx = useContext(ConnectionsContext);
  if (!ctx) throw new Error("useConnections phải nằm trong ConnectionsProvider");
  return ctx;
}

/** Kết nối của một dịch vụ (GOOGLE trả tài khoản chính) */
export function useConnection(provider: ProviderId): ConnectionView | null {
  const { data } = useConnections();
  return useMemo(() => {
    const list = data?.connections.filter((c) => c.provider === provider) ?? [];
    return list.find((c) => c.isPrimary) ?? list[0] ?? null;
  }, [data, provider]);
}

/** Tính năng người dùng được dùng; chưa tải xong thì coi như không (tránh hiện rồi biến mất) */
const NO_FEATURES = { thesis: false } as const;

export function useFeatures(): { thesis: boolean } {
  const { data } = useConnections();
  return data?.features ?? NO_FEATURES;
}
