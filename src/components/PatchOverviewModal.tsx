import { CATEGORY_LABEL } from "@/lib/labels";
import type { PatchItem, PatchSummary } from "@/lib/schema";
import type { ModalSlideData } from "./ModalDialogShell";

export function buildPatchOverviewSlide(
  patch: PatchSummary,
  items: PatchItem[],
  onSelectItem: (itemId: string) => void,
): ModalSlideData {
  const header = (
    <div className="space-y-1">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-y-0.5 sm:gap-x-2 font-mono text-[11px] ui-ink-muted">
        <span className="font-semibold text-[var(--accent)] whitespace-nowrap">
          v{patch.version} · {patch.server === "live" ? "LIVE" : "TEST"}
        </span>
        <span className="hidden sm:inline" aria-hidden="true">
          /
        </span>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="whitespace-nowrap">적용일 {patch.publishedAt}</span>
          {patch.updatedAt !== patch.publishedAt && (
            <>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">
                수정 반영 {patch.updatedAt}
              </span>
            </>
          )}
        </div>
      </div>
      <h2
        id="modal-overview-title"
        className="text-xl sm:text-2xl font-bold tracking-tight ui-ink leading-snug"
      >
        {patch.title}
      </h2>
    </div>
  );

  const body = (
    <div className="px-5 sm:px-8 py-5 sm:py-6 space-y-6">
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
                  <span className="min-w-0 ko-wrap">{line}</span>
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
                    <span className="min-w-0">
                      <span className="block text-sm ui-ink group-hover:text-[var(--accent)] transition-colors">
                        {item.title}
                      </span>
                      {item.subtitle && (
                        <span className="block text-xs font-medium text-[var(--accent)]">
                          {item.subtitle}
                        </span>
                      )}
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
  );

  return {
    key: "__overview__",
    labelledBy: "modal-overview-title",
    header,
    body,
  };
}
