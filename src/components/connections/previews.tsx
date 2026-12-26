"use client";

// Ảnh minh họa cho các tính năng trong danh mục ứng dụng (catalog.ts), khóa theo `feature.id`.
// Dựng bằng giao diện với dữ liệu mẫu (không phải dữ liệu thật của người dùng), tự đổi theo sáng/tối.

import { cn } from "@/lib/utils";

// =============================================================================================
// Khung ảnh minh họa
// =============================================================================================

const H = (hue: string, a = 1) => `hsl(${hue} / ${a})`;

function Bar({ w, className }: { w: string; className?: string }) {
  return <span className={cn("block h-1.5 rounded-full bg-foreground/10", className)} style={{ width: w }} />;
}

/** Khung giả trình duyệt bao quanh ảnh minh họa */
export function PreviewFrame({
  url,
  hue,
  image,
  alt,
  children,
}: {
  url: string;
  hue: string;
  image?: string;
  alt: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="overflow-hidden rounded-xl border bg-background shadow-sm"
      style={{ boxShadow: `0 18px 40px -24px ${H(hue, 0.55)}` }}
    >
      <div className="flex items-center gap-2 border-b bg-muted/40 px-3 py-2">
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-2 w-2 rounded-full bg-foreground/15" />
          ))}
        </span>
        <span className="mx-auto truncate rounded-md bg-background px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          {url}
        </span>
        <span className="w-6" />
      </div>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt={alt} className="aspect-[16/9] w-full object-cover object-top" />
      ) : (
        <div className="aspect-[16/9] w-full overflow-hidden p-4" aria-hidden>
          {children}
        </div>
      )}
    </div>
  );
}

// =============================================================================================
// Ảnh minh họa: myBK
// =============================================================================================

const TT_HUE = "152 38% 46%";
const EX_HUE = "27 60% 54%";
const GR_HUE = "42 56% 52%";

