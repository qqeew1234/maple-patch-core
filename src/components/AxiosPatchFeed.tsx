import { useEffect, useMemo, useState } from "react";
import { CATEGORY_FILTER_ORDER } from "@/lib/labels";
import {
  LOW_EXPOSURE_THRESHOLD,
  defaultMetricsStore,
  rankPatchItems,
  type PersistedPatchEngagement,
} from "@/lib/ranking";
import type { Category, PatchSummary, PersonaGroup } from "@/lib/schema";
import { AxiosStoryItem } from "./AxiosStoryItem";
import { FloatingRail } from "./FloatingRail";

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
  const [sortMode, setSortMode] = useState<"exposure" | "base">("exposure");
  const [activePersona, setActivePersona] = useState<PersonaGroup>("all");
  const [activeJob, setActiveJob] = useState<string | null>(null);
  const [railOpen, setRailOpen] = useState(false);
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

  const jobsInPatch = useMemo(() => {
    const set = new Set<string>();
    for (const item of patch.items) {
      if (item.balance_analysis?.job) set.add(item.balance_analysis.job);
      for (const pi of item.persona_impacts) {
        if (pi.job) set.add(pi.job);
      }
    }
    return Array.from(set);
  }, [patch.items]);

  const rankedAll = useMemo(
    () => rankPatchItems(patch.items, engagement.metricsDelta, sortMode),
    [patch.items, engagement.metricsDelta, sortMode],
  );

  const filtered = useMemo(() => {
    return rankedAll.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (activeJob) {
        const inImpacts = item.persona_impacts.some((p) => p.job === activeJob);
        const inBalance = item.balance_analysis?.job === activeJob;
        return inImpacts || inBalance;
      }
      if (activePersona !== "all") {
        return item.persona_impacts.some(
          (p) => p.group === activePersona || p.group === "all",
        );
      }
      return true;
    });
  }, [rankedAll, category, activePersona, activeJob]);

  const primaryItems =
    category === "all" && activePersona === "all" && !activeJob
      ? filtered.filter((i) => i.exposureScore >= LOW_EXPOSURE_THRESHOLD)
      : filtered;

  const lowExposureItems = useMemo(
    () => rankedAll.filter((i) => i.exposureScore < LOW_EXPOSURE_THRESHOLD),
    [rankedAll],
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

          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--pill-bg)] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setSortMode("exposure")}
              className={`rounded-full px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                sortMode === "exposure"
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-ink)]"
                  : "ui-ink-muted hover:ui-ink"
              }`}
            >
              노출순 (반응 반영)
            </button>
            <button
              type="button"
              onClick={() => setSortMode("base")}
              className={`rounded-full px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                sortMode === "base"
                  ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-ink)]"
                  : "ui-ink-muted hover:ui-ink"
              }`}
            >
              기본 측정순
            </button>
          </div>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight ui-ink leading-tight">
          {patch.title}
        </h1>

        {/* Category Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {CATEGORY_FILTER_ORDER.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-transparent bg-[var(--pill-active-bg)] text-[var(--pill-active-ink)]"
                    : "border-[var(--line)] bg-[var(--pill-bg)] ui-ink-sub hover:ui-ink"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Axios Feed: 1 col on mobile/tablet, 2 cols on desktop (Lead Story spans 2) */}
      {primaryItems.length === 0 ? (
        <div className="axios-article rounded-2xl p-8 text-center text-sm ui-ink-muted">
          선택한 조건에 해당하는 패치 항목이 없습니다.
        </div>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {primaryItems.map((item, idx) => (
            <AxiosStoryItem
              key={item.id}
              item={item}
              isLead={idx === 0 && primaryItems.length > 1}
              activePersona={activePersona}
              activeJob={activeJob}
              comments={engagement.comments[item.id] ?? []}
              hasReacted={engagement.reactedIds.includes(item.id)}
              onView={handleView}
              onReact={handleReact}
              onAddComment={handleAddComment}
            />
          ))}
        </section>
      )}

      {/* Collapsible Floating Auxiliary Rail */}
      <FloatingRail
        open={railOpen}
        onToggle={() => setRailOpen((v) => !v)}
        onClose={() => setRailOpen(false)}
        tldr={patch.tldr}
        diffs={patch.diff_from_prev}
        activePersona={activePersona}
        activeJob={activeJob}
        jobsInPatch={jobsInPatch}
        lowExposureItems={lowExposureItems}
        onSelectPersona={setActivePersona}
        onSelectJob={setActiveJob}
        onResetFilters={() => {
          setActivePersona("all");
          setActiveJob(null);
        }}
      />
    </div>
  );
}
