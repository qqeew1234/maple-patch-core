import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_FILTER_ORDER, formatDiffCategoryLabel } from "@/lib/labels";
import { useFocusTracker } from "@/lib/focusTracker";
import { rankPatchItems } from "@/lib/ranking";
import {
  resolveDiffMeta,
  resolveItemRevisionMap,
  resolvePatchUpdatedAt,
  revisionKindLabel,
} from "@/lib/revisions";
import type { Category, FocusMetrics, PatchSummary } from "@/lib/schema";
import { closeHeaderMenus } from "@/scripts/headerMenus";
import { AxiosStoryItem } from "./AxiosStoryItem";
import { ModalDialogShell, type ModalSlideData } from "./ModalDialogShell";
import { buildPatchDetailSlide } from "./PatchDetailModal";
import { buildPatchOverviewSlide } from "./PatchOverviewModal";

type FeedSlide = { type: "overview" } | { type: "item"; id: string };
type FeedItem = PatchSummary["items"][number];

interface AxiosPatchFeedProps {
  patch: PatchSummary;
}

export function AxiosPatchFeed({ patch }: AxiosPatchFeedProps) {
  const [category, setCategory] = useState<Category | "all" | "revised">("all");
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [remoteMetrics, setRemoteMetrics] = useState<
    Record<string, Partial<FocusMetrics>>
  >({});

  const { registerElement, onCardEnter, onCardLeave } = useFocusTracker({
    patchId: patch.id,
    expandedItemId,
  });

  // 서버 누적 포커스 지표 조회 (실패 시 기본 정렬 유지, UI에 영향 없음)
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/focus?patchId=${encodeURIComponent(patch.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: unknown) => {
        if (cancelled || !data || typeof data !== "object") return;
        const rawItems = (data as { items?: unknown }).items;
        if (!rawItems || typeof rawItems !== "object") return;
        const sanitized: Record<string, Partial<FocusMetrics>> = {};
        for (const [id, entry] of Object.entries(
          rawItems as Record<string, unknown>,
        )) {
          if (!entry || typeof entry !== "object") continue;
          const { focusSeconds, focusViews } = entry as {
            focusSeconds?: unknown;
            focusViews?: unknown;
          };
          const cleanSec =
            typeof focusSeconds === "number" && Number.isFinite(focusSeconds)
              ? Math.max(0, focusSeconds)
              : undefined;
          const cleanViews =
            typeof focusViews === "number" && Number.isFinite(focusViews)
              ? Math.max(0, focusViews)
              : undefined;
          if (cleanSec !== undefined || cleanViews !== undefined) {
            sanitized[id] = {
              ...(cleanSec !== undefined ? { focusSeconds: cleanSec } : {}),
              ...(cleanViews !== undefined ? { focusViews: cleanViews } : {}),
            };
          }
        }
        setRemoteMetrics(sanitized);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [patch.id]);

  // 포커스 랭킹 적용 시점 제어 (레이아웃 점프·오클릭 방지):
  // 지표 도착 즉시 재정렬하지 않고, 사용자가 카드를 겨냥/조작 중(hover·모달·포커스·스크롤)이면
  // 보류했다가 idle 상태에서만 적용한다. 무조작 상태로 도착한 지표는 즉시 적용(초기 로딩 구간).
  const [appliedItems, setAppliedItems] = useState<FeedItem[]>(() =>
    rankPatchItems(patch.items, {}),
  );
  const [isFeedFocused, setIsFeedFocused] = useState(false);
  const [isScrolling, setIsScrolling] = useState(false);
  const hasInteractedRef = useRef(false);
  const scrollingRef = useRef(false);

  useEffect(() => {
    let timer: number | undefined;
    const onScroll = () => {
      hasInteractedRef.current = true;
      if (!scrollingRef.current) {
        scrollingRef.current = true;
        setIsScrolling(true);
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        scrollingRef.current = false;
        setIsScrolling(false);
      }, 800);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
  }, []);

  const isBusy =
    hoveredItemId !== null ||
    expandedItemId !== null ||
    overviewOpen ||
    isFeedFocused ||
    isScrolling;

  useEffect(() => {
    if (Object.keys(remoteMetrics).length === 0) return;
    const ranked = rankPatchItems(patch.items, remoteMetrics);
    const sameOrder =
      ranked.length === appliedItems.length &&
      ranked.every((item, idx) => item.id === appliedItems[idx]?.id);
    if (sameOrder) return;
    if (isBusy) return;
    if (!hasInteractedRef.current) {
      setAppliedItems(ranked);
      return;
    }
    const timer = window.setTimeout(() => setAppliedItems(ranked), 600);
    return () => window.clearTimeout(timer);
  }, [remoteMetrics, patch.items, appliedItems, isBusy]);

  const activeItemId =
    expandedItemId ?? (overviewOpen ? "__overview__" : hoveredItemId);

  const sortedAll = appliedItems;

  const itemMap = useMemo(
    () => new Map(sortedAll.map((item) => [item.id, item])),
    [sortedAll],
  );

  const revisionMap = useMemo(() => resolveItemRevisionMap(patch), [patch]);
  const displayUpdatedAt = useMemo(() => resolvePatchUpdatedAt(patch), [patch]);
  const fallbackYear = patch.publishedAt.slice(0, 4);

  const filtered = useMemo(() => {
    if (category === "all") return sortedAll;
    if (category === "revised") {
      return sortedAll.filter((item) => revisionMap.has(item.id));
    }
    return sortedAll.filter((item) => item.categories.includes(category));
  }, [sortedAll, category, revisionMap]);

  const slides = useMemo<FeedSlide[]>(() => {
    const itemSlides: FeedSlide[] = filtered.map((item) => ({
      type: "item",
      id: item.id,
    }));
    if (category === "all") {
      return [{ type: "overview" }, ...itemSlides];
    }
    return itemSlides;
  }, [category, filtered]);

  const currentSlideIndex = useMemo(() => {
    if (overviewOpen) {
      return slides.findIndex((s) => s.type === "overview");
    }
    if (expandedItemId) {
      return slides.findIndex(
        (s) => s.type === "item" && s.id === expandedItemId,
      );
    }
    return -1;
  }, [overviewOpen, expandedItemId, slides]);

  const isAnyModalOpen = currentSlideIndex >= 0;

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (isAnyModalOpen) {
      document.documentElement.setAttribute("data-modal-open", "true");
      setHoveredItemId(null);
      closeHeaderMenus();
    } else {
      document.documentElement.removeAttribute("data-modal-open");
    }
    return () => {
      document.documentElement.removeAttribute("data-modal-open");
    };
  }, [isAnyModalOpen]);

  const goToSlide = useCallback(
    (idx: number) => {
      const target = slides[idx];
      if (!target) return;
      if (target.type === "overview") {
        setExpandedItemId(null);
        setOverviewOpen(true);
      } else {
        setOverviewOpen(false);
        setExpandedItemId(target.id);
      }
    },
    [slides],
  );

  const handleCloseModal = useCallback(() => {
    setOverviewOpen(false);
    setExpandedItemId(null);
    setHoveredItemId(null);
  }, []);

  const handleSelectFromOverview = useCallback((itemId: string) => {
    setOverviewOpen(false);
    setExpandedItemId(itemId);
  }, []);

  const buildSlideAt = useCallback(
    (idx: number): ModalSlideData | null => {
      const slide = slides[idx];
      if (!slide) return null;
      if (slide.type === "overview") {
        return buildPatchOverviewSlide(
          patch,
          sortedAll,
          handleSelectFromOverview,
          revisionMap,
        );
      }
      const item = itemMap.get(slide.id);
      return item
        ? buildPatchDetailSlide(item, revisionMap.get(item.id) ?? null)
        : null;
    },
    [slides, patch, sortedAll, handleSelectFromOverview, itemMap, revisionMap],
  );

  const currentSlide = useMemo(
    () => (currentSlideIndex >= 0 ? buildSlideAt(currentSlideIndex) : null),
    [currentSlideIndex, buildSlideAt],
  );

  const prevPrevSlide = useMemo(
    () => (currentSlideIndex > 1 ? buildSlideAt(currentSlideIndex - 2) : null),
    [currentSlideIndex, buildSlideAt],
  );

  const prevSlide = useMemo(
    () => (currentSlideIndex > 0 ? buildSlideAt(currentSlideIndex - 1) : null),
    [currentSlideIndex, buildSlideAt],
  );

  const nextSlide = useMemo(
    () =>
      currentSlideIndex >= 0 && currentSlideIndex < slides.length - 1
        ? buildSlideAt(currentSlideIndex + 1)
        : null,
    [currentSlideIndex, slides.length, buildSlideAt],
  );

  const nextNextSlide = useMemo(
    () =>
      currentSlideIndex >= 0 && currentSlideIndex < slides.length - 2
        ? buildSlideAt(currentSlideIndex + 2)
        : null,
    [currentSlideIndex, slides.length, buildSlideAt],
  );

  const handlePrev =
    currentSlideIndex > 0 ? () => goToSlide(currentSlideIndex - 1) : undefined;

  const handleNext =
    currentSlideIndex >= 0 && currentSlideIndex < slides.length - 1
      ? () => goToSlide(currentSlideIndex + 1)
      : undefined;

  return (
    <div
      className="space-y-6"
      onFocusCapture={() => {
        hasInteractedRef.current = true;
        setIsFeedFocused(true);
      }}
      onBlurCapture={(e) => {
        if (
          !(e.relatedTarget instanceof Node) ||
          !e.currentTarget.contains(e.relatedTarget)
        ) {
          setIsFeedFocused(false);
        }
      }}
    >
      {/* Patch Header Strip (Axios Masthead Style) */}
      <section className="space-y-3 border-b ui-divider pb-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-y-1 sm:gap-x-2 tabular-nums ui-ink-muted">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--accent)] font-semibold whitespace-nowrap">
                v{patch.version} · {patch.server === "live" ? "LIVE" : "TEST"}
              </span>
              {patch.sourceUrl && (
                <a
                  href={patch.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sm:hidden footer-ghost-btn text-xs font-medium shrink-0"
                >
                  공식 원문 ↗
                </a>
              )}
            </div>
            <span className="hidden sm:inline" aria-hidden="true">
              /
            </span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs">
              <span className="whitespace-nowrap">적용일 {patch.publishedAt}</span>
              {displayUpdatedAt !== patch.publishedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">
                    수정 반영 {displayUpdatedAt}
                  </span>
                </>
              )}
            </div>
          </div>
          {patch.sourceUrl && (
            <a
              href={patch.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex footer-ghost-btn text-xs font-medium shrink-0"
            >
              공식 원문 ↗
            </a>
          )}
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] ui-ink leading-[1.3] ko-heading">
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
                aria-pressed={active}
                onClick={() => {
                  hasInteractedRef.current = true;
                  setCategory(c.id);
                }}
                className="obs-trigger-btn inline-flex flex-col items-center gap-1 text-xs sm:text-[13px] font-semibold tracking-tight whitespace-nowrap cursor-pointer"
              >
                <span className="leading-none">{c.label}</span>
                <span className="obs-trigger-indicator" aria-hidden="true" />
              </button>
            );
          })}
          {revisionMap.size > 0 && (
            <button
              type="button"
              data-active={category === "revised" ? "true" : "false"}
              aria-pressed={category === "revised"}
              onClick={() => {
                hasInteractedRef.current = true;
                setCategory("revised");
              }}
              className="obs-trigger-btn inline-flex flex-col items-center gap-1 text-xs sm:text-[13px] font-semibold tracking-tight whitespace-nowrap cursor-pointer"
            >
              <span className="leading-none tabular-nums">
                수정·추가 ({revisionMap.size})
              </span>
              <span className="obs-trigger-indicator" aria-hidden="true" />
            </button>
          )}
        </nav>
      </section>

      {/* Main Feed: Top full-width Patch Overview + 1–2 col uniform story grid */}
      {category === "all" && (
          <article
            data-focused={
              overviewOpen || activeItemId === "__overview__" ? "true" : "false"
            }
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") {
                hasInteractedRef.current = true;
                setHoveredItemId("__overview__");
              }
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setHoveredItemId(null);
            }}
            onClick={(e) => {
              hasInteractedRef.current = true;
              e.currentTarget.blur();
              setOverviewOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                hasInteractedRef.current = true;
                e.preventDefault();
                setOverviewOpen(true);
              }
            }}
            role="button"
            tabIndex={0}
            aria-label="패치 전체 요약 자세히 보기"
            className="axios-article group rounded-2xl p-5 sm:p-6 cursor-pointer text-left"
          >
            <div className="pb-3 border-b ui-divider flex items-center justify-between gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[var(--pill-bg)] text-xs font-semibold tracking-[-0.01em] text-[var(--accent)]">
                패치 전체 요약
              </span>
              <span
                aria-hidden="true"
                className="inline-flex shrink-0 items-center text-xs font-medium ui-ink-muted transition-colors group-hover:text-[var(--accent)]"
              >
                자세히 보기
              </span>
            </div>

            <ol className="divide-y divide-[var(--line-inner)] text-[0.9375rem] leading-[1.65] ui-ink">
              {patch.tldr.map((line, idx) => (
                <li
                  key={idx}
                  className="grid grid-cols-[1.5rem_1fr] items-baseline gap-x-2.5 py-3 first:pt-3.5 last:pb-0.5"
                >
                  <span className="text-xs font-bold tabular-nums text-[var(--accent)]">
                    0{idx + 1}
                  </span>
                  <span className="min-w-0 ko-wrap">{line}</span>
                </li>
              ))}
            </ol>

            {patch.diff_from_prev.length > 0 && (
              <div className="mt-3.5 border-t ui-divider pt-3.5 space-y-2 text-[0.8125rem] leading-[1.6]">
                <div className="text-xs font-bold tracking-[-0.01em] ui-ink-muted">
                  수정 공지 변경점
                </div>
                {patch.diff_from_prev.map((d, idx) => {
                  const meta = resolveDiffMeta(d, fallbackYear);
                  const kindTone =
                    meta.kind === "added"
                      ? "text-emerald-700 dark:text-emerald-300"
                      : "text-amber-700 dark:text-amber-300";
                  return (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-x-1.5 gap-y-1 ui-ink-sub ko-wrap"
                    >
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--pill-bg)] text-xs font-semibold tabular-nums ${kindTone}`}
                      >
                        {meta.dateShort ? `${meta.dateShort} ` : ""}
                        {revisionKindLabel(meta.kind)}
                      </span>
                      <span className="inline-flex flex-wrap items-center gap-1">
                        {d.categories.map((cat) => (
                          <span
                            key={cat}
                            className="inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--pill-bg)] text-xs font-semibold text-[var(--accent)]"
                          >
                            {formatDiffCategoryLabel(cat)}
                          </span>
                        ))}
                      </span>
                      <span className="ui-ink font-medium">{d.summary}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        )}

      <section className="grid grid-cols-1 lg:grid-cols-2 items-stretch lg:auto-rows-fr gap-5">
        {filtered.length === 0 ? (
          <div className="axios-article lg:col-span-2 rounded-2xl p-8 text-center text-sm ui-ink-muted">
            선택한 카테고리에 해당하는 패치 항목이 없습니다.
          </div>
        ) : (
          filtered.map((item) => (
            <AxiosStoryItem
              key={item.id}
              item={item}
              revision={revisionMap.get(item.id) ?? null}
              isFocused={activeItemId === item.id}
              onHoverChange={(hovered) => {
                if (hovered) {
                  hasInteractedRef.current = true;
                  setHoveredItemId(item.id);
                  onCardEnter(item.id);
                } else {
                  setHoveredItemId(null);
                  onCardLeave();
                }
              }}
              onOpenDetail={() => {
                hasInteractedRef.current = true;
                setExpandedItemId(item.id);
              }}
              onRegisterElement={registerElement}
            />
          ))
        )}
      </section>

      {/* Unified Directional 5-Slot Card Deck Modal (Overview + Detail Items) */}
      <ModalDialogShell
        open={isAnyModalOpen}
        currentSlide={currentSlide}
        prevPrevSlide={prevPrevSlide}
        prevSlide={prevSlide}
        nextSlide={nextSlide}
        nextNextSlide={nextNextSlide}
        currentIndex={currentSlideIndex >= 0 ? currentSlideIndex + 1 : undefined}
        totalCount={slides.length}
        onClose={handleCloseModal}
        onCommitPrev={handlePrev}
        onCommitNext={handleNext}
      />
    </div>
  );
}
