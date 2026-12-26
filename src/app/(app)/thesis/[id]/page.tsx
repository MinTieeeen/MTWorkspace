"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CalendarClock,
  FolderKanban,
  ListChecks,
  NotebookPen,
  Pencil,
  Link2,
  ArrowLeft,
  Gavel,
} from "lucide-react";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ConnectPrompt,
  EmptyState,
  ErrorState,
  StaleBanner,
} from "@/components/ui/state";
import { ProjectInfoCard } from "@/components/thesis/overview-cards";
import { CommitteeTab } from "@/components/thesis/committee-tab";
import { MilestoneRoadmap } from "@/components/thesis/milestone-roadmap";
import { LinksTab } from "@/components/thesis/links-tab";
import { MeetingsTab } from "@/components/thesis/meetings-tab";
import { NotesTab } from "@/components/thesis/notes-tab";
import { TasksTab } from "@/components/thesis/tasks-tab";
import { MyBkSyncControls } from "@/components/mybk/sync-controls";
import { ManualProjectModal } from "@/components/thesis/manual-project-modal";
import { ApprovalStatusModal } from "@/components/thesis/approval-status-modal";
import { useMybkResource } from "@/lib/use-mybk-resource";
import type { ThesisPayload } from "@/lib/thesis/types";
import { startGoogleLink } from "@/lib/auth/links";

type Tab = "overview" | "committee" | "meetings" | "tasks" | "notes" | "links";

const TABS = [
  { value: "overview", label: "Tổng quan", icon: <FolderKanban className="h-4 w-4" /> },
  { value: "committee", label: "Hội đồng", icon: <Gavel className="h-4 w-4" /> },
  { value: "meetings", label: "Cuộc họp", icon: <CalendarClock className="h-4 w-4" /> },
  { value: "tasks", label: "Công việc", icon: <ListChecks className="h-4 w-4" /> },
  { value: "notes", label: "Ghi chú", icon: <NotebookPen className="h-4 w-4" /> },
  { value: "links", label: "Tài liệu", icon: <Link2 className="h-4 w-4" /> },
] as const;

function ThesisSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-96 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

