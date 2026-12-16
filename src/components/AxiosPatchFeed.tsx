import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { LG_MEDIA_QUERY, useMediaQuery } from "@/hooks/useMediaQuery";
import { rankPatchItems } from "@/algorithms/ranking";
import {
  buildSearchIndex,
  searchItems,
  tokenizeSearchQuery,
} from "@/algorithms/search";
import {
  resolveItemRevisionMap,
  resolvePatchUpdatedAt,
} from "@/algorithms/revisions";
import type { PatchLifecycleInfo } from "@/lib/patchCycle";
import { CATEGORY_FILTER_ORDER } from "@/lib/labels";
import {
  BEFORE_UPDATE_RELOAD_EVENT,
  consumeFeedViewState,
  saveFeedViewState,
} from "@/lib/viewStateRestore";
import type { PatchIndexEntry, PatchSummary } from "@/lib/schema";
import { closeHeaderMenus } from "@/scripts/headerMenus";
import { AxiosStoryItem } from "./AxiosStoryItem";
import {
  CategoryFilterStrip,
  type CategoryFilter,
} from "./CategoryFilterStrip";
import { PatchOverviewCard } from "./PatchOverviewCard";
import { PatchSearchInput } from "./PatchSearchInput";
import { ModalDialogShell, type ModalSlideData } from "./ModalDialogShell";
import { buildPatchDetailSlide } from "./PatchDetailModal";
import { buildPatchOverviewSlide } from "./PatchOverviewModal";

type FeedSlide = { type: "overview" } | { type: "item"; id: string };
type FeedItem = PatchSummary["items"][number];

interface AxiosPatchFeedProps {
  patch: PatchSummary;
  lifecycle?: PatchLifecycleInfo;
  activeTestPatch?: PatchIndexEntry | null;
}

