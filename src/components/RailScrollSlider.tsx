import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";

export interface ScrollIndicatorMetrics {
  visible: boolean;
  topPct: number;
  heightPct: number;
  ratio: number;
  fadeTop: boolean;
  fadeBottom: boolean;
}

const HIDDEN_METRICS: ScrollIndicatorMetrics = {
  visible: false,
  topPct: 0,
  heightPct: 100,
  ratio: 0,
  fadeTop: false,
  fadeBottom: false,
};

export function useScrollIndicator(
  scrollRef: RefObject<HTMLDivElement | null>,
  enabled: boolean,
  resetKey: string | number,
) {
  const [metrics, setMetrics] = useState<ScrollIndicatorMetrics>(HIDDEN_METRICS);

  const sync = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    const maxScroll = scrollHeight - clientHeight;
    const remainingBottom = scrollHeight - scrollTop - clientHeight;
    if (maxScroll <= 2) {
      setMetrics((prev) =>
        prev.visible || prev.fadeTop || prev.fadeBottom ? HIDDEN_METRICS : prev,
      );
      return;
    }
    const heightPct = Math.max(
      12,
      Math.min(88, (clientHeight / scrollHeight) * 100),
    );
    const ratio = Math.max(0, Math.min(1, scrollTop / maxScroll));
    const topPct = ratio * (100 - heightPct);
    const fadeTop = scrollTop > 2;
    const fadeBottom = remainingBottom > 2;
    setMetrics({
      visible: true,
      topPct,
      heightPct,
      ratio,
      fadeTop,
      fadeBottom,
    });
  }, [scrollRef]);

  useEffect(() => {
    if (!enabled) return;
    sync();
    const rafId = window.requestAnimationFrame(() => sync());
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") {
      return () => window.cancelAnimationFrame(rafId);
    }
    const ro = new ResizeObserver(() => sync());
    ro.observe(el);
    if (el.firstElementChild) {
      ro.observe(el.firstElementChild);
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [enabled, resetKey, sync, scrollRef]);

  return { metrics, sync };
}

interface RailScrollSliderProps {
  scrollRef: RefObject<HTMLDivElement | null>;
  metrics: ScrollIndicatorMetrics;
  ariaLabel: string;
  controlsId: string;
  className?: string;
}

export function RailScrollSlider({
  scrollRef,
  metrics,
  ariaLabel,
  controlsId,
  className,
}: RailScrollSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  const scrollToClientY = useCallback(
    (clientY: number) => {
      const scroller = scrollRef.current;
      const track = trackRef.current;
      if (!scroller || !track) return;
      const maxScroll = scroller.scrollHeight - scroller.clientHeight;
      if (maxScroll <= 0) return;
      const rect = track.getBoundingClientRect();
      if (rect.height <= 0) return;
      const heightPct = Math.max(
        12,
        Math.min(88, (scroller.clientHeight / scroller.scrollHeight) * 100),
      );
      const thumbPx = (heightPct / 100) * rect.height;
      const usable = rect.height - thumbPx;
      if (usable <= 0) return;
      const clampedTop = Math.max(
        0,
        Math.min(usable, clientY - rect.top - thumbPx / 2),
      );
      scroller.scrollTop = (clampedTop / usable) * maxScroll;
    },
    [scrollRef],
  );

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      draggingRef.current = true;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      scrollToClientY(e.clientY);
    },
    [scrollToClientY],
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return;
      scrollToClientY(e.clientY);
    },
    [scrollToClientY],
  );

  const handlePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      setDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    },
    [],
  );

  if (!metrics.visible) return null;

  return (
    <div
      ref={trackRef}
      role="scrollbar"
      aria-label={ariaLabel}
      aria-controls={controlsId}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(metrics.ratio * 100)}
      data-dragging={dragging ? "true" : "false"}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={className ? `rail-slider-track ${className}` : "rail-slider-track"}
    >
      <div className="rail-slider-line" aria-hidden="true" />
      <div
        className="rail-slider-thumb"
        style={{
          height: `${metrics.heightPct}%`,
          top: `${metrics.topPct}%`,
        }}
      />
    </div>
  );
}