/** Chi tiết một đồ án: các tab Tổng quan, Hội đồng, Cuộc họp… */
export default function ThesisDetailPage() {
  const { id } = useParams<{ id: string }>();
  const thesis = useMybkResource<ThesisPayload>({
    url: `/api/thesis?project=${encodeURIComponent(id)}`,
    isEmpty: (d) => !d.project,
  });
  const data = thesis.data;

  const [tab, setTab] = useState<Tab>("overview");
  const [refreshing, setRefreshing] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  // Cập nhật mỗi 30 giây để đổi trạng thái mốc đúng lúc
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const ok = await thesis.refresh(true);
      if (ok) toast.success("Đã cập nhật Đồ án");
      else toast.error("Không thể làm mới Đồ án");
    } finally {
      setRefreshing(false);
    }
  };

  /** Sau khi lưu nhập tay: yêu cầu hook tải lại */
  const handleSaved = () => window.dispatchEvent(new Event("mt-mybk-updated"));

  // Liên kết Google @hcmut.edu.vn để đồng bộ đồ án từ hệ thống trường
  const linkGoogle = () => startGoogleLink({ hint: "hcmut" });

  if ((!data && thesis.status === "loading") || nowMs === null) {
    return <ThesisSkeleton />;
  }

  if (thesis.status === "error" && thesis.authRequired) {
    return (
      <div className="mx-auto max-w-2xl pt-10">
        <ConnectPrompt
          title="Bạn chưa đăng nhập"
          description="Đăng nhập Google để dùng phần Đồ án."
          actionLabel="Đăng nhập Google"
          onConnect={() => {
            window.location.href = `/login?next=${encodeURIComponent(`/thesis/${id}`)}`;
          }}
        />
      </div>
    );
  }

  if (thesis.status === "error") {
    return (
      <div className="mx-auto max-w-2xl pt-10">
        <ErrorState
          title="Không tải được đồ án"
          message={thesis.error ?? undefined}
          onRetry={thesis.retry}
        />
      </div>
    );
  }

  const project = data?.project ?? null;

  // Phiên trường hết hạn mà chưa có dữ liệu đã lưu
  if (!project && (thesis.status === "sso-expired" || thesis.status === "not-connected")) {
    const expired = thesis.status === "sso-expired";
    return (
      <div className="mx-auto max-w-2xl space-y-3 pt-10">
        <ConnectPrompt
          expired={expired}
          title={expired ? "Phiên đăng nhập trường đã hết hạn" : "Chưa liên kết tài khoản HCMUT"}
          description="Đăng nhập Google bằng tài khoản @hcmut.edu.vn để lấy thông tin đồ án từ hệ thống của trường."
          actionLabel="Liên kết Google HCMUT"
          onConnect={linkGoogle}
        />
        <div className="text-center">
          <Link href="/thesis" className="text-[13px] font-semibold text-primary hover:underline">
            Về danh sách đồ án
          </Link>
        </div>
      </div>
    );
  }

  // Không có đồ án này (đã xóa, hoặc không thuộc tài khoản)
  if (!project) {
    return (
      <div className="mx-auto max-w-2xl pt-10">
        <EmptyState
          icon={<FolderKanban />}
          title="Không tìm thấy đồ án"
          description="Đồ án này không còn trong danh sách của bạn."
          action={
            <Link href="/thesis">
              <Button size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                Về danh sách đồ án
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const isManual = project.source === "MANUAL";
  const milestones = data?.milestones ?? [];
  const committee = data?.committee ?? null;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      {thesis.isStale && (
        <StaleBanner
          lastSyncedAt={thesis.lastSyncedAt}
          message={thesis.error ?? "Đang hiển thị dữ liệu đồ án đã lưu, chưa cập nhật được từ trường"}
          refreshing={refreshing}
          onRefresh={data?.linked ? handleRefresh : undefined}
        />
      )}

      {/* ===== Điều khiển: quay lại · tab · sửa · làm mới ===== */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Link
            href="/thesis"
            aria-label="Về danh sách đồ án"
            title="Về danh sách đồ án"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <SegmentedTabs
            value={tab}
            onChange={setTab}
            options={TABS.map((t) => ({ value: t.value, label: t.label, icon: t.icon }))}
            className="max-w-full overflow-x-auto"
          />
        </div>
        <div className="flex items-center gap-2">
          {isManual && (
            <Button variant="secondary" size="sm" onClick={() => setManualOpen(true)}>
              <Pencil className="h-3.5 w-3.5" />
              Sửa
            </Button>
          )}
          {data?.linked && (
            <MyBkSyncControls
              lastSyncedAt={thesis.lastSyncedAt}
              refreshing={refreshing || thesis.refreshing}
              failed={thesis.isStale}
              onRefresh={handleRefresh}
            />
          )}
        </div>
      </div>

      {tab === "overview" ? (
        <div className="mt-stagger space-y-4">
          <ProjectInfoCard
            project={project}
            committee={committee}
            onOpenStatus={() => setStatusOpen(true)}
            onOpenCommittee={() => setTab("committee")}
          />
          <MilestoneRoadmap milestones={milestones} nowMs={nowMs} />
        </div>
      ) : tab === "committee" ? (
        <CommitteeTab committee={committee} project={project} nowMs={nowMs} />
      ) : tab === "meetings" ? (
        <MeetingsTab project={project} nowMs={nowMs} />
      ) : tab === "tasks" ? (
        <TasksTab project={project} nowMs={nowMs} />
      ) : tab === "notes" ? (
        <NotesTab project={project} nowMs={nowMs} />
      ) : (
        <LinksTab project={project} />
      )}

      <ApprovalStatusModal
        open={statusOpen}
        onClose={() => setStatusOpen(false)}
        project={project}
      />
      <ManualProjectModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        project={isManual ? project : null}
        committee={isManual ? committee : null}
        onSaved={handleSaved}
      />
    </div>
  );
}
