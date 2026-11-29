"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeftRight, GripVertical, Wand2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { gradeTone } from "@/lib/grades";
import { cn } from "@/lib/utils";
import { autoSelection, type BlockProjection, type CandidateStatus, type ElectiveCandidate } from "@/lib/analytics/sim-ctdt";
import { SimModalShell } from "./sim-dialogs";

type Zone = "block" | "free" | "excess";

const ZONE_OF: Record<CandidateStatus, Zone> = { counted: "block", transferred: "free", excess: "excess" };

const byScore = (a: ElectiveCandidate, b: ElectiveCandidate) => (b.gpa4 ?? -1) - (a.gpa4 ?? -1) || (b.score10 ?? -1) - (a.score10 ?? -1);

function CourseRow({
  c,
  zone,
  zoneLabels,
  onMove,
}: {
  c: ElectiveCandidate;
  zone: Zone;
  zoneLabels: Record<Zone, string>;
  onMove: (z: Zone) => void;
}) {
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", c.code);
        e.dataTransfer.effectAllowed = "move";
      }}
      className="flex cursor-grab items-start gap-2 rounded-lg border bg-card p-2.5 shadow-sm active:cursor-grabbing"
    >
      <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/50" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium leading-snug text-foreground">{c.name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          <span className="font-mono">{c.code}</span>
          <span>· {c.credits} tín chỉ</span>
          {c.source === "sim" && <Badge tone="info">Mô phỏng</Badge>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <span className="font-mono text-sm font-semibold text-foreground">{c.score10 === null ? "--" : c.score10.toFixed(1)}</span>
        {c.letter && <Badge tone={gradeTone(c.letter)}>{c.letter}</Badge>}
        {/* Chuyển không cần kéo (bàn phím, điện thoại): nút nhỏ mở danh sách ô */}
        <span className="relative">
          <ArrowLeftRight className="pointer-events-none absolute left-1/2 top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <select
            value={zone}
            aria-label={`Chuyển ${c.code} tới`}
            title="Chuyển tới"
            onChange={(e) => onMove(e.target.value as Zone)}
            className="h-7 w-7 cursor-pointer appearance-none rounded-md border bg-background text-transparent hover:border-primary/40 focus:border-primary/60 focus:outline-none"
          >
            {(Object.keys(zoneLabels) as Zone[]).map((z) => (
              <option key={z} value={z} className="text-foreground">
                {zoneLabels[z]}
              </option>
            ))}
          </select>
        </span>
      </div>
    </li>
  );
}

/**
 * Xếp môn của một khối tự chọn (vd Tự chọn chuyên ngành) bằng kéo thả vào 3 ô:
 * tính vào khối · chuyển sang Tự chọn tự do · dư (không tính tốt nghiệp, không tính điểm TBTL).
 * Mỗi lần xếp được lưu và tính lại ngay; vị trí hiển thị là kết quả tính thật.
 */
