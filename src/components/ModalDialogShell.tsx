import { useEffect, useRef, useState } from "react";
import type { ReactNode, UIEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useModalSwipe } from "@/lib/useModalSwipe";

export interface ModalNavigationProps {
  onPrev?: () => void;
  onNext?: () => void;
  currentIndex?: number;
  totalCount?: number;
  transitionDirection?: "prev" | "next" | null;
}

interface ModalDialogShellProps extends ModalNavigationProps {
  open: boolean;
  contentKey: string;
  labelledBy: string;
  header: ReactNode;
  children: ReactNode;
  onClose: () => void;
}

export function ModalDialogShell({
  open,
  contentKey,
  labelledBy,
  header,
  children,
  onClose,
  onPrev,
  onNext,
  currentIndex,
  totalCount,
  transitionDirection = null,
}: ModalDialogShellProps) {
  const [scrollRatio, setScrollRatio] = useState(0);
  const [showSwipeHint, setShowSwipeHint] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const hasNav = Boolean(totalCount && totalCount > 1);
  const hasPrev = Boolean(onPrev);
  const hasNext = Boolean(onNext);

  const { dragX, isDragging, swipeHandlers } = useModalSwipe({
    hasPrev,
    hasNext,
    onPrev,
    onNext,
    containerRef: cardRef,
  });

  useEffect(() => {
    if (!open || !hasNav || transitionDirection !== null) {
      setShowSwipeHint(false);
      return;
    }
    setShowSwipeHint(true);
    const timer = window.setTimeout(() => {
      setShowSwipeHint(false);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [open, hasNav, transitionDirection]);

  useEffect(() => {
    if (isDragging) {
      setShowSwipeHint(false);
    }
  }, [isDragging]);

  useEffect(() => {
    setScrollRatio(0);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [open, contentKey]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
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

      if (e.key === "ArrowLeft" && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowRight" && onNext) {
        e.preventDefault();
        onNext();
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose, onPrev, onNext]);

  if (!open || typeof document === "undefined") return null;

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) {
      setScrollRatio(0);
      return;
    }
    const ratio =
      max - el.scrollTop <= 2
        ? 1
        : Math.min(1, Math.max(0, el.scrollTop / max));
    setScrollRatio(ratio);
  };

  const cardAnimClass =
    transitionDirection === "next"
      ? "modal-card-enter-next"
      : transitionDirection === "prev"
        ? "modal-card-enter-prev"
        : "modal-card-open";

  const dragRotate = (dragX / 140) * 2.2;
  const dragScale = 1 - Math.min(0.03, Math.abs(dragX) / 3600);
  const dragOpacity = 1 - Math.min(0.22, Math.abs(dragX) / 520);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#13284a]/35 dark:bg-[#050a18]/72 backdrop-blur-sm px-3 sm:px-16 md:px-20 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:py-10"
    >
      {/* Left side button for landscape & large screens */}
      {hasNav && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPrev?.();
          }}
          disabled={!hasPrev}
          aria-label="이전 글"
          className={`hidden sm:flex fixed left-3 md:left-5 top-1/2 -translate-y-1/2 z-50 w-11 h-11 rounded-full ui-surface-strong items-center justify-center ui-ink transition-all shadow-lg ${
            hasPrev
              ? "cursor-pointer hover:scale-105 active:scale-95"
              : "opacity-30 pointer-events-none"
          }`}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}

      {/* Right side button for landscape & large screens */}
      {hasNav && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onNext?.();
          }}
          disabled={!hasNext}
          aria-label="다음 글"
          className={`hidden sm:flex fixed right-3 md:right-5 top-1/2 -translate-y-1/2 z-50 w-11 h-11 rounded-full ui-surface-strong items-center justify-center ui-ink transition-all shadow-lg ${
            hasNext
              ? "cursor-pointer hover:scale-105 active:scale-95"
              : "opacity-30 pointer-events-none"
          }`}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      {/* Fixed-height Stage Wrapper for uniform margins & swipe tracking */}
      <div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        {...swipeHandlers}
        className="w-full max-w-3xl h-full"
      >
        <div key={contentKey} className={`w-full h-full ${cardAnimClass}`}>
          {/* Modal Card with Perimeter Scroll Ring & Physical Drag Motion */}
          <div
            className="modal-perimeter-ring w-full h-full"
            style={{
              ["--scroll-ratio" as string]: scrollRatio >= 1 ? 1.005 : scrollRatio,
              transform:
                dragX !== 0
                  ? `translate3d(${dragX}px, 0, 0) rotate(${dragRotate}deg) scale(${dragScale})`
                  : undefined,
              opacity: dragX !== 0 ? dragOpacity : undefined,
              transition: isDragging
                ? "none"
                : "transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease",
            }}
          >
            <div className="modal-shell relative w-full h-full flex flex-col overflow-hidden">
              {/* Fixed Dock Header */}
              <div className="ui-dock-top shrink-0 px-5 sm:px-8 py-3.5 sm:py-4 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">{header}</div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 ui-ink-muted hover:ui-ink transition-colors cursor-pointer shrink-0"
                  aria-label="닫기"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div
                ref={scrollRef}
                onScroll={handleScroll}
                className="modal-scroll-hidden flex-1 min-h-0 overflow-y-auto overscroll-contain"
              >
                {children}
              </div>

              {/* Brief swipe hint pill on initial open */}
              {hasNav && (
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

              {/* Compact Bottom Navigation Bar (one-handed portrait & universal touch support) */}
              {hasNav && (
                <div className="ui-dock-bottom shrink-0 px-4 sm:px-8 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={onPrev}
                    disabled={!hasPrev}
                    className={`inline-flex items-center gap-1 py-1 px-2 -ml-2 rounded-lg font-medium transition-opacity ${
                      hasPrev
                        ? "ui-ink cursor-pointer active:opacity-70"
                        : "ui-ink-muted opacity-35 pointer-events-none"
                    }`}
                  >
                    <ChevronLeft className="h-4 w-4 shrink-0" />
                    <span>이전 글</span>
                  </button>

                  {typeof currentIndex === "number" && (
                    <span className="font-mono text-[11px] ui-ink-muted tabular-nums">
                      {currentIndex} / {totalCount}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={onNext}
                    disabled={!hasNext}
                    className={`inline-flex items-center gap-1 py-1 px-2 -mr-2 rounded-lg font-medium transition-opacity ${
                      hasNext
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
      </div>
    </div>,
    document.body,
  );
}
