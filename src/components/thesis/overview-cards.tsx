"use client";

import {
  AlertCircle,
  ChevronRight,
  FileText,
  Gavel,
  GraduationCap,
  Info,
  MessageSquareText,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { approvalStepState, thesisStatusLabel, type StepState } from "@/lib/thesis/milestones";
import { fmtVnDateLong, fmtVnTime } from "@/lib/thesis/format";
import type { CommitteeView, PersonView, ProjectView } from "@/lib/thesis/types";
import { ProjectContent } from "./project-content";
import { PeopleTable, type PersonRow } from "./people-table";

export { copyText } from "./copy-text";

const DOT: Record<StepState, string> = {
  done: "bg-success",
  pending: "bg-warning",
  rejected: "bg-danger",
  unknown: "bg-muted-foreground/40",
};

export const PROJECT_TYPE: Record<string, string> = {
  specialized_project: "Đồ án chuyên ngành",
  capstone_project: "Đồ án tốt nghiệp",
  graduation_project: "Đồ án tốt nghiệp",
  thesis: "Luận văn tốt nghiệp",
};

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-foreground">{children}</dd>
    </div>
  );
}

function SectionTitle({ icon, title, count }: { icon: React.ReactNode; title: string; count?: string }) {
  return (
    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground [&>svg]:h-3.5 [&>svg]:w-3.5">
      {icon}
      {title}
      {count && <span className="font-mono normal-case tracking-normal">{count}</span>}
    </p>
  );
}

