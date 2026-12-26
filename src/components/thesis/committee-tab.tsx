"use client";

import {
  CalendarPlus,
  Check,
  Copy,
  Gavel,
  Languages,
  ListOrdered,
  MapPin,
  Building2,
  UserCheck,
  Users,
  Workflow,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ExamCountdown } from "@/components/mybk/exam-countdown";
import { NoCommitteeCard, copyText } from "@/components/thesis/overview-cards";
import { PeopleTable, type PersonRow } from "@/components/thesis/people-table";
import { buildDefenseIcs, downloadIcs } from "@/lib/ics";
import { fmtVnDate, fmtVnDateLong, fmtVnTime } from "@/lib/thesis/format";
import type { CommitteeView, PersonView, ProjectView } from "@/lib/thesis/types";

const LANG: Record<string, string> = { vi: "Tiếng Việt", en: "Tiếng Anh" };

function isOfficial(c: CommitteeView) {
  return /published|finalized|official|approved/i.test(c.status ?? "") || Boolean(c.progress?.approvedAt);
}

function Row({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="flex items-center gap-2 text-muted-foreground [&>svg]:h-4 [&>svg]:w-4">
        {icon}
        {label}
      </span>
      <span className="min-w-0 text-right font-medium text-foreground">{children}</span>
    </div>
  );
}

// =============================================================================================
// Lịch bảo vệ
// =============================================================================================

function ScheduleCard({
  committee,
  project,
  people,
  nowMs,
}: {
  committee: CommitteeView;
  project: ProjectView;
  people: { p: PersonView; role: string }[];
  nowMs: number;
}) {
  const when = committee.startAt;
  const past = when ? Date.parse(when) < nowMs : false;
  const official = isOfficial(committee);
  const location = [committee.room, committee.campus].filter(Boolean).join(" · ");

  const addToCalendar = () => {
    if (!when) return;
    downloadIcs(
      buildDefenseIcs({
        id: project.id,
        startAt: when,
        committeeName: committee.name,
        location: location || "HCMUT",
        projectTitle: project.titleVi || project.titleEn || "Đồ án",
        people: people.map(({ p, role }) => `${p.name} (${role})`),
      }),
      "bao-ve-do-an.ics"
    );
  };

  return (
    <Card>
      <CardHeader
        icon={<Gavel />}
        title="Lịch bảo vệ"
        action={
          committee.source === "REMOTE" ? (
            <Badge tone={official ? "success" : "warning"}>{official ? "Chính thức" : "Dự kiến"}</Badge>
          ) : (
            <Badge>Nhập tay</Badge>
          )
        }
      />
      <div className="space-y-4 p-5">
        {when ? (
          <div className="rounded-xl border bg-muted/30 px-4 py-3">
            <p className="font-display text-base font-semibold text-foreground">
              {fmtVnDateLong(when)}
              <span className="font-mono"> · {fmtVnTime(when)}</span>
            </p>
            {past ? (
              <p className="mt-2 text-xs text-muted-foreground">Đã diễn ra ngày {fmtVnDate(when)}</p>
            ) : (
              <div className="mt-3">
                <ExamCountdown targetMs={Date.parse(when)} />
              </div>
            )}
          </div>
        ) : (
          <p className="text-[13px] text-muted-foreground">Chưa có ngày giờ bảo vệ.</p>
        )}

        <div className="divide-y">
          <Row icon={<MapPin />} label="Cơ sở">
            {committee.campus ?? "—"}
          </Row>
          <Row icon={<Building2 />} label="Phòng">
            {committee.room ?? <span className="font-normal text-muted-foreground">Chưa xếp phòng</span>}
          </Row>
          {committee.language && (
            <Row icon={<Languages />} label="Ngôn ngữ trình bày">
              {LANG[committee.language] ?? committee.language}
            </Row>
          )}
          {committee.department && (
            <Row icon={<Users />} label="Bộ môn tổ chức">
              {committee.department}
            </Row>
          )}
          {(committee.projectCount ?? committee.projects.length) > 0 && (
            <Row icon={<ListOrdered />} label="Số đề tài">
              {committee.projectCount ?? committee.projects.length}
            </Row>
          )}
        </div>

        {!official && committee.source === "REMOTE" && (
          <p className="text-xs text-muted-foreground">Hội đồng đang ở dạng nháp: ngày giờ, phòng và thành viên vẫn có thể đổi.</p>
        )}

        {when && !past && (
          <Button variant="secondary" size="sm" className="w-full" onClick={addToCalendar}>
            <CalendarPlus className="h-4 w-4" />
            Thêm vào lịch (.ics)
          </Button>
        )}
      </div>
    </Card>
  );
}

// =============================================================================================
// Tiến trình hội đồng trên hệ thống trường
// =============================================================================================

