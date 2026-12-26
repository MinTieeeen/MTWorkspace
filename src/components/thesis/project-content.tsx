"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { looksLikeHtml, sanitizeHtml } from "@/lib/thesis/sanitize-html";
import type { BilingualText } from "@/lib/thesis/types";

type Section = "description" | "requirements" | "references";
type Lang = "vi" | "en";

const SECTIONS: { value: Section; label: string }[] = [
  { value: "description", label: "Mô tả" },
  { value: "requirements", label: "Yêu cầu" },
  { value: "references", label: "Tài liệu tham khảo" },
];

/** Chiều cao khi thu gọn */
const COLLAPSED_PX = 260;

const PROSE =
  "text-sm leading-relaxed text-foreground [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h1]:font-display [&_h1]:text-lg [&_h1]:font-bold [&_h2]:font-display [&_h2]:text-base [&_h2]:font-bold [&_h3]:font-semibold [&_li]:mb-1 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-3 [&_p:empty]:hidden [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5";

const EMPTY: BilingualText = { vi: null, en: null };
const hasText = (t?: BilingualText) => Boolean(t && (t.vi || t.en));

/** Ba phần nội dung của một đề tài (của mình hoặc đề tài cùng hội đồng) */
export type TopicContent = Partial<Record<Section, BilingualText>>;

/** Nội dung đề tài (mô tả, yêu cầu, tài liệu tham khảo), song ngữ, thu gọn khi dài */
export function ProjectContent({ project }: { project: TopicContent }) {
  const available = SECTIONS.filter((s) => hasText(project[s.value]));
  const [section, setSection] = useState<Section>(available[0]?.value ?? "description");
  const [lang, setLang] = useState<Lang>("vi");
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  const text = project[section] ?? EMPTY;
  // Bản tiếng đã chọn trống thì rơi về bản còn lại
  const shown = text[lang] || text[lang === "vi" ? "en" : "vi"];
  const hasEn = Boolean(text.en);
  // Nội dung từ trường thường là HTML: lọc rồi mới hiển thị
  const safeHtml = useMemo(() => (shown && looksLikeHtml(shown) ? sanitizeHtml(shown) : null), [shown]);

  useEffect(() => {
    setExpanded(false);
    const el = bodyRef.current;
    setOverflows(Boolean(el && el.scrollHeight > COLLAPSED_PX + 24));
  }, [section, lang, shown]);

  if (available.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedTabs value={section} onChange={setSection} options={available} />
        {hasEn && (
          <SegmentedTabs
            value={lang}
            onChange={setLang}
            options={[
              { value: "vi", label: "VI" },
              { value: "en", label: "EN" },
            ]}
          />
        )}
      </div>

      <div className="relative rounded-xl border px-4 py-3">
        <div
          ref={bodyRef}
          className={cn("overflow-hidden transition-[max-height]", !expanded && overflows && "[mask-image:linear-gradient(to_bottom,black_70%,transparent)]")}
          style={{ maxHeight: expanded || !overflows ? undefined : COLLAPSED_PX }}
        >
          {safeHtml ? (
            <div className={PROSE} dangerouslySetInnerHTML={{ __html: safeHtml }} />
          ) : shown ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{shown}</p>
          ) : (
            <p className="py-6 text-center text-[13px] text-muted-foreground">Chưa có nội dung.</p>
          )}
        </div>
        {overflows && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"
          >
            {expanded ? "Thu gọn" : "Xem toàn bộ"}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} />
          </button>
        )}
      </div>
    </section>
  );
}