/** Thẻ "Thông tin" đồ án: đề tài, thông tin đợt, giảng viên, nhóm, ghi chú; trạng thái xét duyệt ở chân thẻ */
export function ProjectInfoCard({
  project,
  committee,
  onOpenStatus,
  onOpenCommittee,
}: {
  project: ProjectView;
  committee: CommitteeView | null;
  onOpenStatus: () => void;
  onOpenCommittee: () => void;
}) {
  const x = project.extra;
  const type = project.projectType ? PROJECT_TYPE[project.projectType] ?? null : null;
  const memberCount = project.members.length;

  const steps = [
    { label: "Đề tài", status: project.status },
    { label: "Phản biện", status: project.reviewerStatus },
    { label: "Hội đồng", status: project.committeeStatus },
  ];

  const lecturerRow = (role: string, p: PersonView, i: number): PersonRow => ({
    key: `${role}-${p.email ?? p.name}-${i}`,
    name: p.name,
    role,
    email: p.email,
    details: [
      { label: "Vai trò", value: role },
      { label: "Bộ môn", value: p.department },
      { label: "Mã cán bộ", value: p.staffCode, mono: true },
      { label: "Email", value: p.email },
      { label: "Điện thoại", value: p.phone },
    ],
  });
  const lecturers: PersonRow[] = [
    project.supervisor
      ? lecturerRow("Hướng dẫn", project.supervisor, 0)
      : { key: "sup-none", name: "", role: "Hướng dẫn", details: [], placeholder: "Chưa có" },
    ...project.coSupervisors.map((p, i) => lecturerRow("Đồng hướng dẫn", p, i)),
    ...(x?.reviewer
      ? [lecturerRow("Phản biện", x.reviewer, 0)]
      : project.source === "REMOTE"
      ? [{ key: "rev-none", name: "", role: "Phản biện", details: [], placeholder: "Chưa phân công" }]
      : []),
  ];
  const students: PersonRow[] = project.members.map((m, i) => ({
    key: `${m.studentId ?? m.name}-${i}`,
    name: m.name,
    email: m.email,
    details: [
      { label: "MSSV", value: m.studentId, mono: true },
      { label: "Lớp", value: m.className },
      { label: "Email", value: m.email },
    ],
  }));

  const notes = [
    x?.rejectionReason && { tone: "danger" as const, title: "Lý do từ chối", text: x.rejectionReason },
    x?.publicNote && { tone: "info" as const, title: "Ghi chú của đề tài", text: x.publicNote },
    x?.externalSupervisorNote && { tone: "info" as const, title: "Hướng dẫn ngoài trường", text: x.externalSupervisorNote },
    x?.changesNote && { tone: "info" as const, title: "Thay đổi so với giai đoạn trước", text: x.changesNote },
  ].filter(Boolean) as { tone: "danger" | "info"; title: string; text: string }[];

  return (
    <Card className="flex flex-col">
      <CardHeader icon={<Info />} title="Thông tin" />

      <div className="space-y-5 p-5">
        {/* Đề tài */}
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {project.customId && <Badge>{project.customId}</Badge>}
            {project.isRegistered === true && <Badge tone="success">Đã đăng ký</Badge>}
            {project.isDeferred === true && <Badge tone="warning">Hoãn</Badge>}
            {project.source === "MANUAL" && <Badge>Nhập tay</Badge>}
          </div>
          <h2 className="font-display text-lg font-bold leading-snug text-foreground">
            {project.titleVi || project.titleEn || "Chưa có tên đề tài"}
          </h2>
          {project.titleEn && project.titleVi && (
            <p className="mt-1 text-[13px] italic text-muted-foreground">{project.titleEn}</p>
          )}
        </div>

        {/* Thông tin đợt */}
        <dl className="grid gap-x-6 gap-y-3 rounded-xl border px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Học kỳ">{project.semesterName ?? "—"}</Fact>
          <Fact label="Loại đồ án">{type ?? project.batchName ?? "—"}</Fact>
          <Fact label="Ngành">{project.major ?? "—"}</Fact>
          <Fact label="Bộ môn">{project.department ?? "—"}</Fact>
          {x?.trainingProgram && <Fact label="Chương trình">{x.trainingProgram}</Fact>}
          <Fact label="Số thành viên">
            {memberCount}
            {x?.maxStudents ? <span className="text-muted-foreground"> / {x.maxStudents} tối đa</span> : null}
          </Fact>
          <Fact label="Bảo vệ">
            {committee?.startAt ? (
              <button type="button" onClick={onOpenCommittee} className="text-left text-primary hover:underline">
                {fmtVnDateLong(committee.startAt)} · {fmtVnTime(committee.startAt)}
              </button>
            ) : (
              <span className="text-muted-foreground">Chưa có lịch</span>
            )}
          </Fact>
          {project.batchName && type && (
            <Fact label="Đợt">
              <span className="line-clamp-2" title={project.batchName}>
                {project.batchName}
              </span>
            </Fact>
          )}
        </dl>

        {/* Giảng viên và nhóm: bảng gọn, bấm tên để xem chi tiết */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <SectionTitle icon={<GraduationCap />} title="Giảng viên" />
            <PeopleTable rows={lecturers} showRole />
          </div>
          <div>
            <SectionTitle
              icon={<Users />}
              title="Nhóm"
              count={x?.maxStudents ? `${memberCount}/${x.maxStudents}` : String(memberCount)}
            />
            <PeopleTable rows={students} numbered emptyText="Chưa có thành viên." />
          </div>
        </div>

        {notes.length > 0 && (
          <div className="space-y-2">
            {notes.map((n) => (
              <div
                key={n.title}
                className={cn(
                  "flex gap-2.5 rounded-xl border px-4 py-3 text-sm",
                  n.tone === "danger" ? "border-danger/30 bg-danger/5" : "bg-muted/20"
                )}
              >
                {n.tone === "danger" ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger-fg" />
                ) : (
                  <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">{n.title}</p>
                  <p className="whitespace-pre-line text-muted-foreground">{n.text}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Nội dung đề tài */}
        <div>
          <SectionTitle icon={<FileText />} title="Nội dung đề tài" />
          <ProjectContent project={project} />
        </div>
      </div>

      {/* Chân thẻ: trạng thái xét duyệt, bấm mở chi tiết */}
      <button
        type="button"
        onClick={onOpenStatus}
        className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/25 px-5 py-3 text-left transition-colors hover:bg-muted/50"
      >
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-[13px] font-semibold text-foreground">Xét duyệt</span>
          {steps.map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("h-2 w-2 rounded-full", DOT[approvalStepState(s.status)])} aria-hidden />
              {s.label}:
              <span className="font-medium text-foreground">{s.status ? thesisStatusLabel(s.status) : "—"}</span>
            </span>
          ))}
        </span>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      </button>
    </Card>
  );
}

/** Thẻ trống khi chưa có hội đồng (dùng ở tab Hội đồng) */
export function NoCommitteeCard() {
  return (
    <Card className="flex items-center gap-3 px-5 py-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Gavel className="h-[18px] w-[18px]" />
      </span>
      <div>
        <p className="font-display text-sm font-semibold text-foreground">Chưa có hội đồng bảo vệ</p>
        <p className="text-[13px] text-muted-foreground">Khi Khoa xếp hội đồng, lịch và thành viên sẽ hiện ở đây.</p>
      </div>
    </Card>
  );
}
