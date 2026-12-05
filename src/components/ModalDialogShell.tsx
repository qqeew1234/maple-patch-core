import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode, UIEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  useModalDeckSwipe,
  type SwipeCommitAction,
} from "@/lib/useModalSwipe";

const CARD_GAP_PX = 16;
const SLIDE_DURATION_MS = 280;
const CANCEL_DURATION_MS = 220;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export interface ModalSlideData {
  key: string;
  labelledBy: string;
  header: ReactNode;
  body: ReactNode;
}

interface ModalDialogShellProps {
  open: boolean;
  currentSlide: ModalSlideData | null;
  prevPrevSlide?: ModalSlideData | null;
  prevSlide?: ModalSlideData | null;
  nextSlide?: ModalSlideData | null;
  nextNextSlide?: ModalSlideData | null;
  currentIndex?: number;
  totalCount?: number;
  onClose: () => void;
  onCommitPrev?: () => void;
  onCommitNext?: () => void;
}

export function ModalDialogShell({
  open,
  currentSlide,
  prevPrevSlide = null,
  prevSlide = null,
  nextSlide = null,
  nextNextSlide = null,
  currentIndex,
  totalCount,
  onClose,
  onCommitPrev,
  onCommitNext,
}: ModalDialogShellProps) {
  const [showSwipeHint, setShowSwipeHint] = useState(false);

  const overlayRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isAnimatingRef = useRef(false);
  const animTimerRef = useRef<number | null>(null);
  const cancelHideTimerRef = useRef<number | null>(null);
  const transitionCleanupRef = useRef<(() => void) | null>(null);

  // Modal history / focus management refs
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef(false);
  const pushedStateRef = useRef(false);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const hasNav = Boolean(totalCount && totalCount > 1);
  const hasPrev = Boolean(onCommitPrev && prevSlide);
  const hasNext = Boolean(onCommitNext && nextSlide);

  const setTrackSliding = useCallback((direction: "prev" | "next" | null) => {
    const track = trackRef.current;
    if (!track) return;
    if (direction) {
      track.setAttribute("data-sliding", direction);
    } else {
      track.removeAttribute("data-sliding");
    }
  }, []);

  const clearPendingAnimation = useCallback(() => {
    if (animTimerRef.current !== null) {
      window.clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
    if (cancelHideTimerRef.current !== null) {
      window.clearTimeout(cancelHideTimerRef.current);
      cancelHideTimerRef.current = null;
    }
    if (transitionCleanupRef.current) {
      transitionCleanupRef.current();
      transitionCleanupRef.current = null;
    }
  }, []);

  const animateTo = useCallback(
    (action: SwipeCommitAction) => {
      const track = trackRef.current;
      const stage = stageRef.current;
      if (!track || !stage) return;

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      const scheduleCancelHide = () => {
        if (cancelHideTimerRef.current !== null) {
          window.clearTimeout(cancelHideTimerRef.current);
        }
        if (prefersReducedMotion) {
          setTrackSliding(null);
          return;
        }
        cancelHideTimerRef.current = window.setTimeout(() => {
          cancelHideTimerRef.current = null;
          setTrackSliding(null);
        }, CANCEL_DURATION_MS);
      };

      if (action === "cancel") {
        track.style.transition = prefersReducedMotion
          ? "none"
          : `transform ${CANCEL_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
        track.style.transform = "translate3d(0, 0, 0)";
        scheduleCancelHide();
        return;
      }

      if (isAnimatingRef.current) return;
      if ((action === "prev" && !hasPrev) || (action === "next" && !hasNext)) {
        track.style.transition = prefersReducedMotion
          ? "none"
          : `transform ${CANCEL_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
        track.style.transform = "translate3d(0, 0, 0)";
        scheduleCancelHide();
        return;
      }

      setShowSwipeHint(false);

      if (prefersReducedMotion) {
        track.style.transition = "none";
        track.style.transform = "translate3d(0, 0, 0)";
        setTrackSliding(null);
        if (action === "prev") onCommitPrev?.();
        else onCommitNext?.();
        return;
      }

      clearPendingAnimation();
      setTrackSliding(action);
      // Force layout flush so the adjacent cards in the target direction are painted before the slide starts
      void track.offsetWidth;
      isAnimatingRef.current = true;

      const stageWidth = stage.clientWidth || 360;
      const targetX =
        action === "next"
          ? -(stageWidth + CARD_GAP_PX)
          : stageWidth + CARD_GAP_PX;

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearPendingAnimation();
        if (action === "prev") onCommitPrev?.();
        else onCommitNext?.();
      };

      const onEnd = (e: TransitionEvent) => {
        if (e.target === track && e.propertyName === "transform") {
          finish();
        }
      };

      track.addEventListener("transitionend", onEnd);
      transitionCleanupRef.current = () => {
        track.removeEventListener("transitionend", onEnd);
      };
      animTimerRef.current = window.setTimeout(finish, SLIDE_DURATION_MS + 60);

      track.style.transition = `transform ${SLIDE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      track.style.transform = `translate3d(${targetX}px, 0, 0)`;
    },
    [
      clearPendingAnimation,
      hasNext,
      hasPrev,
      onCommitNext,
      onCommitPrev,
      setTrackSliding,
    ],
  );

  // Synchronously reset track position, adjacent slot visibility, scroll position, and progress ring before paint when slide commits
  useIsomorphicLayoutEffect(() => {
    clearPendingAnimation();
    isAnimatingRef.current = false;
    if (trackRef.current) {
      trackRef.current.style.transition = "none";
      trackRef.current.style.transform = "translate3d(0, 0, 0)";
    }
    setTrackSliding(null);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
    if (ringRef.current) {
      ringRef.current.style.setProperty("--scroll-ratio", "0");
    }
  }, [currentSlide?.key, open, clearPendingAnimation, setTrackSliding]);

  // Brief swipe hint on initial modal open
  useEffect(() => {
    if (!open || !hasNav) {
      setShowSwipeHint(false);
      return;
    }
    setShowSwipeHint(true);
    const timer = window.setTimeout(() => {
      setShowSwipeHint(false);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [open, hasNav]);

  // Native non-passive touch, mouse-drag, and trackpad swipe across entire overlay (card + side backdrop)
  useModalDeckSwipe({
    enabled: open && Boolean(currentSlide),
    hasPrev,
    hasNext,
    stageRef,
    gestureTargetRef: overlayRef,
    trackRef,
    isAnimatingRef,
    onDragStart: () => {
      if (cancelHideTimerRef.current !== null) {
        window.clearTimeout(cancelHideTimerRef.current);
        cancelHideTimerRef.current = null;
      }
      setShowSwipeHint(false);
    },
    onCommit: animateTo,
  });

  // Close request that keeps browser history in sync (X / ESC / backdrop click)
  const requestClose = useCallback(() => {
    if (pushedStateRef.current) {
      // Consume the history entry we pushed on open; popstate will call onClose.
      pushedStateRef.current = false;
      history.back();
    } else {
      onCloseRef.current();
    }
  }, []);

  // History integration: push a state on open, close on browser back (popstate)
  useEffect(() => {
    if (!open) {
      openRef.current = false;
      return;
    }
    openRef.current = true;
    if (!pushedStateRef.current) {
      try {
        history.pushState(
          { ...(history.state || {}), __mapleModal: true },
          "",
        );
        pushedStateRef.current = true;
      } catch {
        pushedStateRef.current = false;
      }
    }

    const onPopState = () => {
      if (!openRef.current) return;
      pushedStateRef.current = false;
      onCloseRef.current();
    };
    window.addEventListener("popstate", onPopState);

    return () => {
      window.removeEventListener("popstate", onPopState);
      openRef.current = false;
      // If the modal closed without consuming the pushed entry, remove it.
      if (pushedStateRef.current) {
        pushedStateRef.current = false;
        try {
          history.back();
        } catch {
          /* ignore */
        }
      }
    };
  }, [open]);

  // Body scroll lock, background inert, focus management & keyboard shortcuts
  useEffect(() => {
    if (!open) return;

    lastFocusedRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const overlay = overlayRef.current;
    const backgroundEls = overlay
      ? Array.from(document.body.children).filter(
          (el) => el !== overlay && !el.contains(overlay),
        )
      : [];
    backgroundEls.forEach((el) => el.setAttribute("inert", ""));

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
        return;
      }

      if (e.key === "Tab") {
        const root = overlayRef.current;
        if (!root) return;
        const focusable = Array.from(
          root.querySelectorAll(
            'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          ),
        ).filter(
          (el) =>
            el instanceof HTMLElement &&
            (el.offsetParent !== null || el === document.activeElement),
        );
        if (focusable.length === 0) return;
        const first = focusable[0] as HTMLElement;
        const last = focusable[focusable.length - 1] as HTMLElement;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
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

      if (e.key === "ArrowLeft" && hasPrev) {
        e.preventDefault();
        animateTo("prev");
      } else if (e.key === "ArrowRight" && hasNext) {
        e.preventDefault();
        animateTo("next");
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      backgroundEls.forEach((el) => el.removeAttribute("inert"));
      clearPendingAnimation();
      const last = lastFocusedRef.current;
      if (last && document.contains(last)) {
        try {
          last.focus();
        } catch {
          /* ignore */
        }
      }
    };
  }, [open, hasPrev, hasNext, animateTo, clearPendingAnimation, requestClose]);

  if (!open || !currentSlide || typeof document === "undefined") return null;

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    const ring = ringRef.current;
    if (!ring) return;
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) {
      ring.style.setProperty("--scroll-ratio", "0");
      return;
    }
    const ratio =
      max - el.scrollTop <= 2
        ? 1
        : Math.min(1, Math.max(0, el.scrollTop / max));
    ring.style.setProperty(
      "--scroll-ratio",
      String(ratio >= 1 ? 1.005 : ratio),
    );
  };

  const renderCard = (
    slide: ModalSlideData,
    mode: "prev2" | "prev" | "current" | "next" | "next2",
  ) => {
    const isCurrent = mode === "current";
    const offsetDelta =
      mode === "prev2"
        ? -2
        : mode === "prev"
          ? -1
          : mode === "next"
            ? 1
            : mode === "next2"
              ? 2
              : 0;
    const slotIndex =
      typeof currentIndex === "number" ? currentIndex + offsetDelta : undefined;
    const slotHasPrev =
      typeof slotIndex === "number" ? slotIndex > 1 : hasPrev;
    const slotHasNext =
      typeof slotIndex === "number" && typeof totalCount === "number"
        ? slotIndex < totalCount
        : hasNext;

    const slotStyle =
      mode === "prev2"
        ? { transform: `translate3d(calc(-200% - ${CARD_GAP_PX * 2}px), 0, 0)` }
        : mode === "prev"
          ? { transform: `translate3d(calc(-100% - ${CARD_GAP_PX}px), 0, 0)` }
          : mode === "next"
            ? { transform: `translate3d(calc(100% + ${CARD_GAP_PX}px), 0, 0)` }
            : mode === "next2"
              ? {
                  transform: `translate3d(calc(200% + ${CARD_GAP_PX * 2}px), 0, 0)`,
                }
              : undefined;

    const previewDirClass = isCurrent
      ? ""
      : `pointer-events-none select-none modal-deck-slot-preview modal-deck-slot-${mode}`;

    return (
      <div
        key={`${mode}-${slide.key}`}
        aria-hidden={!isCurrent || undefined}
        style={slotStyle}
        className={`absolute inset-0 w-full h-full ${previewDirClass}`}
      >
        <div
          ref={isCurrent ? ringRef : undefined}
          className="modal-perimeter-ring w-full h-full"
          style={{ ["--scroll-ratio" as string]: 0 }}
        >
          <div className="modal-shell relative w-full h-full flex flex-col overflow-hidden">
            {/* Fixed Dock Header */}
            <div className="modal-dock-top shrink-0 px-5 sm:px-8 py-3.5 sm:py-4 flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">{slide.header}</div>
              <button
                type="button"
                ref={isCurrent ? closeBtnRef : undefined}
                tabIndex={isCurrent ? 0 : -1}
                onClick={isCurrent ? requestClose : undefined}
                className="p-1.5 ui-ink-muted hover:ui-ink transition-colors cursor-pointer shrink-0"
                aria-label="닫기"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div
              ref={isCurrent ? scrollRef : undefined}
              onScroll={isCurrent ? handleScroll : undefined}
              className={`modal-scroll-hidden flex-1 min-h-0 ${
                isCurrent
                  ? "overflow-y-auto overscroll-contain touch-pan-y"
                  : "overflow-hidden"
              }`}
            >
              {slide.body}
            </div>

            {/* Brief swipe hint pill on initial open */}
            {isCurrent && hasNav && (
              <div
                role="status"
                aria-live="polite"
                className={`absolute bottom-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-all duration-300 ${
                  showSwipeHint
                    ? "opacity-100 translate-y-0"
                    : "opacity-0 translate-y-2"
                }`}
              >
                <div className="ui-surface-strong px-3.5 py-1.5 rounded-full text-[11px] font-medium ui-ink flex items-center gap-2 whitespace-nowrap shadow-lg">
                  <span className="text-[var(--accent)]" aria-hidden="true">
                    ⇄
                  </span>
                  <span>좌우로 스와이프해 글을 넘길 수 있어요</span>
                </div>
              </div>
            )}

            {/* Compact Bottom Navigation Bar */}
            {hasNav && (
              <div className="modal-dock-bottom shrink-0 px-4 sm:px-8 py-2.5 flex items-center justify-between gap-3 text-xs">
                <button
                  type="button"
                  tabIndex={isCurrent ? 0 : -1}
                  onClick={isCurrent ? () => animateTo("prev") : undefined}
                  disabled={!slotHasPrev}
                  className={`inline-flex items-center gap-1 py-1 px-2 -ml-2 rounded-lg font-medium transition-opacity ${
                    slotHasPrev
                      ? "ui-ink cursor-pointer active:opacity-70"
                      : "ui-ink-muted opacity-35 pointer-events-none"
                  }`}
                >
                  <ChevronLeft className="h-4 w-4 shrink-0" />
                  <span>이전 글</span>
                </button>

                {typeof slotIndex === "number" && (
                  <span className="font-mono text-[11px] ui-ink-muted tabular-nums">
                    {slotIndex} / {totalCount}
                  </span>
                )}

                <button
                  type="button"
                  tabIndex={isCurrent ? 0 : -1}
                  onClick={isCurrent ? () => animateTo("next") : undefined}
                  disabled={!slotHasNext}
                  className={`inline-flex items-center gap-1 py-1 px-2 -mr-2 rounded-lg font-medium transition-opacity ${
                    slotHasNext
                      ? "ui-ink cursor-pointer active:opacity-70"
                      : "ui-ink-muted opacity-35 pointer-events-none"
                  }`}
                >
                  <span>다음 글</span>
                  <ChevronRight className="h-4 w-4 shrink-0" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return createPortal(
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={currentSlide.labelledBy}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#13284a]/35 dark:bg-[#050a18]/72 backdrop-blur-sm px-3 sm:px-20 md:px-28 lg:px-36 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:py-10"
    >
      {/* Full-height gradient + hairline left click strip for landscape & desktop */}
      {hasNav && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            animateTo("prev");
          }}
          disabled={!hasPrev}
          aria-label="이전 글"
          className={`hidden sm:flex fixed left-0 inset-y-0 z-50 w-16 sm:w-20 md:w-28 lg:w-36 modal-edge-zone-left items-center justify-center ui-ink transition-all ${
            hasPrev
              ? "cursor-pointer opacity-75 hover:opacity-100 active:scale-95 group"
              : "opacity-25 pointer-events-none"
          }`}
        >
          <ChevronLeft
            className="h-9 w-9 md:h-11 md:w-11 transition-transform group-hover:-translate-x-0.5 group-hover:scale-110"
            strokeWidth={1.75}
          />
        </button>
      )}

      {/* Full-height gradient + hairline right click strip for landscape & desktop */}
      {hasNav && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            animateTo("next");
          }}
          disabled={!hasNext}
          aria-label="다음 글"
          className={`hidden sm:flex fixed right-0 inset-y-0 z-50 w-16 sm:w-20 md:w-28 lg:w-36 modal-edge-zone-right items-center justify-center ui-ink transition-all ${
            hasNext
              ? "cursor-pointer opacity-75 hover:opacity-100 active:scale-95 group"
              : "opacity-25 pointer-events-none"
          }`}
        >
          <ChevronRight
            className="h-9 w-9 md:h-11 md:w-11 transition-transform group-hover:translate-x-0.5 group-hover:scale-110"
            strokeWidth={1.75}
          />
        </button>
      )}

      {/* Opaque gutters hide adjacent cards that travel beyond the navigation controls */}
      {hasNav && (
        <>
          <div
            aria-hidden="true"
            className="hidden sm:block fixed left-0 inset-y-0 z-40 w-20 md:w-28 lg:w-36 modal-edge-mask"
          />
          <div
            aria-hidden="true"
            className="hidden sm:block fixed right-0 inset-y-0 z-40 w-20 md:w-28 lg:w-36 modal-edge-mask"
          />
        </>
      )}

      {/* Fixed-height 3-slot Deck Stage (unclipped so adjacent cards glide across backdrop during transitions) */}
      <div
        ref={stageRef}
        className="modal-card-open relative w-full max-w-3xl h-full"
      >
        <div
          ref={trackRef}
          className="modal-deck-track relative w-full h-full will-change-transform"
        >
          {prevPrevSlide && renderCard(prevPrevSlide, "prev2")}
          {prevSlide && renderCard(prevSlide, "prev")}
          {renderCard(currentSlide, "current")}
          {nextSlide && renderCard(nextSlide, "next")}
          {nextNextSlide && renderCard(nextNextSlide, "next2")}
        </div>
      </div>
    </div>,
    document.body,
  );
}