function TimetablePreview() {
  const days = ["T2", "T3", "T4", "T5", "T6", "T7"];
  const blocks: [number, number, number, string, string][] = [
    // ngày, bắt đầu (0–1), cao, tên, hue
    [0, 0.02, 0.3, "Giải tích 2", TT_HUE],
    [0, 0.55, 0.28, "Hệ điều hành", "199 58% 52%"],
    [1, 0.18, 0.32, "Cấu trúc DL", "262 40% 60%"],
    [2, 0.02, 0.22, "Vật lý 1", "350 50% 60%"],
    [2, 0.48, 0.34, "Mạng máy tính", EX_HUE],
    [3, 0.3, 0.3, "Hệ điều hành", "199 58% 52%"],
    [4, 0.05, 0.28, "Xác suất TK", GR_HUE],
    [4, 0.62, 0.3, "Cấu trúc DL", "262 40% 60%"],
    [5, 0.15, 0.26, "Giáo dục QP", "180 38% 46%"],
  ];
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Tuần 50 · HK1 2026–2027</span>
        <span className="rounded-md px-1.5 py-px text-[10px] font-semibold" style={{ background: H(TT_HUE, 0.15), color: H(TT_HUE) }}>
          18 tiết
        </span>
      </div>
      <div className="grid flex-1 grid-cols-6 gap-1.5">
        {days.map((d, i) => (
          <div key={d} className="flex flex-col gap-1">
            <span className="text-center text-[10px] font-semibold text-muted-foreground">{d}</span>
            <div className="relative flex-1 rounded-md bg-muted/50">
              {blocks
                .filter((b) => b[0] === i)
                .map(([, top, h, name, hue]) => (
                  <span
                    key={name + top}
                    className="absolute inset-x-0.5 overflow-hidden rounded-[5px] border-l-2 px-1 py-0.5 text-[9px] font-semibold leading-tight"
                    style={{ top: `${top * 100}%`, height: `${h * 100}%`, background: H(hue, 0.16), borderColor: H(hue), color: H(hue) }}
                  >
                    {name}
                  </span>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ExamsPreview() {
  const rows = [
    ["15", "12", "Hệ điều hành", "Cuối kỳ · 07:00 · H6-301", "còn 7 ngày"],
    ["18", "12", "Mạng máy tính", "Cuối kỳ · 13:00 · H1-202", "còn 10 ngày"],
    ["22", "12", "Xác suất thống kê", "Cuối kỳ · 09:30 · H6-105", "còn 14 ngày"],
  ];
  return (
    <div className="flex h-full flex-col gap-2">
      <span className="text-[11px] font-semibold text-foreground">Lịch thi cuối kỳ</span>
      {rows.map(([d, m, name, meta, left], i) => (
        <div key={name} className="flex items-center gap-2.5 rounded-lg border bg-card p-2">
          <span
            className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-md leading-none"
            style={{ background: H(EX_HUE, i === 0 ? 0.2 : 0.1), color: H(EX_HUE) }}
          >
            <span className="text-sm font-bold">{d}</span>
            <span className="text-[8px] font-semibold">TH {m}</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11px] font-semibold text-foreground">{name}</span>
            <span className="block truncate text-[10px] text-muted-foreground">{meta}</span>
          </span>
          <span className="shrink-0 rounded-md bg-muted px-1.5 py-px text-[9px] font-semibold text-muted-foreground">{left}</span>
        </div>
      ))}
    </div>
  );
}

function GradesPreview() {
  const sems = [3.1, 3.25, 3.4, 3.2, 3.55, 3.62];
  return (
    <div className="grid h-full grid-cols-[auto_1fr] gap-4">
      <div className="flex flex-col justify-center gap-3">
        <div>
          <p className="text-[10px] font-semibold text-muted-foreground">Điểm TBTL</p>
          <p className="font-display text-3xl font-bold" style={{ color: H(GR_HUE) }}>3.42</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold text-muted-foreground">Tín chỉ tích lũy</p>
          <p className="font-display text-lg font-bold text-foreground">98</p>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[10px] font-semibold text-muted-foreground">Điểm trung bình theo học kỳ</span>
        <div className="flex flex-1 items-end gap-2 border-b pb-1">
          {sems.map((v, i) => (
            <span key={i} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[9px] font-semibold text-muted-foreground">{v.toFixed(2)}</span>
              <span
                className="w-full rounded-t-[4px]"
                style={{ height: `${((v - 2.5) / 1.5) * 100}px`, maxHeight: "100%", background: H(GR_HUE, i === sems.length - 1 ? 1 : 0.45) }}
              />
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          {sems.map((_, i) => (
            <span key={i} className="flex-1 text-center text-[9px] text-muted-foreground">HK{i + 1}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function CurriculumPreview() {
  const groups: [string, number, number][] = [
    ["Đại cương", 42, 42],
    ["Cơ sở ngành", 30, 36],
    ["Chuyên ngành", 18, 34],
    ["Tự chọn", 8, 12],
    ["Đồ án, thực tập", 0, 4],
  ];
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="flex items-end justify-between">
        <span className="text-[11px] font-semibold text-foreground">Tiến độ chương trình đào tạo</span>
        <span className="text-[11px] font-bold" style={{ color: H(GR_HUE) }}>98/128 tín chỉ</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full" style={{ width: "77%", background: H(GR_HUE) }} />
      </div>
      <div className="mt-1 flex flex-col gap-2">
        {groups.map(([name, done, total]) => (
          <div key={name} className="grid grid-cols-[96px_1fr_44px] items-center gap-2">
            <span className="truncate text-[10px] text-muted-foreground">{name}</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full" style={{ width: `${(done / total) * 100}%`, background: H(TT_HUE, 0.8) }} />
            </span>
            <span className="text-right text-[10px] font-semibold text-foreground">{done}/{total}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// =============================================================================================
// Ảnh minh họa: Hệ thống đồ án
// =============================================================================================

const TH_HUE = "180 38% 46%";

function ThesisPreview() {
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="rounded-lg border bg-card p-3">
        <span className="rounded-md px-1.5 py-px text-[9px] font-semibold" style={{ background: H(TH_HUE, 0.15), color: H(TH_HUE) }}>
          Đồ án chuyên ngành · HK1
        </span>
        <p className="mt-1.5 text-[12px] font-semibold leading-snug text-foreground">Hệ thống gợi ý lịch học cá nhân hóa</p>
        <div className="mt-2 grid grid-cols-2 gap-2 text-[10px]">
          <span className="text-muted-foreground">GVHD<span className="block font-semibold text-foreground">TS. Nguyễn Văn A</span></span>
          <span className="text-muted-foreground">Nhóm<span className="block font-semibold text-foreground">3 thành viên</span></span>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[
          ["Mốc tiếp theo", "Nộp báo cáo GĐ1"],
          ["Hạn", "20/12"],
          ["Hội đồng", "Chưa xếp"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-muted/50 p-2">
            <p className="text-[9px] text-muted-foreground">{k}</p>
            <p className="text-[11px] font-semibold text-foreground">{v}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function TimelinePreview() {
  const steps: [string, string, "done" | "now" | "next"][] = [
    ["Đăng ký đề tài", "15/09", "done"],
    ["Duyệt đề cương", "05/10", "done"],
    ["Nộp báo cáo giai đoạn 1", "20/12", "now"],
    ["Bảo vệ trước hội đồng", "10/01", "next"],
  ];
  return (
    <div className="flex h-full flex-col justify-center gap-0">
      {steps.map(([name, date, st], i) => (
        <div key={name} className="flex gap-3">
          <div className="flex flex-col items-center">
            <span
              className="mt-0.5 h-3 w-3 shrink-0 rounded-full border-2"
              style={{
                borderColor: st === "next" ? "hsl(var(--border))" : H(TH_HUE),
                background: st === "done" ? H(TH_HUE) : "transparent",
                boxShadow: st === "now" ? `0 0 0 4px ${H(TH_HUE, 0.18)}` : undefined,
              }}
            />
            {i < steps.length - 1 && <span className="w-px flex-1 bg-border" />}
          </div>
          <div className="pb-4">
            <p className={cn("text-[11px] font-semibold", st === "next" ? "text-muted-foreground" : "text-foreground")}>{name}</p>
            <p className="text-[10px] text-muted-foreground">{date}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function MeetingsPreview() {
  return (
    <div className="grid h-full grid-cols-2 gap-3">
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-semibold text-foreground">Cuộc họp</span>
        {[
          ["Th 4, 10/12", "Họp tiến độ tuần 12"],
          ["Th 4, 17/12", "Duyệt bản nháp báo cáo"],
        ].map(([d, t]) => (
          <div key={t} className="rounded-lg border-l-2 bg-muted/40 px-2 py-1.5" style={{ borderColor: H(TH_HUE) }}>
            <p className="text-[9px] font-semibold" style={{ color: H(TH_HUE) }}>{d}</p>
            <p className="text-[10px] text-foreground">{t}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-semibold text-foreground">Việc cần làm</span>
        {[
          ["Viết chương 2", true],
          ["Vẽ sơ đồ kiến trúc", true],
          ["Chạy thử nghiệm", false],
          ["Sửa theo góp ý GVHD", false],
        ].map(([t, done]) => (
          <div key={t as string} className="flex items-center gap-1.5">
            <span
              className="flex h-3 w-3 shrink-0 items-center justify-center rounded-[3px] border"
              style={done ? { background: H(TH_HUE), borderColor: H(TH_HUE) } : undefined}
            />
            <span className={cn("text-[10px]", done ? "text-muted-foreground line-through" : "text-foreground")}>{t}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// =============================================================================================
// Ảnh minh họa: ứng dụng sắp có
// =============================================================================================

const BK_HUE = "214 62% 50%";
const TG_HUE = "200 80% 50%";

function DeadlinesPreview() {
  const rows: [string, string, string, boolean][] = [
    ["Hệ điều hành", "Lab 4: Lập lịch CPU", "Hôm nay, 23:59", false],
    ["Mạng máy tính", "Quiz chương 5", "Ngày mai, 21:00", false],
    ["Cấu trúc dữ liệu", "Bài tập lớn 2", "Th 6, 12/12", false],
    ["Xác suất thống kê", "Bài tập tuần 11", "Đã nộp", true],
  ];
  return (
    <div className="flex h-full flex-col gap-1.5">
      <span className="text-[11px] font-semibold text-foreground">Tuần này cần nộp</span>
      {rows.map(([course, task, due, done], i) => (
        <div key={task} className={cn("flex items-center gap-2.5 rounded-lg border px-2.5 py-1.5", done ? "bg-muted/40" : "bg-card")}>
          <span
            className="h-7 w-1 shrink-0 rounded-full"
            style={{ background: done ? "hsl(var(--border))" : H(i === 0 ? EX_HUE : BK_HUE) }}
          />
          <span className="min-w-0 flex-1">
            <span className={cn("block truncate text-[11px] font-semibold", done ? "text-muted-foreground line-through" : "text-foreground")}>
              {task}
            </span>
            <span className="block truncate text-[9px] text-muted-foreground">{course}</span>
          </span>
          <span
            className="shrink-0 rounded-md px-1.5 py-px text-[9px] font-semibold"
            style={{ background: H(i === 0 ? EX_HUE : BK_HUE, 0.14), color: done ? undefined : H(i === 0 ? EX_HUE : BK_HUE) }}
          >
            {due}
          </span>
        </div>
      ))}
    </div>
  );
}

function TelegramPreview() {
  const msgs = [
    ["📊 Có điểm CO2017", "CO2017 Hệ điều hành: 8.2 (B+)"],
    ["📝 Đổi lịch thi CO3093", "CO3093 Mạng máy tính (cuối kỳ): phòng B6-110 → B6-405"],
    ["📅 07:00 học CO2003", "Cấu trúc dữ liệu và giải thuật, B1-201, CS2"],
  ];
  return (
    <div className="mx-auto flex h-full max-w-xs flex-col gap-2 rounded-xl bg-muted/50 p-3">
      <div className="flex items-center gap-2 border-b pb-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: H(TG_HUE) }}>
          MT
        </span>
        <span className="text-[11px] font-semibold text-foreground">MTWorkspace Bot</span>
      </div>
      {msgs.map(([title, body]) => (
        <div key={title} className="w-[88%] rounded-xl rounded-tl-sm bg-card px-2.5 py-1.5 shadow-sm">
          <p className="text-[10px] font-semibold text-foreground">{title}</p>
          <p className="text-[9px] text-muted-foreground">{body}</p>
          <Bar w="40%" className="mt-1 h-1" />
        </div>
      ))}
    </div>
  );
}

/** Ảnh minh họa theo `feature.id` trong catalog */
export const PREVIEWS: Partial<Record<string, () => React.ReactElement>> = {
  timetable: TimetablePreview,
  exams: ExamsPreview,
  grades: GradesPreview,
  curriculum: CurriculumPreview,
  project: ThesisPreview,
  timeline: TimelinePreview,
  meetings: MeetingsPreview,
  deadlines: DeadlinesPreview,
  telegram: TelegramPreview,
};
