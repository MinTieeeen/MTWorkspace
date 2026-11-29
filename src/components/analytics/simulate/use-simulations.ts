"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SimCreateInput, SimulationDoc, SimulationSummary } from "@/lib/analytics/sim-doc";

export type SaveState = "idle" | "saving" | "saved" | "error";

const API = "/api/analytics/simulations";
const ACTIVE_KEY = "mt-sim-active";
const SAVE_DELAY = 800;

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error((body && typeof body.error === "string" && body.error) || "Đã có lỗi xảy ra");
  return body as T;
}

const toSummary = (d: SimulationDoc): SimulationSummary => ({
  id: d.id,
  name: d.name,
  purpose: d.purpose,
  semesterCode: d.semesterCode,
  semesterCount: d.semesters.length,
  courseCount: d.semesters.reduce((a, s) => a + s.courses.filter((c) => !c.removed).length, 0),
  updatedAt: d.updatedAt,
});

const patchBody = (d: SimulationDoc) =>
  JSON.stringify({ name: d.name, purpose: d.purpose, note: d.note, semesters: d.semesters, settings: d.settings });

/** Danh sách đợt mô phỏng + đợt đang mở; sửa lạc quan, tự lưu sau ~0.8s */
export function useSimulations() {
  const [list, setList] = useState<SimulationSummary[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [activeId, setActiveIdState] = useState<string | null>(null);
  const [doc, setDoc] = useState<SimulationDoc | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const cache = useRef(new Map<string, SimulationDoc>());
  const listRef = useRef<SimulationSummary[] | null>(null);
  listRef.current = list;
  const dirty = useRef<SimulationDoc | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setActiveId = useCallback((id: string | null) => {
    setActiveIdState(id);
    try {
      if (id) localStorage.setItem(ACTIVE_KEY, id);
      else localStorage.removeItem(ACTIVE_KEY);
    } catch {
      /* chỉ để nhớ đợt đang mở */
    }
  }, []);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const d = dirty.current;
    if (!d) return;
    dirty.current = null;
    setSaveState("saving");
    try {
      const saved = await call<SimulationDoc>(`${API}/${d.id}`, { method: "PATCH", body: patchBody(d) });
      cache.current.set(saved.id, dirty.current ?? saved);
      setList((l) => l?.map((x) => (x.id === saved.id ? toSummary(saved) : x)) ?? l);
      setSaveState(dirty.current ? "saving" : "saved");
    } catch {
      // Giữ bản đang sửa để thử lại
      if (!dirty.current) dirty.current = d;
      setSaveState("error");
    }
  }, []);

  // Tải danh sách + mở lại đợt gần nhất
  const loadList = useCallback(async () => {
    setListError(null);
    try {
      const { items } = await call<{ items: SimulationSummary[] }>(API);
      setList(items);
      let remembered: string | null = null;
      try {
        remembered = localStorage.getItem(ACTIVE_KEY);
      } catch {
        remembered = null;
      }
      setActiveIdState((cur) => {
        const pick = [cur, remembered].find((id) => id && items.some((x) => x.id === id));
        return pick ?? items[0]?.id ?? null;
      });
    } catch (e) {
      setListError(e instanceof Error ? e.message : "Không tải được danh sách");
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  // Tải đợt đang chọn
  useEffect(() => {
    if (!activeId) {
      setDoc(null);
      return;
    }
    const hit = cache.current.get(activeId);
    if (hit) {
      setDoc(hit);
      return;
    }
    let alive = true;
    setDocLoading(true);
    call<SimulationDoc>(`${API}/${activeId}`)
      .then((d) => {
        cache.current.set(d.id, d);
        if (alive) setDoc(d);
      })
      .catch(() => alive && setDoc(null))
      .finally(() => alive && setDocLoading(false));
    return () => {
      alive = false;
    };
  }, [activeId]);

  // Rời trang khi còn thay đổi: đẩy lưu ngay (keepalive)
  useEffect(() => {
    const onLeave = () => {
      const d = dirty.current;
      if (!d) return;
      try {
        void fetch(`${API}/${d.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: patchBody(d),
          keepalive: true,
        });
        dirty.current = null;
      } catch {
        /* bỏ qua */
      }
    };
    window.addEventListener("pagehide", onLeave);
    return () => {
      window.removeEventListener("pagehide", onLeave);
      onLeave();
    };
  }, []);

  const update = useCallback(
    (fn: (d: SimulationDoc) => SimulationDoc) => {
      setDoc((cur) => {
        if (!cur) return cur;
        const next = fn(cur);
        cache.current.set(next.id, next);
        dirty.current = next;
        return next;
      });
      setSaveState("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY);
    },
    [flush]
  );

  const select = useCallback(
    async (id: string) => {
      await flush();
      setSaveState("idle");
      setActiveId(id);
    },
    [flush, setActiveId]
  );

  const create = useCallback(
    async (input: SimCreateInput) => {
      await flush();
      const d = await call<SimulationDoc>(API, { method: "POST", body: JSON.stringify(input) });
      cache.current.set(d.id, d);
      setList((l) => [toSummary(d), ...(l ?? [])]);
      setDoc(d);
      setActiveId(d.id);
      setSaveState("idle");
      return d;
    },
    [flush, setActiveId]
  );

  const duplicate = useCallback(
    async (id: string) => {
      await flush();
      const d = await call<SimulationDoc>(API, { method: "POST", body: JSON.stringify({ copyFrom: id }) });
      cache.current.set(d.id, d);
      setList((l) => [toSummary(d), ...(l ?? [])]);
      setDoc(d);
      setActiveId(d.id);
      setSaveState("idle");
      return d;
    },
    [flush, setActiveId]
  );

  const remove = useCallback(
    async (id: string) => {
      if (dirty.current?.id === id) {
        if (timer.current) clearTimeout(timer.current);
        dirty.current = null;
      }
      await call(`${API}/${id}`, { method: "DELETE" });
      cache.current.delete(id);
      const rest = (listRef.current ?? []).filter((x) => x.id !== id);
      setList(rest);
      setSaveState("idle");
      setActiveId(rest[0]?.id ?? null);
    },
    [setActiveId]
  );

  return {
    list,
    listError,
    reloadList: loadList,
    activeId,
    doc,
    docLoading,
    saveState,
    retrySave: flush,
    select,
    create,
    duplicate,
    update,
    remove,
  };
}
