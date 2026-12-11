import { useCallback, useEffect, useRef, useState } from "react";
import { VIEWERSHIP_CONFIG } from "../algorithms/viewership";

const IDLE_TIMEOUT_MS = VIEWERSHIP_CONFIG.idleTimeoutMs;
const FOCUS_FADE_MS = VIEWERSHIP_CONFIG.focusFadeMs;
const MIN_FOCUS_SECONDS = VIEWERSHIP_CONFIG.minFocusSeconds;
const MAX_FOCUS_SECONDS_PER_SESSION =
  VIEWERSHIP_CONFIG.maxFocusSecondsPerSession;

export function useFocusTracker(params: {
  patchId: string;
  expandedItemId: string | null;
}) {
  const { patchId, expandedItemId } = params;
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);

  const elementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const accumulatedRef = useRef<Map<string, number>>(new Map());
  const lastActivityRef = useRef<number>(Date.now());
  const windowFocusedRef = useRef<boolean>(true);
  const fadeTimerRef = useRef<number | null>(null);
  const activeItemRef = useRef<string | null>(null);
  const prevExpandedRef = useRef<string | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  const activeItemId = expandedItemId ?? focusedItemId;
  activeItemRef.current = activeItemId;

  const cancelFadeTimer = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  const scheduleFadeOut = useCallback(() => {
    if (typeof window === "undefined") return;
    cancelFadeTimer();
    fadeTimerRef.current = window.setTimeout(() => {
      fadeTimerRef.current = null;
      setFocusedItemId(null);
    }, FOCUS_FADE_MS);
  }, [cancelFadeTimer]);

  const registerElement = useCallback((id: string, el: HTMLElement | null) => {
    if (el) {
      elementsRef.current.set(id, el);
    } else {
      elementsRef.current.delete(id);
    }
  }, []);

  const onCardEnter = useCallback(
    (id: string) => {
      lastActivityRef.current = Date.now();
      windowFocusedRef.current = true;
      cancelFadeTimer();
      setFocusedItemId(id);
    },
    [cancelFadeTimer],
  );

  const onCardLeave = useCallback(() => {
    scheduleFadeOut();
  }, [scheduleFadeOut]);

  // When a detail/overview modal closes, immediately focus whichever card is under the cursor
  useEffect(() => {
    if (prevExpandedRef.current !== null && expandedItemId === null) {
      const raf = window.requestAnimationFrame(() => {
        const pt = lastPointerRef.current;
        if (pt) {
          for (const [id, el] of elementsRef.current.entries()) {
            const rect = el.getBoundingClientRect();
            if (
              pt.x >= rect.left &&
              pt.x <= rect.right &&
              pt.y >= rect.top &&
              pt.y <= rect.bottom
            ) {
              cancelFadeTimer();
              setFocusedItemId(id);
              return;
            }
          }
        }
        scheduleFadeOut();
      });
      prevExpandedRef.current = expandedItemId;
      return () => window.cancelAnimationFrame(raf);
    }
    prevExpandedRef.current = expandedItemId;
  }, [expandedItemId, cancelFadeTimer, scheduleFadeOut]);

  // Pick visible card closest to viewport center ONLY on initial load & user scroll
  useEffect(() => {
    if (typeof window === "undefined") return;
    windowFocusedRef.current = document.hasFocus();

    const pickCentered = () => {
      const vh = window.innerHeight;
      const centerY = vh * VIEWERSHIP_CONFIG.viewportCenterRatio;
      let bestId: string | null = null;
      let bestDist = Infinity;

      for (const [id, el] of elementsRef.current.entries()) {
        const rect = el.getBoundingClientRect();
        if (
          rect.bottom < vh * VIEWERSHIP_CONFIG.viewportVisibleMinRatio ||
          rect.top > vh * VIEWERSHIP_CONFIG.viewportVisibleMaxRatio
        ) {
          continue;
        }
        const elCenter = rect.top + rect.height / 2;
        const dist = Math.abs(elCenter - centerY);
        if (dist < bestDist) {
          bestDist = dist;
          bestId = id;
        }
      }
      if (bestId) {
        cancelFadeTimer();
        setFocusedItemId(bestId);
      }
    };

    pickCentered();

    let rafId = 0;
    const onScroll = () => {
      lastActivityRef.current = Date.now();
      if (document.hasFocus()) windowFocusedRef.current = true;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        pickCentered();
      });
    };

    const onMouseMove = (e: MouseEvent) => {
      lastActivityRef.current = Date.now();
      if (document.hasFocus()) windowFocusedRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };

    const onActivity = () => {
      lastActivityRef.current = Date.now();
    };

    // Typing in form inputs (e.g. patch search) is not reading activity:
    // don't let it reset the idle timer that gates focus-time accrual.
    const onKeyActivity = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, select, [contenteditable]")) {
        return;
      }
      lastActivityRef.current = Date.now();
    };

    const onWindowBlur = () => {
      windowFocusedRef.current = false;
      scheduleFadeOut();
    };

    const onWindowFocus = () => {
      windowFocusedRef.current = true;
      lastActivityRef.current = Date.now();
    };

    const onDocumentMouseLeave = () => {
      windowFocusedRef.current = false;
      scheduleFadeOut();
    };

    const onDocumentMouseEnter = () => {
      if (document.hasFocus()) {
        windowFocusedRef.current = true;
        lastActivityRef.current = Date.now();
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("keydown", onKeyActivity, { passive: true });
    window.addEventListener("touchstart", onActivity, { passive: true });
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("focus", onWindowFocus);
    document.addEventListener("mouseleave", onDocumentMouseLeave);
    document.addEventListener("mouseenter", onDocumentMouseEnter);

    return () => {
      cancelFadeTimer();
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("keydown", onKeyActivity);
      window.removeEventListener("touchstart", onActivity);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("focus", onWindowFocus);
      document.removeEventListener("mouseleave", onDocumentMouseLeave);
      document.removeEventListener("mouseenter", onDocumentMouseEnter);
    };
  }, [cancelFadeTimer, scheduleFadeOut]);

  // 1-second local accumulator (0 network requests while reading)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (!windowFocusedRef.current) return;
      if (Date.now() - lastActivityRef.current > IDLE_TIMEOUT_MS) return;
      const id = activeItemRef.current;
      if (!id) return;

      const prev = accumulatedRef.current.get(id) ?? 0;
      if (prev < MAX_FOCUS_SECONDS_PER_SESSION) {
        accumulatedRef.current.set(id, prev + 1);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  // Single beacon flush on page leave / tab hide
  useEffect(() => {
    if (typeof window === "undefined") return;

    const flush = () => {
      const items: Array<{ id: string; sec: number }> = [];
      for (const [id, sec] of accumulatedRef.current.entries()) {
        if (sec >= MIN_FOCUS_SECONDS) {
          items.push({ id, sec: Math.min(MAX_FOCUS_SECONDS_PER_SESSION, sec) });
        }
      }
      accumulatedRef.current.clear();
      if (items.length === 0) return;

      const body = JSON.stringify({ patchId, items });
      if (navigator.sendBeacon) {
        const blob = new Blob([body], { type: "application/json" });
        navigator.sendBeacon("/api/focus", blob);
      } else {
        fetch("/api/focus", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        }).catch(() => {});
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        windowFocusedRef.current = false;
        scheduleFadeOut();
        flush();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", flush);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", flush);
    };
  }, [patchId, scheduleFadeOut]);

  return {
    activeItemId,
    registerElement,
    onCardEnter,
    onCardLeave,
  };
}
