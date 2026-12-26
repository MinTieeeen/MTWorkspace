"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  FolderKanban,
  KeyRound,
  Pencil,
  RefreshCw,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ConnectPrompt, EmptyState, ErrorState, StaleBanner } from "@/components/ui/state";
import { MyBkSyncControls } from "@/components/mybk/sync-controls";
import { ManualProjectModal } from "@/components/thesis/manual-project-modal";
import { PROJECT_TYPE } from "@/components/thesis/overview-cards";
import { useMybkResource } from "@/lib/use-mybk-resource";
import { startGoogleLink } from "@/lib/auth/links";
import { approvalStepState, thesisStatusLabel, type StepState } from "@/lib/thesis/milestones";
import { fmtVnDate } from "@/lib/thesis/format";
import type { ProjectOption, ThesisPayload } from "@/lib/thesis/types";

const DOT: Record<StepState, string> = {
  done: "bg-success",
  pending: "bg-warning",
  rejected: "bg-danger",
  unknown: "bg-muted-foreground/40",
};

function typeLabel(p: ProjectOption): string {
  if (p.source === "MANUAL") return "Nhập tay";
  return (p.projectType && PROJECT_TYPE[p.projectType]) || p.batchName || "Đồ án";
}

function ProjectCard({ p }: { p: ProjectOption }) {
  const step = approvalStepState(p.status);
  return (
    <Link
      href={`/thesis/${p.id}`}
      className="group flex flex-col gap-3 rounded-2xl border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
    >
      <div className="flex items-center justify-between gap-2">
        <Badge tone={p.source === "MANUAL" ? "neutral" : "primary"}>{typeLabel(p)}</Badge>
        {p.status && p.source === "REMOTE" && (
          <span
            className={cn("h-2.5 w-2.5 shrink-0 rounded-full", DOT[step])}
            title={thesisStatusLabel(p.status)}
            aria-label={thesisStatusLabel(p.status)}
          />
        )}
      </div>

      <div className="min-w-0">
        {p.semesterName && <p className="text-xs text-muted-foreground">{p.semesterName}</p>}
        <h3 className="mt-1 font-display text-base font-bold leading-snug text-foreground group-hover:text-primary">
          {p.title}
        </h3>
        {p.supervisorName && <p className="mt-1.5 text-[13px] text-muted-foreground">{p.supervisorName}</p>}
      </div>

      <div className="mt-auto flex items-center gap-4 border-t pt-3 text-[13px] text-foreground [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-muted-foreground">
        <span className="inline-flex items-center gap-1.5" title="Số thành viên">
          <Users />
          <span className="font-mono tabular-nums">
            {p.memberCount}
            {p.maxStudents ? `/${p.maxStudents}` : ""}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5" title="Ngày bảo vệ">
          <CalendarDays />
          <span className={cn("font-mono tabular-nums", !p.defenseAt && "text-muted-foreground")}>
            {p.defenseAt ? fmtVnDate(p.defenseAt) : "—"}
          </span>
        </span>
      </div>
    </Link>
  );
}

function ListSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Skeleton className="h-16 w-full" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-56 w-full" />
        ))}
      </div>
    </div>
  );
}

/** Danh sách đồ án lấy từ hệ thống trường (và đồ án nhập tay), bấm vào để xem chi tiết */
export default function ThesisListPage() {
  const thesis = useMybkResource<ThesisPayload>({
    url: "/api/thesis",
    isEmpty: (d) => d.projects.length === 0,
  });
  const data = thesis.data;
  const [refreshing, setRefreshing] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const ok = await thesis.refresh(true);
      if (ok) toast.success("Đã cập nhật danh sách đồ án");
      else toast.error("Không thể làm mới đồ án");
    } finally {
      setRefreshing(false);
    }
  };
  const handleSaved = () => window.dispatchEvent(new Event("mt-mybk-updated"));
  const linkGoogle = () => startGoogleLink({ hint: "hcmut" });

  const manualModal = (
    <ManualProjectModal
      open={manualOpen}
      onClose={() => setManualOpen(false)}
      project={null}
      committee={null}
      onSaved={handleSaved}
    />
  );

  if (!data && thesis.status === "loading") return <ListSkeleton />;

  if (thesis.status === "error" && thesis.authRequired) {
    return (
      <div className="mx-auto max-w-2xl pt-10">
        <ConnectPrompt
          title="Bạn chưa đăng nhập"
          description="Đăng nhập Google để dùng phần Đồ án."
          actionLabel="Đăng nhập Google"
          onConnect={() => {
            window.location.href = "/login?next=%2Fthesis";
          }}
        />
      </div>
    );
  }

  if (thesis.status === "error" && !data) {
    return (
      <div className="mx-auto max-w-2xl pt-10">
        <ErrorState title="Không tải được đồ án" message={thesis.error ?? undefined} onRetry={thesis.retry} />
      </div>
    );
  }

  const projects = data?.projects ?? [];
  const linked = Boolean(data?.linked);

  // Chưa có đồ án nào
  if (projects.length === 0) {
    const expired = thesis.status === "sso-expired";
    return (
      <div className="mx-auto max-w-2xl space-y-3 pt-10">
        {expired || !linked ? (
          <EmptyState
            icon={<KeyRound />}
            title={expired ? "Phiên đăng nhập trường đã hết hạn" : "Chưa liên kết tài khoản HCMUT"}
            description="Liên kết Google @hcmut.edu.vn để tự lấy danh sách đồ án, hoặc nhập tay nếu chỉ muốn dùng công cụ quản lý."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={linkGoogle}>
                  Liên kết Google HCMUT
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setManualOpen(true)}>
                  <Pencil className="h-3.5 w-3.5" />
                  Nhập tay
                </Button>
              </div>
            }
          />
        ) : (
          <EmptyState
            icon={<FolderKanban />}
            title="Chưa thấy đồ án của bạn"
            description="Hệ thống trường chưa có đồ án nào gắn với tài khoản này. Bạn có thể làm mới, hoặc nhập thông tin tay để theo dõi."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="secondary" size="sm" onClick={handleRefresh} loading={refreshing}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Làm mới
                </Button>
                <Button size="sm" onClick={() => setManualOpen(true)}>
                  <Pencil className="h-3.5 w-3.5" />
                  Nhập tay
                </Button>
              </div>
            }
          />
        )}
        {manualModal}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      {thesis.isStale && (
        <StaleBanner
          lastSyncedAt={thesis.lastSyncedAt}
          message={thesis.error ?? "Đang hiển thị dữ liệu đồ án đã lưu, chưa cập nhật được từ trường"}
          refreshing={refreshing}
          onRefresh={linked ? handleRefresh : undefined}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3">
        <h1 className="flex items-center gap-2 font-display text-base font-bold text-foreground">
          <FolderKanban className="h-[18px] w-[18px] text-primary" />
          Đồ án của bạn
          <span className="font-mono text-sm font-normal text-muted-foreground">{projects.length}</span>
        </h1>
        {linked && (
          <MyBkSyncControls
            lastSyncedAt={thesis.lastSyncedAt}
            refreshing={refreshing || thesis.refreshing}
            failed={thesis.isStale}
            onRefresh={handleRefresh}
          />
        )}
      </div>

      <div className="mt-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {projects.map((p) => (
          <ProjectCard key={p.id} p={p} />
        ))}
      </div>
      {manualModal}
    </div>
  );
}
