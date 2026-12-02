import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_FOCUS_SECONDS_PER_SESSION, MIN_FOCUS_SECONDS } from "./ranking";

const IDLE_TIMEOUT_MS = 30_000;

export function useFocusTracker(params: {
  patchId: string;
  expandedItemId: string | null;
  hoveredItemId: string | null;
}) {
  const { patchId, expandedItemId, hoveredItemId } = params;
  const [centeredItemId, setCenteredItemId] = useState<string | null>(null);

  const elementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const accumulatedRef = useRef<Map<string, number>>(new Map());
  const lastActivityRef = useRef<number>(Date.now());
  const activeItemRef = useRef<string | null>(null);

  const activeItemId = expandedItemId ?? hoveredItemId ?? centeredItemId;
  activeItemRef.current = activeItemId;

  const registerElement = useCallback((id: string, el: HTMLElement | null) => {
    if (el) {
      elementsRef.current.set(id, el);
    } else {
      elementsRef.current.delete(id);
    }
  }, []);

  // Determine which visible card is closest to viewport center
  useEffect(() => {
    if (typeof window === "undefined") return;

    const pickCentered = () => {
      const vh = window.innerHeight;
      const centerY = vh * 0.45;
      let bestId: string | null = null;
      let bestDist = Infinity;

      for (const [id, el] of elementsRef.current.entries()) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < vh * 0.1 || rect.top > vh * 0.9) continue;
        const elCenter = rect.top + rect.height / 2;
        const dist = Math.abs(elCenter - centerY);
        if (dist < bestDist) {
          bestDist = dist;
          bestId = id;
        }
      }
      setCenteredItemId(bestId);
    };

    pickCentered();
    let rafId = 0;
    const onScroll = () => {
      lastActivityRef.current = Date.now();
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        pickCentered();
      });
    };

    const onActivity = () => {
      lastActivityRef.current = Date.now();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    window.addEventListener("mousemove", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity, { passive: true });
    window.addEventListener("touchstart", onActivity, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("mousemove", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("touchstart", onActivity);
    };
  }, []);

  // 1-second local accumulator (0 network requests while reading)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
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
      if (document.visibilityState === "hidden") flush();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", flush);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", flush);
    };
  }, [patchId]);

  return {
    activeItemId,
    registerElement,
  };
}
