"use client";

import { useState } from "react";
import { GraduationCap, ListChecks, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { CtdtProjection } from "@/lib/analytics/sim-ctdt";
import { SimModalShell } from "./sim-dialogs";
import { ElectiveSelectDialog } from "./elective-select-dialog";

/** Tín chỉ CTĐT sau đợt mô phỏng: theo khối, học dư, chuyển dư sang Tự chọn tự do */
export function CtdtCard({
  data,
  transfer,
  onTransfer,
  onSelect,
  excessCodes,
}: {
  data: CtdtProjection;
  transfer: boolean;
  onTransfer: (v: boolean) => void;
  /** Lưu môn xếp vào khối tự chọn (`null` = tự động theo điểm) và danh sách môn xếp "Dư" */
  onSelect: (blockId: number, codes: string[] | null, excess: string[]) => void;
  excessCodes: string[];
}) {
  const [open, setOpen] = useState(false);
  const rows = data.blocks;
  const changed = rows.filter((r) => r.added > 0 || r.transferredIn > 0 || r.transferredOut > 0 || r.excess > 0);
  const [selecting, setSelecting] = useState<number | null>(null);
  // Khối tự chọn đáng chọn môn: có nhiều môn hơn yêu cầu, có môn mô phỏng, hoặc đã tự chọn
  const selectable = rows.filter(
    (r) =>
      r.candidates.length > 0 &&
      (r.manual || r.candidates.some((c) => c.source === "sim") || r.candidates.reduce((a, c) => a + c.credits, 0) > r.required)
  );
  const selectingBlock = rows.find((r) => r.blockId === selecting) ?? null;
  return (
    <Card className="hover:border-border">
      <CardHeader icon={<GraduationCap />} title="Chương trình đào tạo" />
      <div className="space-y-3 p-4">
        {/* Tổng quan một dòng */}
        <dl className="grid grid-cols-3 divide-x rounded-xl bg-muted/40 py-2.5 text-center">
          <div className="px-2">
            <dt className="text-xs text-muted-foreground">Tính tốt nghiệp</dt>
            <dd className="font-display text-lg font-bold tabular-nums text-foreground">
              {data.countedAfter}
              <span className="text-xs font-semibold text-muted-foreground">/{data.totalRequired}</span>
            </dd>
          </div>
          <div className="px-2">
            <dt className="text-xs text-muted-foreground">Còn thiếu</dt>
            <dd className="font-display text-lg font-bold tabular-nums text-foreground">{data.remaining}</dd>
          </div>
          <div className="px-2">
            <dt className="text-xs text-muted-foreground">Dư</dt>
            <dd className={cn("font-display text-lg font-bold tabular-nums", data.excess > 0 ? "text-warning-fg" : "text-foreground")}>{data.excess}</dd>
          </div>
        </dl>

        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-foreground">
          <input
            type="checkbox"
            checked={transfer}
            onChange={(e) => onTransfer(e.target.checked)}
            className="h-4 w-4 shrink-0 accent-[hsl(var(--primary))]"
          />
          Chuyển tín chỉ dư sang Tự chọn tự do
        </label>

        {/* Khối có thay đổi; khối tự chọn có nút xếp môn */}
        {(changed.length > 0 || selectable.length > 0) && (
          <ul className="divide-y rounded-xl border">
            {[...new Map([...changed, ...selectable].map((r) => [r.blockId, r])).values()].map((r) => {
              const canArrange = selectable.includes(r);
              return (
                <li key={r.blockId} className="flex items-center gap-2 px-3 py-2 text-[13px]">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-foreground" title={r.label}>
                      {r.isFree ? "Tự chọn tự do" : r.label}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      <span className={r.counted >= r.required ? "font-semibold text-success-fg" : "font-semibold text-foreground"}>{r.counted}</span>/
                      {r.required} tín chỉ
                      {r.excess > 0 && <span className="text-warning-fg"> · dư {r.excess}</span>}
                    </span>
                  </span>
                  {canArrange && (
                    <Button variant="secondary" size="sm" onClick={() => setSelecting(r.blockId)}>
                      <ListChecks className="h-4 w-4" /> Xếp môn
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
          <Table2 className="h-3.5 w-3.5" /> Xem chi tiết từng khối
        </button>
      </div>

      <SimModalShell open={open} onClose={() => setOpen(false)} title="Chương trình đào tạo · chi tiết từng khối" size="lg">
        <div className="space-y-3">
        <div className="overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[30rem] text-[13px]">
                <thead className="bg-muted/30 text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="px-3 py-2 text-left font-semibold">Khối</th>
                    <th scope="col" className="px-2 py-2 text-right font-semibold">Yêu cầu</th>
                    <th scope="col" className="px-2 py-2 text-right font-semibold">Đã đạt</th>
                    <th scope="col" className="px-2 py-2 text-right font-semibold">Thêm</th>
                    <th scope="col" className="px-2 py-2 text-right font-semibold">Chuyển</th>
                    <th scope="col" className="px-2 py-2 text-right font-semibold">Tính</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Dư</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => {
                    const done = r.counted >= r.required;
                    const moved = r.isFree ? r.transferredIn : -r.transferredOut;
                    return (
                      <tr key={r.blockId} className={cn(r.added > 0 || moved !== 0 ? "bg-primary/[0.03]" : "")}>
                        <td className="px-3 py-1.5">
                          <span className="block text-foreground">{r.name}</span>
                          <span className="text-xs text-muted-foreground">{r.label}</span>
                          {r.candidates.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelecting(r.blockId)}
                          className="mt-0.5 block text-xs font-semibold text-primary hover:underline"
                        >
                          Xếp môn ({r.manual ? "tự xếp" : "tự động"})
                        </button>
                      )}
                      {r.courses.length > 0 && (
                            <span className="mt-0.5 block font-mono text-xs text-muted-foreground">
                              {r.courses.map((c) => `${c.code}${c.pending ? "*" : ""}`).join(", ")}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono text-muted-foreground">{r.required}</td>
                        <td className="px-2 py-1.5 text-right font-mono text-foreground">{r.earned}</td>
                        <td className="px-2 py-1.5 text-right font-mono text-foreground">{r.added ? `+${r.added}` : ""}</td>
                        <td className={cn("px-2 py-1.5 text-right font-mono", moved > 0 ? "text-success-fg" : moved < 0 ? "text-warning-fg" : "")}>
                          {moved > 0 ? `+${moved}` : moved < 0 ? moved : ""}
                        </td>
                        <td className={cn("px-2 py-1.5 text-right font-mono font-semibold", done ? "text-success-fg" : "text-foreground")}>{r.counted}</td>
                        <td className={cn("px-3 py-1.5 text-right font-mono", r.excess > 0 ? "font-semibold text-warning-fg" : "text-muted-foreground")}>
                          {r.excess || ""}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
    
            {(data.retakes.length > 0 || data.outside.length > 0 || rows.some((r) => r.courses.some((c) => c.pending))) && (
              <ul className="space-y-1 text-xs text-muted-foreground">
                {rows.some((r) => r.courses.some((c) => c.pending)) && <li>* Môn chưa đủ điểm, đang tính là dự kiến đạt.</li>}
                {data.retakes.length > 0 && <li>Học lại, không cộng tín chỉ: {data.retakes.map((r) => r.code).join(", ")}</li>}
                {data.outside.length > 0 && <li>Ngoài CTĐT, tính vào Tự chọn tự do: {data.outside.map((r) => r.code).join(", ")}</li>}
              </ul>
            )}
        </div>
      </SimModalShell>
      <ElectiveSelectDialog
        block={selectingBlock}
        freeRow={rows.find((r) => r.isFree) ?? null}
        transferEnabled={transfer}
        excessCodes={excessCodes}
        onClose={() => setSelecting(null)}
        onChange={(codes, excess) => selectingBlock && onSelect(selectingBlock.blockId, codes, excess)}
      />
    </Card>
  );
}
