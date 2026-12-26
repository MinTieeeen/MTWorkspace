"use client";

import { useState } from "react";
import { ChevronRight, Copy, Mail, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal, useRetained } from "@/components/ui/modal";
import { copyText } from "@/components/thesis/copy-text";

export interface PersonDetail {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}

export interface PersonRow {
  key: string;
  name: string;
  /** Vai trò (giảng viên, hội đồng); bỏ trống với sinh viên */
  role?: string;
  /** Nhãn phụ cạnh tên (vd "Phụ trách đề tài của bạn") */
  tag?: React.ReactNode;
  email?: string | null;
  /** Các dòng thông tin trong popup */
  details: PersonDetail[];
  /** Khối thêm cuối popup */
  extra?: React.ReactNode;
  /** Dòng giữ chỗ (vd "Chưa phân công"): không bấm được */
  placeholder?: string;
}

function initials(name: string) {
  // Bỏ học hàm, học vị (TS., ThS., PGS. …) rồi lấy chữ cái đầu của tên
  const words = name.replace(/^((GS|PGS|TS|ThS|KS|CN)\.\s*)+/i, "").trim().split(/\s+/);
  return (words[words.length - 1]?.[0] ?? "?").toUpperCase();
}

/** Bảng người gọn: chỉ tên (và vai trò); bấm một dòng để xem đủ thông tin */
export function PeopleTable({
  rows,
  showRole,
  numbered,
  emptyText = "Chưa có ai.",
}: {
  rows: PersonRow[];
  showRole?: boolean;
  numbered?: boolean;
  emptyText?: string;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const current = useRetained(rows.find((r) => r.key === openKey) ?? null);

  if (rows.length === 0) {
    return <p className="rounded-xl border px-4 py-3 text-sm text-muted-foreground">{emptyText}</p>;
  }

  return (
    <>
      <div className="overflow-hidden rounded-xl border">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/30">
            <tr>
              {numbered && <th className="w-10 px-3 py-2 text-left text-xs font-medium text-muted-foreground">#</th>}
              <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">Họ tên</th>
              {showRole && (
                <th className="w-[38%] px-3 py-2 text-left text-xs font-medium text-muted-foreground">Vai trò</th>
              )}
              <th className="w-9" aria-hidden />
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r, i) => {
              const clickable = !r.placeholder;
              return (
                <tr
                  key={r.key}
                  onClick={clickable ? () => setOpenKey(r.key) : undefined}
                  className={cn(clickable && "cursor-pointer transition-colors hover:bg-muted/40")}
                >
                  {numbered && <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground">{i + 1}</td>}
                  <td className="px-3 py-2.5">
                    {r.placeholder ? (
                      <span className="text-muted-foreground">{r.placeholder}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenKey(r.key);
                        }}
                        className="flex flex-wrap items-center gap-1.5 text-left font-medium text-foreground hover:text-primary"
                      >
                        {r.name}
                        {r.tag}
                      </button>
                    )}
                  </td>
                  {showRole && <td className="px-3 py-2.5 text-muted-foreground">{r.role ?? "—"}</td>}
                  <td className="pr-3 text-right">
                    {clickable && <ChevronRight className="ml-auto h-4 w-4 text-muted-foreground/60" />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <PersonModal person={openKey ? current : null} onClose={() => setOpenKey(null)} />
    </>
  );
}

function PersonModal({ person, onClose }: { person: PersonRow | null; onClose: () => void }) {
  const p = useRetained(person);
  if (!p) return null;
  const details = p.details.filter((d) => d.value);

  return (
    <Modal open={Boolean(person)} onClose={onClose} size="sm" label={p.name}>
      <div className="flex items-start gap-3 border-b px-5 py-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 font-display text-base font-bold text-primary">
          {initials(p.name)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base font-bold leading-snug text-foreground">{p.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {p.role && <Badge>{p.role}</Badge>}
            {p.tag}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-4 overflow-y-auto px-5 py-4">
        {details.length > 0 && (
          <dl className="divide-y rounded-xl border">
            {details.map((d) => (
              <div key={d.label} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <dt className="shrink-0 text-muted-foreground">{d.label}</dt>
                <dd className={cn("min-w-0 break-words text-right font-medium text-foreground", d.mono && "font-mono text-[13px]")}>
                  {d.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {p.extra}
      </div>

      {p.email && (
        <div className="flex gap-2 border-t px-5 py-3">
          <Button variant="secondary" size="sm" className="flex-1" onClick={() => copyText(p.email!, "email")}>
            <Copy className="h-4 w-4" />
            Chép email
          </Button>
          <Button size="sm" className="flex-1" onClick={() => window.open(`mailto:${p.email}`)}>
            <Mail className="h-4 w-4" />
            Gửi email
          </Button>
        </div>
      )}
    </Modal>
  );
}
