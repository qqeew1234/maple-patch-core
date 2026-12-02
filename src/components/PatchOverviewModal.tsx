import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { CATEGORY_LABEL } from "@/lib/labels";
import type { RankedPatchItem } from "@/lib/ranking";
import type { PatchSummary } from "@/lib/schema";

interface PatchOverviewModalProps {
  open: boolean;
  patch: PatchSummary;
  items: RankedPatchItem[];
  onClose: () => void;
  onSelectItem: (itemId: string) => void;
}

export function PatchOverviewModal({
  open,
  patch,
  items,
  onClose,
  onSelectItem,
}: PatchOverviewModalProps) {
  const [scrollRatio, setScrollRatio] = useState(0);

  useEffect(() => {
    setScrollRatio(0);
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) {
      setScrollRatio(0);
      return;
    }
    const ratio = max - el.scrollTop <= 2 ? 1 : Math.min(1, Math.max(0, el.scrollTop / max));
    setScrollRatio(ratio);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-overview-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#13284a]/30 dark:bg-[#050a18]/70 backdrop-blur-sm p-4 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-perimeter-ring w-full max-w-3xl"
        style={{ ["--scroll-ratio" as string]: scrollRatio >= 1 ? 1.005 : scrollRatio }}
      >
        <div
          onScroll={handleScroll}
          className="modal-shell modal-scroll-hidden w-full max-h-[85vh] overflow-y-auto"
        >
          {/* Sticky Dock Header matching main page */}
          <div className="ui-dock-top sticky top-0 z-10 px-6 sm:px-8 py-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] ui-ink-muted">
                <span className="font-semibold text-[var(--accent)]">
                  v{patch.version} · {patch.server === "live" ? "LIVE" : "TEST"}
                </span>
                <span>/</span>
                <span>적용일 {patch.publishedAt}</span>
                {patch.updatedAt !== patch.publishedAt && (
                  <>
                    <span>/</span>
                    <span>수정 반영 {patch.updatedAt}</span>
                  </>
                )}
              </div>
              <h2
                id="modal-overview-title"
                className="text-lg sm:text-xl font-bold tracking-tight ui-ink leading-snug"
              >
                {patch.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 ui-ink-muted hover:ui-ink transition-colors cursor-pointer shrink-0"
              aria-label="닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

        {/* Body */}
        <div className="px-6 sm:px-8 py-6 space-y-6">
          {/* Full 3-line summary */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                패치 전체 요약
              </h3>
              {patch.sourceUrl && (
                <a
                  href={patch.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-ghost-btn text-xs font-medium"
                >
                  공식 공지 전체 보기 ↗
                </a>
              )}
            </div>
            <ol className="border-l-2 border-[var(--accent)] pl-4 space-y-2.5 text-sm sm:text-[15px] leading-relaxed ui-ink">
              {patch.tldr.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-bold text-[var(--accent)] pt-0.5 shrink-0">
                    0{idx + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </section>

          {/* Revision Diffs */}
          {patch.diff_from_prev.length > 0 && (
            <section className="border-t ui-divider pt-5 space-y-3">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider ui-ink-muted">
                수정 공지 변경점
              </h3>
              <div className="space-y-3 text-sm">
                {patch.diff_from_prev.map((d, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="font-mono text-[11px] font-semibold text-[var(--accent)]">
                      {d.category}
                    </div>
                    <p className="font-semibold ui-ink">{d.summary}</p>
                    <p className="text-xs ui-ink-sub leading-relaxed">{d.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Quick item index */}
          <section className="border-t ui-divider pt-5 space-y-2.5">
            <h3 className="font-mono text-xs font-semibold uppercase tracking-wider ui-ink-muted">
              포함된 변경 항목 ({items.length})
            </h3>
            <ul className="divide-y divide-[var(--line-inner)]">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectItem(item.id)}
                    className="w-full py-2.5 flex items-baseline justify-between gap-3 text-left group cursor-pointer"
                  >
                    <span className="text-sm ui-ink group-hover:text-[var(--accent)] transition-colors">
                      {item.title}
                    </span>
                    <span className="font-mono text-[11px] ui-ink-muted shrink-0">
                      {CATEGORY_LABEL[item.category]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
        </div>
      </div>
    </div>
  );
}
