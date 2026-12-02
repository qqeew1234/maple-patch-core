import { useEffect, useMemo, useState } from "react";
import { CATEGORY_FILTER_ORDER } from "@/lib/labels";
import {
  defaultMetricsStore,
  rankPatchItems,
  type PersistedPatchEngagement,
} from "@/lib/ranking";
import type { Category, PatchSummary } from "@/lib/schema";
import { AxiosStoryItem } from "./AxiosStoryItem";

interface AxiosPatchFeedProps {
  patch: PatchSummary;
}

const EMPTY_STATE: PersistedPatchEngagement = {
  metricsDelta: {},
  reactedIds: [],
  comments: {},
};

export function AxiosPatchFeed({ patch }: AxiosPatchFeedProps) {
  const [category, setCategory] = useState<Category | "all">("all");
  const [engagement, setEngagement] =
    useState<PersistedPatchEngagement>(EMPTY_STATE);

  useEffect(() => {
    setEngagement(defaultMetricsStore.load(patch.id));
  }, [patch.id]);

  const persist = (next: PersistedPatchEngagement) => {
    setEngagement(next);
    defaultMetricsStore.save(patch.id, next);
  };

  const handleView = (itemId: string) => {
    const cur = engagement.metricsDelta[itemId] ?? {
      views: 0,
      comments: 0,
      reactions: 0,
    };
    persist({
      ...engagement,
      metricsDelta: {
        ...engagement.metricsDelta,
        [itemId]: { ...cur, views: cur.views + 1 },
      },
    });
  };

  const handleReact = (itemId: string) => {
    const already = engagement.reactedIds.includes(itemId);
    const cur = engagement.metricsDelta[itemId] ?? {
      views: 0,
      comments: 0,
      reactions: 0,
    };
    persist({
      ...engagement,
      reactedIds: already
        ? engagement.reactedIds.filter((id) => id !== itemId)
        : [...engagement.reactedIds, itemId],
      metricsDelta: {
        ...engagement.metricsDelta,
        [itemId]: {
          ...cur,
          reactions: Math.max(0, cur.reactions + (already ? -1 : 1)),
        },
      },
    });
  };

  const handleAddComment = (itemId: string, body: string) => {
    const cur = engagement.metricsDelta[itemId] ?? {
      views: 0,
      comments: 0,
      reactions: 0,
    };
    const prevComments = engagement.comments[itemId] ?? [];
    const now = new Date();
    const createdAt = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes(),
    ).padStart(2, "0")}`;

    persist({
      ...engagement,
      metricsDelta: {
        ...engagement.metricsDelta,
        [itemId]: { ...cur, comments: cur.comments + 1 },
      },
      comments: {
        ...engagement.comments,
        [itemId]: [
          ...prevComments,
          {
            id: `${Date.now()}`,
            author: "방문자",
            body,
            createdAt,
          },
        ],
      },
    });
  };

  const rankedAll = useMemo(
    () => rankPatchItems(patch.items, engagement.metricsDelta, "exposure"),
    [patch.items, engagement.metricsDelta],
  );

  const filtered = useMemo(() => {
    if (category === "all") return rankedAll;
    return rankedAll.filter((item) => item.category === category);
  }, [rankedAll, category]);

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
        <nav aria-label="카테고리 필터" className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1">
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

      {/* Main Axios Feed: 1 col on mobile/tablet, 2 cols on desktop (Lead Story spans 2) */}
      {filtered.length === 0 ? (
        <div className="axios-article rounded-2xl p-8 text-center text-sm ui-ink-muted">
          선택한 카테고리에 해당하는 패치 항목이 없습니다.
        </div>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((item, idx) => (
            <AxiosStoryItem
              key={item.id}
              item={item}
              isLead={idx === 0 && filtered.length > 1}
              activePersona="all"
              activeJob={null}
              comments={engagement.comments[item.id] ?? []}
              hasReacted={engagement.reactedIds.includes(item.id)}
              onView={handleView}
              onReact={handleReact}
              onAddComment={handleAddComment}
            />
          ))}
        </section>
      )}
    </div>
  );
}
