// Gộp các sự kiện cùng loại của một lần đồng bộ thành một thông báo (thuần).

import { createHash } from "node:crypto";
import type { NotifyInput } from "./notify";
import type { NotificationType } from "./types";

export const shortHash = (x: string) => createHash("sha1").update(x).digest("hex").slice(0, 12);

const MERGED: Partial<Record<NotificationType, { title: (n: number) => string; link: string }>> = {
  E1: { title: (n) => `Có ${n} lịch thi mới`, link: "/exams" },
  E2: { title: (n) => `${n} lịch thi thay đổi`, link: "/exams" },
  E3: { title: (n) => `${n} lịch thi không còn trên myBK`, link: "/exams" },
  E6: { title: (n) => `${n} cặp môn trùng giờ thi`, link: "/exams" },
  T2: { title: (n) => `${n} buổi học thay đổi`, link: "/timetable" },
  T3: { title: (n) => `${n} thay đổi môn trong thời khóa biểu`, link: "/timetable" },
};

const MAX_LINES = 12;

const times = (list: NotifyInput[], field: "eventAt" | "expiresAt") =>
  list.map((i) => i.data?.[field]).filter((x): x is string => typeof x === "string").sort();

export function mergeNotices(inputs: NotifyInput[]): NotifyInput[] {
  const groups = new Map<NotificationType, Map<string, NotifyInput>>();
  for (const i of inputs) {
    const g = groups.get(i.type) ?? new Map<string, NotifyInput>();
    g.set(i.dedupeKey, i);
    groups.set(i.type, g);
  }
  return [...groups].flatMap(([type, g]) => {
    const list = [...g.values()];
    const def = MERGED[type];
    if (list.length === 1 || !def) return list;
    const lines = list.slice(0, MAX_LINES).map((i) => `• ${i.body}`);
    if (list.length > MAX_LINES) lines.push(`… và ${list.length - MAX_LINES} mục khác`);
    const eventAt = times(list, "eventAt")[0];
    return [
      {
        type,
        title: def.title(list.length),
        body: lines.join("\n"),
        link: def.link,
        data: eventAt ? { eventAt } : {},
        dedupeKey: `nhiều:${shortHash([...g.keys()].sort().join("|"))}`,
      },
    ];
  });
}