export function AxiosPatchFeed({
  patch,
  lifecycle,
  activeTestPatch,
}: AxiosPatchFeedProps) {
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [query, setQuery] = useState("");
  const hasQuery = tokenizeSearchQuery(query).length > 0;
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const isDesktop = useMediaQuery(LG_MEDIA_QUERY);

  const detailScrollRef = useRef<HTMLDivElement>(null);
  const paneCloseBtnRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const suppressScrollRestoreRef = useRef(false);
  const slimRefs = useRef<Map<string, HTMLElement>>(new Map());
  const wasDesktopDetailOpenRef = useRef(false);
  const pendingDetailScrollTopRef = useRef<number | null>(null);
  const viewStateRef = useRef({
    patchId: patch.id,
    expandedItemId,
    overviewOpen,
    category,
    query,
  });
  viewStateRef.current = {
    patchId: patch.id,
    expandedItemId,
    overviewOpen,
    category,
    query,
  };

  const registerSlimElement = useCallback(
    (id: string, el: HTMLElement | null) => {
      if (el) slimRefs.current.set(id, el);
      else slimRefs.current.delete(id);
    },
    [],
  );

  const activeItemId =
    expandedItemId ?? (overviewOpen ? "__overview__" : hoveredItemId);

  const sortedAll = useMemo(() => rankPatchItems(patch.items), [patch.items]);

  const itemMap = useMemo(
    () => new Map(sortedAll.map((item) => [item.id, item])),
    [sortedAll],
  );

  const revisionMap = useMemo(() => resolveItemRevisionMap(patch), [patch]);
  const displayUpdatedAt = useMemo(() => resolvePatchUpdatedAt(patch), [patch]);
  const fallbackYear = patch.publishedAt.slice(0, 4);

  const categoryCounts = useMemo<Record<CategoryFilter, number>>(() => {
    const counts = {
      all: sortedAll.length,
      revised: revisionMap.size,
      economy: 0,
      meso: 0,
      balance: 0,
      bugfix_impact: 0,
      qol: 0,
      reward: 0,
      cash: 0,
      bm: 0,
      event_routine: 0,
      cosmetic: 0,
      pcbang: 0,
      archive: 0,
    } satisfies Record<CategoryFilter, number>;
    for (const item of sortedAll) {
      for (const cat of item.categories) {
        counts[cat] += 1;
      }
    }
    return counts;
  }, [sortedAll, revisionMap]);

  const searchIndex = useMemo(
    () => buildSearchIndex(patch, revisionMap),
    [patch, revisionMap],
  );

  const filterByCategory = useCallback(
    (next: CategoryFilter, items: readonly FeedItem[]) => {
      if (next === "all") return [...items];
      if (next === "revised") {
        return items.filter((item) => revisionMap.has(item.id));
      }
      return items.filter((item) => item.categories.includes(next));
    },
    [revisionMap],
  );

  const filtered = useMemo(
    () => filterByCategory(category, sortedAll),
    [filterByCategory, sortedAll, category],
  );

  const visibleItems = useMemo(
    () => searchItems(filtered, query, searchIndex),
    [filtered, query, searchIndex],
  );

  const slides = useMemo<FeedSlide[]>(() => {
    const itemSlides: FeedSlide[] = visibleItems.map((item) => ({
      type: "item",
      id: item.id,
    }));
    // Overview slide is part of the unfiltered "all" view only; while a
    // search is active the deck/list contains result items exclusively.
    if (category === "all" && !hasQuery) {
      return [{ type: "overview" }, ...itemSlides];
    }
    return itemSlides;
  }, [category, visibleItems, hasQuery]);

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
  const isDesktopDetailOpen = isDesktop && isAnyModalOpen;
  const isMobileModalOpen = isAnyModalOpen && !isDesktop;

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (isMobileModalOpen) {
      document.documentElement.setAttribute("data-modal-open", "true");
      setHoveredItemId(null);
      closeHeaderMenus();
    } else {
      document.documentElement.removeAttribute("data-modal-open");
    }
    return () => {
      document.documentElement.removeAttribute("data-modal-open");
    };
  }, [isMobileModalOpen]);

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
    const closingItemId = expandedItemId;
    setOverviewOpen(false);
    setExpandedItemId(null);
    setHoveredItemId(null);
    // Desktop pane: return focus to the originating grid card once it remounts.
    if (closingItemId && isDesktop) {
      window.requestAnimationFrame(() => {
        document
          .getElementById(`item-${closingItemId}`)
          ?.focus({ preventScroll: true });
      });
    }
  }, [expandedItemId, isDesktop]);

  // Reconcile the desktop split-pane selection against a new candidate set
  // (shared by category and search changes): keep the current item when it
  // survives, otherwise jump to the first candidate, or clear on empty.
  const reconcileDesktopSelection = useCallback(
    (candidates: readonly FeedItem[]) => {
      if (!isDesktopDetailOpen) return;

      if (candidates.length === 0) {
        // Closing via filter/search: stay at the masthead instead of
        // restoring the pre-open scroll position.
        suppressScrollRestoreRef.current = true;
        setOverviewOpen(false);
        setExpandedItemId(null);
        return;
      }

      // Current item still present: keep it selected. (Overview has no
      // expandedItemId, so it falls through to the first item.)
      if (
        !overviewOpen &&
        expandedItemId &&
        candidates.some((item) => item.id === expandedItemId)
      ) {
        return;
      }

      // Otherwise jump to the first candidate. The slide key changes, so
      // the detail scroll-reset effect returns it to the top.
      setOverviewOpen(false);
      setExpandedItemId(candidates[0].id);
    },
    [isDesktopDetailOpen, overviewOpen, expandedItemId],
  );

  const handleCategoryChange = useCallback(
    (next: CategoryFilter) => {
      setCategory(next);
      setHoveredItemId(null);

      // Idle (nothing selected) or mobile: category change only, as before.
      if (!isDesktopDetailOpen) return;

      reconcileDesktopSelection(
        searchItems(filterByCategory(next, sortedAll), query, searchIndex),
      );
    },
    [
      isDesktopDetailOpen,
      reconcileDesktopSelection,
      filterByCategory,
      sortedAll,
      query,
      searchIndex,
    ],
  );

  const handleQueryChange = useCallback(
    (nextQuery: string) => {
      setQuery(nextQuery);
      setHoveredItemId(null);

      // Idle (nothing selected) or mobile: query change only, as before.
      if (!isDesktopDetailOpen) return;

      reconcileDesktopSelection(
        searchItems(
          filterByCategory(category, sortedAll),
          nextQuery,
          searchIndex,
        ),
      );
    },
    [
      isDesktopDetailOpen,
      category,
      sortedAll,
      filterByCategory,
      searchIndex,
      reconcileDesktopSelection,
    ],
  );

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
          lifecycle,
        );
      }
      const item = itemMap.get(slide.id);
      return item
        ? buildPatchDetailSlide(item, revisionMap.get(item.id) ?? null)
        : null;
    },
    [slides, patch, sortedAll, handleSelectFromOverview, itemMap, revisionMap, lifecycle],
  );

  const currentSlide = useMemo(
    () => (currentSlideIndex >= 0 ? buildSlideAt(currentSlideIndex) : null),
    [currentSlideIndex, buildSlideAt],
  );

  const prevPrevSlide = useMemo(
    () =>
      currentSlideIndex > 1 && !isDesktop
        ? buildSlideAt(currentSlideIndex - 2)
        : null,
    [currentSlideIndex, buildSlideAt, isDesktop],
  );

  const prevSlide = useMemo(
    () =>
      currentSlideIndex > 0 && !isDesktop
        ? buildSlideAt(currentSlideIndex - 1)
        : null,
    [currentSlideIndex, buildSlideAt, isDesktop],
  );

  const nextSlide = useMemo(
    () =>
      !isDesktop &&
      currentSlideIndex >= 0 &&
      currentSlideIndex < slides.length - 1
        ? buildSlideAt(currentSlideIndex + 1)
        : null,
    [currentSlideIndex, slides.length, buildSlideAt, isDesktop],
  );

  const nextNextSlide = useMemo(
    () =>
      !isDesktop &&
      currentSlideIndex >= 0 &&
      currentSlideIndex < slides.length - 2
        ? buildSlideAt(currentSlideIndex + 2)
        : null,
    [currentSlideIndex, slides.length, buildSlideAt, isDesktop],
  );

  const handlePrev =
    currentSlideIndex > 0 ? () => goToSlide(currentSlideIndex - 1) : undefined;

  const handleNext =
    currentSlideIndex >= 0 && currentSlideIndex < slides.length - 1
      ? () => goToSlide(currentSlideIndex + 1)
      : undefined;

  // 강제 업데이트 리로드 직전 현재 보고 있던 카드·필터·스크롤 상태 저장
  useEffect(() => {
    const handleBeforeReload = () => {
      saveFeedViewState({
        ...viewStateRef.current,
        scrollY: window.scrollY,
        detailScrollTop: detailScrollRef.current?.scrollTop ?? 0,
      });
    };
    window.addEventListener(BEFORE_UPDATE_RELOAD_EVENT, handleBeforeReload);
    return () => {
      window.removeEventListener(BEFORE_UPDATE_RELOAD_EVENT, handleBeforeReload);
    };
  }, []);

  // 강제 업데이트 리로드 직후 저장된 카드·필터·스크롤 상태 1회 복원 (SSR 하이드레이션 안전)
  useEffect(() => {
    const saved = consumeFeedViewState(patch.id);
    if (!saved) return;

    const validCategoryIds = new Set<string>([
      "all",
      "revised",
      ...CATEGORY_FILTER_ORDER.map((c) => c.id),
    ]);
    const candidateCategory: CategoryFilter = validCategoryIds.has(saved.category)
      ? (saved.category as CategoryFilter)
      : "all";
    const validCategory: CategoryFilter =
      candidateCategory === "all" || (categoryCounts[candidateCategory] ?? 0) > 0
        ? candidateCategory
        : "all";
    const restoredQuery = saved.query;

    if (
      saved.overviewOpen &&
      validCategory === "all" &&
      tokenizeSearchQuery(restoredQuery).length === 0
    ) {
      pendingDetailScrollTopRef.current = saved.detailScrollTop;
      setOverviewOpen(true);
      return;
    }

    if (saved.expandedItemId && itemMap.has(saved.expandedItemId)) {
      const surviving = searchItems(
        filterByCategory(validCategory, sortedAll),
        restoredQuery,
        searchIndex,
      );
      if (surviving.some((item) => item.id === saved.expandedItemId)) {
        if (validCategory !== "all") setCategory(validCategory);
        if (restoredQuery) setQuery(restoredQuery);
      }
      pendingDetailScrollTopRef.current = saved.detailScrollTop;
      setExpandedItemId(saved.expandedItemId);
      return;
    }

    if (validCategory !== "all") setCategory(validCategory);
    if (restoredQuery) setQuery(restoredQuery);
    if (saved.scrollY > 0) {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: saved.scrollY, behavior: "instant" });
      });
    }
  }, [patch.id, itemMap, filterByCategory, sortedAll, searchIndex, categoryCounts]);

  // Desktop inline pane: reset its own scroll position on slide change.
  useEffect(() => {
    if (isDesktopDetailOpen && detailScrollRef.current) {
      if (pendingDetailScrollTopRef.current !== null) {
        detailScrollRef.current.scrollTop = pendingDetailScrollTopRef.current;
        pendingDetailScrollTopRef.current = null;
      } else {
        detailScrollRef.current.scrollTop = 0;
      }
    }
  }, [isDesktopDetailOpen, currentSlide?.key]);

  // Desktop inline pane: keep the active slim row visible in the side list.
  useEffect(() => {
    if (!isDesktopDetailOpen) return;
    const key = overviewOpen ? "__overview__" : expandedItemId;
    if (!key) return;
    slimRefs.current
      .get(key)
      ?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [isDesktopDetailOpen, overviewOpen, expandedItemId, currentSlideIndex]);

  // Desktop inline pane keyboard shortcuts (the mobile deck owns its own).
  useEffect(() => {
    if (!isDesktopDetailOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // Inputs (e.g. the search box) own their keys first — including
      // Escape, which clears/blurs there instead of closing the pane.
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        handleCloseModal();
        return;
      }
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft" && currentSlideIndex > 0) {
        e.preventDefault();
        goToSlide(currentSlideIndex - 1);
      } else if (
        e.key === "ArrowRight" &&
        currentSlideIndex >= 0 &&
        currentSlideIndex < slides.length - 1
      ) {
        e.preventDefault();
        goToSlide(currentSlideIndex + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isDesktopDetailOpen,
    currentSlideIndex,
    slides.length,
    goToSlide,
    handleCloseModal,
  ]);

  // "/" focuses the search box (unless already typing, composing IME, or
  // the mobile deck modal owns the screen with an inert background).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key !== "/" ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.isComposing ||
        isMobileModalOpen
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isMobileModalOpen]);

  // Move focus to the pane close button only when entering desktop detail.
  useEffect(() => {
    const wasOpen = wasDesktopDetailOpenRef.current;
    wasDesktopDetailOpenRef.current = isDesktopDetailOpen;
    if (isDesktopDetailOpen && !wasOpen) {
      const timer = window.setTimeout(() => {
        paneCloseBtnRef.current?.focus({ preventScroll: true });
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [isDesktopDetailOpen]);

  // Desktop split pane: lock outer page scroll (CSS keyed on data-split-open)
  // and restore the pre-open scroll position on close.
  useEffect(() => {
    if (!isDesktopDetailOpen) return;
    const prevScrollY = window.scrollY;
    document.documentElement.setAttribute("data-split-open", "true");
    return () => {
      document.documentElement.removeAttribute("data-split-open");
      // Closed via category/search filtering to zero results: stay at the
      // masthead instead of jumping back to the pre-open scroll position.
      if (suppressScrollRestoreRef.current) {
        suppressScrollRestoreRef.current = false;
        return;
      }
      // Crossing below lg hands the screen to the mobile deck modal (which
      // locks body scroll itself); restoring here would be lost/contested.
      if (!window.matchMedia(LG_MEDIA_QUERY).matches) return;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: prevScrollY, behavior: "instant" });
      });
    };
  }, [isDesktopDetailOpen]);

  const showSplitPane = isDesktopDetailOpen && Boolean(currentSlide);

  return (
    <div
      className={
        showSplitPane
          ? "flex h-[calc(100vh-var(--site-header-h))] flex-col overflow-hidden pb-6"
          : "space-y-6"
      }
    >
      <noscript>
        <p className="rounded-xl bg-[var(--bg-inset)] px-4 py-3 text-sm leading-[1.6] ui-ink-sub">
          카테고리 필터와 상세 보기는 JavaScript가 필요합니다. 핵심 요약과 항목
          목록은 위에서 그대로 읽을 수 있습니다.
        </p>
      </noscript>

      {/* Patch Header Strip (Axios Masthead Style) */}
      <section
        className={
          showSplitPane
            ? "shrink-0 py-2.5"
            : "space-y-3 pb-5"
        }
      >
        {!showSplitPane && (
          <>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-y-1 sm:gap-x-2 tabular-nums ui-ink-muted">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--accent)] font-semibold whitespace-nowrap">
                v{patch.version} · {patch.server === "live" ? "LIVE" : "TEST"}
              </span>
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
          <div className="hidden sm:flex flex-wrap justify-end gap-x-2 gap-y-1">
            {(patch.sourceNotices?.length
              ? patch.sourceNotices
              : patch.sourceUrl
                ? [{ title: "공식 원문", url: patch.sourceUrl }]
                : []
            ).map((notice) => (
              <a
                key={notice.url}
                href={notice.url}
                target="_blank"
                rel="noopener noreferrer"
                className="footer-ghost-btn text-xs font-medium shrink-0"
                title={notice.title}
              >
                {notice.title} ↗
              </a>
            ))}
          </div>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] ui-ink leading-[1.3] ko-heading">
          {patch.title}
        </h1>
          </>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <CategoryFilterStrip
            category={category}
            counts={categoryCounts}
            onCategoryChange={handleCategoryChange}
          />
          <div className="ml-auto w-full sm:w-auto">
            <PatchSearchInput
              value={query}
              onChange={handleQueryChange}
              resultCount={hasQuery ? visibleItems.length : null}
              inputRef={searchInputRef}
            />
          </div>
        </div>
      </section>

      {/* Desktop (lg+) selected: Master-Detail split pane.
          Otherwise: full-width Patch Overview + story grid; the mobile
          deck modal below remains the detail surface under `lg`. */}
      {isDesktopDetailOpen && currentSlide ? (
        <div className="flex min-h-0 flex-1 gap-3 overflow-hidden">
          <aside
            aria-label="패치 항목 목록"
            className="modal-scroll-hidden w-[330px] shrink-0 overflow-y-auto overscroll-contain rounded-2xl border border-[var(--line)] bg-[var(--bg-inset)] [scroll-behavior:auto]"
          >
            <div className="space-y-2 p-2.5 pb-4">
              {slides.map((slide, idx) => {
                if (slide.type === "overview") {
                  return (
                    <button
                      key="__overview__"
                      type="button"
                      ref={(el) => registerSlimElement("__overview__", el)}
                      aria-current={overviewOpen || undefined}
                      onClick={() => goToSlide(idx)}
                      className={`group flex h-[124px] w-full cursor-pointer flex-col overflow-hidden rounded-[10px] px-3.5 py-3 text-left transition-colors ${
                        overviewOpen
                          ? "bg-[var(--pill-hover)] ring-1 ring-inset ring-[var(--accent)]/60"
                          : "bg-[var(--bg-surface)]/45 ring-1 ring-inset ring-[var(--line-inner)] hover:bg-[var(--pill-bg)] hover:ring-[var(--line)]"
                      }`}
                    >
                      <div className="flex h-5 shrink-0 items-center">
                        <span className="inline-flex shrink-0 whitespace-nowrap items-center px-2.5 py-0.5 rounded-md bg-[var(--pill-bg)] text-xs font-semibold tracking-[-0.01em] text-[var(--accent)]">
                          패치 전체 요약
                        </span>
                      </div>
                      <span
                        className={`mt-1.5 block h-[44px] shrink-0 line-clamp-2 text-[0.9375rem] font-bold leading-[1.45] tracking-[-0.02em] ko-heading ${
                          overviewOpen
                            ? "ui-ink"
                            : "ui-ink-sub group-hover:ui-ink"
                        }`}
                      >
                        {patch.title}
                      </span>
                      <span className="mt-auto flex h-5 shrink-0 items-center truncate text-xs tabular-nums ui-ink-muted">
                        v{patch.version} · 항목 {sortedAll.length}개
                      </span>
                    </button>
                  );
                }
                const slimItem = itemMap.get(slide.id);
                if (!slimItem) return null;
                return (
                  <AxiosStoryItem
                    key={slimItem.id}
                    variant="slim"
                    item={slimItem}
                    revision={revisionMap.get(slimItem.id) ?? null}
                    isFocused={expandedItemId === slimItem.id}
                    onHoverChange={(hovered) => {
                      setHoveredItemId(hovered ? slimItem.id : null);
                    }}
                    onOpenDetail={() => {
                      setOverviewOpen(false);
                      setExpandedItemId(slimItem.id);
                    }}
                    onRegisterElement={registerSlimElement}
                  />
                );
              })}
            </div>
          </aside>

          <section
            className="modal-shell flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--line)]"
            aria-labelledby={currentSlide.labelledBy}
          >
            <div className="modal-dock-top flex shrink-0 items-start justify-between gap-3 px-5 sm:px-8 pt-5 pb-4 sm:pt-6 sm:pb-5">
              <div className="min-w-0 flex-1">{currentSlide.header}</div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={!handlePrev}
                  aria-label="이전 항목"
                  title="이전 항목 (←)"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--line-inner)] bg-[var(--pill-bg)] text-[var(--ink-muted)] transition-colors hover:bg-[var(--pill-hover)] hover:text-[var(--ink-primary)] disabled:pointer-events-none disabled:opacity-35"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={!handleNext}
                  aria-label="다음 항목"
                  title="다음 항목 (→)"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--line-inner)] bg-[var(--pill-bg)] text-[var(--ink-muted)] transition-colors hover:bg-[var(--pill-hover)] hover:text-[var(--ink-primary)] disabled:pointer-events-none disabled:opacity-35"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  ref={paneCloseBtnRef}
                  onClick={handleCloseModal}
                  aria-label="닫기"
                  title="닫기 (Esc)"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--line-inner)] bg-[var(--pill-bg)] text-[var(--ink-muted)] transition-colors hover:bg-[var(--pill-hover)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div
              ref={detailScrollRef}
              className="modal-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain [scroll-behavior:auto]"
            >
              {currentSlide.body}
            </div>
          </section>
        </div>
      ) : (
        <>
          {/* Main Feed: Top full-width Patch Overview + 1–3 col uniform story grid */}
          {category === "all" && !hasQuery && (
            <PatchOverviewCard
              patch={patch}
              fallbackYear={fallbackYear}
              lifecycle={lifecycle}
              activeTestPatch={activeTestPatch}
              isFocused={overviewOpen || activeItemId === "__overview__"}
              onHoverChange={(hovered) => {
                setHoveredItemId(hovered ? "__overview__" : null);
              }}
              onOpen={() => {
                setOverviewOpen(true);
              }}
            />
          )}

          <section className="grid grid-cols-1 lg:grid-cols-3 items-stretch gap-5">
            {visibleItems.length === 0 ? (
              <div className="axios-article lg:col-span-3 rounded-2xl p-8 text-center text-sm ui-ink-muted">
                {hasQuery ? (
                  <>
                    <p>
                      “{query.trim()}” 검색 결과가 없습니다.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleQueryChange("")}
                      className="footer-ghost-btn mt-1 text-sm font-medium text-[var(--accent)]"
                    >
                      검색어 지우기
                    </button>
                  </>
                ) : (
                  "선택한 카테고리에 해당하는 패치 항목이 없습니다."
                )}
              </div>
            ) : (
              visibleItems.map((item) => (
                <AxiosStoryItem
                  key={item.id}
                  item={item}
                  revision={revisionMap.get(item.id) ?? null}
                  isFocused={activeItemId === item.id}
                  onHoverChange={(hovered) => {
                    setHoveredItemId(hovered ? item.id : null);
                  }}
                  onOpenDetail={() => {
                    setExpandedItemId(item.id);
                  }}
                />
              ))
            )}
          </section>
        </>
      )}

      {/* Unified Directional 5-Slot Card Deck Modal (Overview + Detail Items).
          Mobile only: on desktop the inline master-detail pane above takes over. */}
      <ModalDialogShell
        open={isMobileModalOpen}
        suppressHistoryConsume={isDesktop}
        currentSlide={currentSlide}
        prevPrevSlide={prevPrevSlide}
        prevSlide={prevSlide}
        nextSlide={nextSlide}
        nextNextSlide={nextNextSlide}
        totalCount={slides.length}
        onClose={handleCloseModal}
        onCommitPrev={handlePrev}
        onCommitNext={handleNext}
      />
    </div>
  );
}
