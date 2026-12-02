import { useEffect, useMemo, useState } from "react";
import { useFocusTracker } from "@/lib/focusTracker";
import { CATEGORY_FILTER_ORDER } from "@/lib/labels";
import { rankPatchItems } from "@/lib/ranking";
import type { Category, FocusMetrics, PatchSummary } from "@/lib/schema";
import { AxiosStoryItem } from "./AxiosStoryItem";
import { PatchDetailModal } from "./PatchDetailModal";
import { PatchOverviewModal } from "./PatchOverviewModal";

interface AxiosPatchFeedProps {
  patch: PatchSummary;
}

export function AxiosPatchFeed({ patch }: AxiosPatchFeedProps) {
  const [category, setCategory] = useState<Category | "all">("all");
  const [remoteMetrics, setRemoteMetrics] = useState<
    Record<string, FocusMetrics>
  >({});
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/focus?patchId=${encodeURIComponent(patch.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: Record<string, FocusMetrics> } | null) => {
        if (!cancelled && data?.items) {
          setRemoteMetrics(data.items);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [patch.id]);

  const { activeItemId, registerElement, onCardEnter, onCardLeave } =
    useFocusTracker({
      patchId: patch.id,
      expandedItemId: expandedItemId ?? (overviewOpen ? "__overview__" : null),
    });

  const rankedAll = useMemo(
    () => rankPatchItems(patch.items, remoteMetrics),
    [patch.items, remoteMetrics],
  );

  const filtered = useMemo(() => {
    if (category === "all") return rankedAll;
    return rankedAll.filter((item) => item.category === category);
  }, [rankedAll, category]);

  const expandedItem = useMemo(
    () => rankedAll.find((i) => i.id === expandedItemId) ?? null,
    [rankedAll, expandedItemId],
  );

  return (
    <div className="space-y-6">
      {/* Patch Header Strip (Axios Masthead Style) */}
      <section className="space-y-3 border-b ui-divider pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-mono ui-ink-muted">
            <span className="text-[var(--accent)] font-semibold">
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
          {patch.sourceUrl && (
            <a
              href={patch.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="footer-ghost-btn text-xs font-medium"
            >
              공식 원문 ↗
            </a>
          )}
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight ui-ink leading-tight">
          {patch.title}
        </h1>

        {/* Borderless Category Filter Strip */}
        <nav
          aria-label="카테고리 필터"
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1"
        >
          {CATEGORY_FILTER_ORDER.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                data-active={active ? "true" : "false"}
                onClick={() => setCategory(c.id)}
                className="obs-trigger-btn inline-flex flex-col items-center gap-1 text-xs sm:text-[13px] font-semibold tracking-tight whitespace-nowrap cursor-pointer"
              >
                <span className="leading-none">{c.label}</span>
                <span className="obs-trigger-indicator" aria-hidden="true" />
              </button>
            );
          })}
        </nav>
      </section>

      {/* Main Feed: Top full-width Patch Overview + 1–2 col uniform story grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {category === "all" && (
          <article
            ref={(el) => registerElement("__overview__", el)}
            data-focused={
              overviewOpen || activeItemId === "__overview__" ? "true" : "false"
            }
            onMouseEnter={() => onCardEnter("__overview__")}
            onMouseLeave={() => onCardLeave()}
            onClick={(e) => {
              e.currentTarget.blur();
              setOverviewOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setOverviewOpen(true);
              }
            }}
            role="button"
            tabIndex={0}
            aria-label="패치 전체 요약 자세히 보기"
            className="axios-article lg:col-span-2 rounded-2xl p-5 sm:p-6 space-y-4 cursor-pointer text-left"
          >
            <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              패치 전체 요약
            </div>

            <ol className="space-y-2 text-sm sm:text-[15px] leading-relaxed ui-ink">
              {patch.tldr.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-bold text-[var(--accent)] pt-0.5 shrink-0">
                    0{idx + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>

            {patch.diff_from_prev.length > 0 && (
              <div className="border-t ui-divider pt-3.5 space-y-1.5 text-xs">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider ui-ink-muted">
                  수정 공지 변경점
                </div>
                {patch.diff_from_prev.map((d, idx) => (
                  <p key={idx} className="ui-ink-sub leading-relaxed">
                    <strong className="font-semibold text-[var(--accent)]">
                      {d.category}
                    </strong>{" "}
                    — <span className="ui-ink font-medium">{d.summary}</span>
                  </p>
                ))}
              </div>
            )}
          </article>
        )}

        {filtered.length === 0 ? (
          <div className="axios-article lg:col-span-2 rounded-2xl p-8 text-center text-sm ui-ink-muted">
            선택한 카테고리에 해당하는 패치 항목이 없습니다.
          </div>
        ) : (
          filtered.map((item) => (
            <AxiosStoryItem
              key={item.id}
              item={item}
              isFocused={activeItemId === item.id}
              registerRef={registerElement}
              onHoverChange={(hovered) =>
                hovered ? onCardEnter(item.id) : onCardLeave()
              }
              onOpenDetail={() => setExpandedItemId(item.id)}
            />
          ))
        )}
      </section>

      {/* Expanded Borderless Patch Overview Modal */}
      <PatchOverviewModal
        open={overviewOpen}
        patch={patch}
        items={rankedAll}
        onClose={() => setOverviewOpen(false)}
        onSelectItem={(itemId) => {
          setOverviewOpen(false);
          setExpandedItemId(itemId);
        }}
      />

      {/* Expanded Borderless Original Full Text Modal */}
      <PatchDetailModal
        item={expandedItem}
        sourceUrl={patch.sourceUrl}
        onClose={() => setExpandedItemId(null)}
      />
    </div>
  );
}