export function ElectiveSelectDialog({
  block,
  freeRow,
  transferEnabled,
  excessCodes,
  onClose,
  onChange,
}: {
  block: BlockProjection | null;
  freeRow: BlockProjection | null;
  transferEnabled: boolean;
  /** Toàn bộ mã môn đang bị xếp "Dư" (mọi khối) */
  excessCodes: string[];
  onClose: () => void;
  /** `codes = null` = tự động theo điểm; `excess` = danh sách "Dư" mới (mọi khối) */
  onChange: (codes: string[] | null, excess: string[]) => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [excess, setExcess] = useState<Set<string>>(new Set());
  const [over, setOver] = useState<Zone | null>(null);
  const [confirming, setConfirming] = useState(false);
  // Có xếp lại môn trong lần mở này không (chỉ cảnh báo khi vừa thay đổi; phần đã lưu trước đó không báo lại)
  const [dirty, setDirty] = useState(false);

  const blockId = block?.blockId ?? null;
  useEffect(() => {
    if (!block) return;
    const mine = new Set(block.candidates.map((c) => c.code));
    setPicked(new Set(block.candidates.filter((c) => c.status === "counted").map((c) => c.code)));
    setExcess(new Set(excessCodes.filter((c) => mine.has(c))));
    setConfirming(false);
    setDirty(false);
    // Chỉ khởi tạo khi mở; sau đó `block` được tính lại liên tục theo thao tác
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockId]);

  const candidates = useMemo(() => [...(block?.candidates ?? [])].sort(byScore), [block]);

  if (!block) return null;
  const mine = new Set(block.candidates.map((c) => c.code));
  const otherExcess = excessCodes.filter((c) => !mine.has(c));
  const intent = (code: string): Zone => (picked.has(code) ? "block" : excess.has(code) ? "excess" : "free");

  const move = (code: string, zone: Zone) => {
    const p = new Set(picked);
    const x = new Set(excess);
    p.delete(code);
    x.delete(code);
    if (zone === "block") p.add(code);
    if (zone === "excess") x.add(code);
    setPicked(p);
    setExcess(x);
    setConfirming(false);
    setDirty(true);
    onChange([...p], [...otherExcess, ...x]);
  };
  const resetAuto = () => {
    setPicked(new Set(autoSelection(block.candidates, block.required)));
    setExcess(new Set());
    setConfirming(false);
    setDirty(true);
    onChange(null, otherExcess);
  };

  // Vấn đề cần báo trước khi đóng
  const issues: string[] = [];
  if (block.counted < block.required) issues.push(`${block.label} mới tính ${block.counted}/${block.required} tín chỉ.`);
  for (const c of candidates) {
    const want = intent(c.code);
    const got = ZONE_OF[c.status];
    if (want === got) continue;
    if (want === "block")
      issues.push(`${c.code} được xếp vào khối nhưng khối đã đủ tín chỉ, đang ${got === "free" ? "chuyển sang Tự chọn tự do" : "tính là dư"}.`);
    else if (want === "free")
      issues.push(
        transferEnabled
          ? `${c.code} không còn chỗ trong Tự chọn tự do, đang tính là dư.`
          : `${c.code} được xếp vào Tự chọn tự do nhưng đang tắt "chuyển tín chỉ dư", nên đang tính là dư.`
      );
  }
  const requestClose = () => {
    if (dirty && issues.length > 0 && !confirming) setConfirming(true);
    else onClose();
  };

  const zoneLabels: Record<Zone, string> = {
    block: block.label,
    free: "Tự chọn tự do",
    excess: "Dư, không tính",
  };
  const freeOthers = freeRow ? freeRow.earned + freeRow.added + freeRow.transferredIn - block.transferredOut : 0;
  const zones: { id: Zone; title: string; meta: React.ReactNode; tone: string }[] = [
    {
      id: "block",
      title: block.label,
      meta: (
        <span className={block.counted >= block.required ? "text-success-fg" : "text-warning-fg"}>
          {block.counted}/{block.required} tín chỉ
        </span>
      ),
      tone: "border-success/50",
    },
    {
      id: "free",
      title: "Tự chọn tự do",
      meta: freeRow ? (
        <span className={freeRow.counted >= freeRow.required ? "text-success-fg" : "text-foreground"}>
          {freeRow.counted}/{freeRow.required} tín chỉ
          {freeOthers > 0 && <span className="text-muted-foreground"> (gồm {freeOthers} tín chỉ từ môn khác)</span>}
        </span>
      ) : (
        <span className="text-muted-foreground">Không có khối</span>
      ),
      tone: "border-info/50",
    },
    {
      id: "excess",
      title: "Dư, không tính",
      meta: <span className="text-warning-fg">{block.excess} tín chỉ</span>,
      tone: "border-warning/50",
    },
  ];

  return (
    <SimModalShell
      open
      onClose={requestClose}
      title="Xếp môn khối tự chọn"
      size="xl"
      footer={
        <>
          <Button variant="ghost" className="mr-auto" onClick={resetAuto} disabled={!block.manual && excess.size === 0}>
            <Wand2 className="h-4 w-4" /> Tự động theo điểm
          </Button>
          <Button onClick={requestClose}>Xong</Button>
        </>
      }
    >
      <div className="space-y-3">
        {confirming && issues.length > 0 && (
          <div role="alert" className="space-y-2 rounded-xl border border-warning/50 bg-warning/10 p-3.5">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-warning-fg">
              <AlertTriangle className="h-4 w-4" /> Còn vấn đề cần xem lại
            </p>
            <ul className="list-disc space-y-0.5 pl-5 text-[13px] text-foreground">
              {issues.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                Quay lại sửa
              </Button>
              <Button variant="secondary" size="sm" onClick={onClose}>
                Vẫn đóng
              </Button>
            </div>
          </div>
        )}


        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {zones.map((z) => {
            const list = candidates.filter((c) => ZONE_OF[c.status] === z.id);
            return (
              <section
                key={z.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (over !== z.id) setOver(z.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  const code = e.dataTransfer.getData("text/plain");
                  if (code && mine.has(code)) move(code, z.id);
                }}
                aria-label={z.title}
                className={cn(
                  "flex min-h-[12rem] min-w-0 flex-col rounded-xl border-2 border-dashed bg-muted/20 p-2.5 transition-colors",
                  over === z.id ? cn(z.tone, "bg-primary/5") : "border-border"
                )}
              >
                <header className="mb-2 px-0.5">
                  <h3 className="text-[13px] font-semibold text-foreground">{z.title}</h3>
                  <p className="text-xs">{z.meta}</p>
                </header>
                {list.length === 0 ? (
                  <p className="grid flex-1 place-items-center rounded-lg text-xs text-muted-foreground">Thả môn vào đây</p>
                ) : (
                  <ul className="space-y-1.5">
                    {list.map((c) => (
                      <CourseRow key={c.code} c={c} zone={ZONE_OF[c.status]} zoneLabels={zoneLabels} onMove={(to) => move(c.code, to)} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </SimModalShell>
  );
}