function ProgressCard({ committee }: { committee: CommitteeView }) {
  const p = committee.progress;
  if (!p || committee.source !== "REMOTE") return null;
  const steps = [
    { label: "Lập hội đồng", at: p.createdAt },
    { label: "Trình duyệt", at: p.submittedAt },
    { label: "Được duyệt", at: p.approvedAt },
    { label: "Bắt đầu bảo vệ", at: p.startedAt },
    { label: "Nộp biên bản", at: p.minutesSubmittedAt },
    { label: "Hoàn tất", at: p.finalizedAt },
  ];
  const current = steps.findIndex((s) => !s.at);
  return (
    <Card>
      <CardHeader icon={<Workflow />} title="Tiến trình hội đồng" />
      <div className="p-5">
        <ol className="grid grid-cols-3 gap-y-4 sm:grid-cols-6">
          {steps.map((s, i) => {
            const done = Boolean(s.at);
            const now = i === current;
            return (
              <li key={s.label} className="flex flex-col items-center gap-1.5 text-center">
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold",
                    done && "border-success bg-success text-white",
                    now && "border-primary bg-primary/10 text-primary",
                    !done && !now && "border-border text-muted-foreground"
                  )}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                <span className={cn("text-xs font-medium", done || now ? "text-foreground" : "text-muted-foreground")}>
                  {s.label}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">{s.at ? fmtVnDate(s.at) : "—"}</span>
              </li>
            );
          })}
        </ol>
        {p.rejectionReason && (
          <p className="mt-4 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger-fg">
            Lý do trả về: {p.rejectionReason}
          </p>
        )}
      </div>
    </Card>
  );
}

// =============================================================================================
// Thành viên và đề tài cùng hội đồng
// =============================================================================================

function MembersCard({
  committee,
  people,
  myAssessors,
}: {
  committee: CommitteeView;
  people: { p: PersonView; role: string }[];
  myAssessors: string[];
}) {
  const emails = people.map(({ p }) => p.email).filter((e): e is string => Boolean(e));
  const rows: PersonRow[] = people.map(({ p, role }, i) => {
    const assigned = committee.projects.filter((x) => x.assessors.includes(p.name));
    return {
      key: `${role}-${p.email ?? p.name}-${i}`,
      name: p.name,
      role,
      email: p.email,
      tag: myAssessors.includes(p.name) ? (
        <Badge tone="primary" className="font-sans">
          <UserCheck className="h-3 w-3" />
          Phụ trách đề tài của bạn
        </Badge>
      ) : null,
      details: [
        { label: "Vai trò", value: role },
        { label: "Bộ môn", value: p.department },
        { label: "Mã cán bộ", value: p.staffCode, mono: true },
        { label: "Email", value: p.email },
        { label: "Điện thoại", value: p.phone },
      ],
      extra:
        assigned.length > 0 ? (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Phụ trách {assigned.length} đề tài
            </p>
            <ul className="divide-y rounded-xl border">
              {assigned.map((x) => (
                <li key={x.remoteId} className={cn("px-4 py-2.5 text-sm", x.mine && "bg-primary/5")}>
                  <span className="mr-1.5 font-mono text-xs text-muted-foreground">{x.customId}</span>
                  {x.mine && (
                    <Badge tone="primary" className="mr-1.5">
                      Của bạn
                    </Badge>
                  )}
                  <span className="text-foreground">{x.titleVi || x.titleEn || "Chưa có tên"}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : undefined,
    };
  });

  return (
    <Card>
      <CardHeader
        icon={<Users />}
        title="Thành viên hội đồng"
        action={
          emails.length > 1 && (
            <button
              type="button"
              onClick={() => copyText(emails.join(", "), "email cả hội đồng")}
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"
            >
              <Copy className="h-3.5 w-3.5" />
              Chép tất cả email
            </button>
          )
        }
      />
      <div className="space-y-2 p-5">
        {committee.name && <p className="text-xs text-muted-foreground">{committee.name}</p>}
        <PeopleTable rows={rows} showRole emptyText="Chưa có thành viên." />
      </div>
    </Card>
  );
}

// =============================================================================================

export function CommitteeTab({
  committee,
  project,
  nowMs,
}: {
  committee: CommitteeView | null;
  project: ProjectView;
  nowMs: number;
}) {
  if (!committee) return <NoCommitteeCard />;

  const people: { p: PersonView; role: string }[] = [
    ...(committee.chair ? [{ p: committee.chair, role: "Chủ tịch" }] : []),
    ...(committee.secretary ? [{ p: committee.secretary, role: "Thư ký" }] : []),
    ...committee.members.map((p) => ({ p, role: "Ủy viên" })),
  ];
  const myAssessors = committee.projects.find((p) => p.mine)?.assessors ?? [];

  return (
    <div className="mt-stagger space-y-4">
      {/* Hai cột bằng nhau */}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <ScheduleCard committee={committee} project={project} people={people} nowMs={nowMs} />
        <MembersCard committee={committee} people={people} myAssessors={myAssessors} />
      </div>
      <ProgressCard committee={committee} />
    </div>
  );
}
