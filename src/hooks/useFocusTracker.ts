import { useCallback, useEffect, useRef, useState } from "react";
import { VIEWERSHIP_CONFIG } from "../algorithms/viewership";

const IDLE_TIMEOUT_MS = VIEWERSHIP_CONFIG.idleTimeoutMs;
const INITIAL_GRACE_MS = VIEWERSHIP_CONFIG.initialGraceMs;
const FOCUS_FADE_MS = VIEWERSHIP_CONFIG.focusFadeMs;
const MIN_FOCUS_SECONDS = VIEWERSHIP_CONFIG.minFocusSeconds;
const MAX_FOCUS_SECONDS_PER_SESSION =
  VIEWERSHIP_CONFIG.maxFocusSecondsPerSession;
const MAX_ITEMS_PER_BEACON = VIEWERSHIP_CONFIG.maxItemsPerBeacon;
const MAX_BEACON_BODY_BYTES = VIEWERSHIP_CONFIG.maxBeaconBodyBytes;

export function useFocusTracker(params: {
  patchId: string;
  expandedItemId: string | null;
}) {
  const { patchId, expandedItemId } = params;
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);

  const elementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const accumulatedRef = useRef<Map<string, number>>(new Map());
  const lastActivityRef = useRef<number>(Date.now());
  const mountTimeRef = useRef<number>(Date.now());
  const hasUserInteractedRef = useRef<boolean>(false);
  const windowFocusedRef = useRef<boolean>(true);
  const fadeTimerRef = useRef<number | null>(null);
  const activeItemRef = useRef<string | null>(null);
  const expandedItemRef = useRef<string | null>(null);
  const prevExpandedRef = useRef<string | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  const activeItemId = expandedItemId ?? focusedItemId;
  activeItemRef.current = activeItemId;
  expandedItemRef.current = expandedItemId;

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
      hasUserInteractedRef.current = true;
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
      hasUserInteractedRef.current = true;
      lastActivityRef.current = Date.now();
      if (document.hasFocus()) windowFocusedRef.current = true;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        pickCentered();
      });
    };

    const onMouseMove = (e: MouseEvent) => {
      hasUserInteractedRef.current = true;
      lastActivityRef.current = Date.now();
      if (document.hasFocus()) windowFocusedRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };

    const onActivity = () => {
      hasUserInteractedRef.current = true;
      lastActivityRef.current = Date.now();
    };

    // Typing in form inputs (e.g. patch search) is not reading activity:
    // don't let it reset the idle timer that gates focus-time accrual.
    const onKeyActivity = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, select, [contenteditable]")) {
        return;
      }
      hasUserInteractedRef.current = true;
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
      const now = Date.now();
      // 페이지 진입 직후 첫 인터랙션(스크롤/포인터/키 입력) 전에는 상단 카드 자동 적립을 차단합니다.
      if (
        !expandedItemRef.current &&
        (!hasUserInteractedRef.current || now - mountTimeRef.current < INITIAL_GRACE_MS)
      ) {
        return;
      }
      if (now - lastActivityRef.current > IDLE_TIMEOUT_MS) return;
      const id = activeItemRef.current;
      if (!id) return;

      const prev = accumulatedRef.current.get(id) ?? 0;
      if (prev < MAX_FOCUS_SECONDS_PER_SESSION) {
        accumulatedRef.current.set(id, prev + 1);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  // Chunked beacon flush on page leave / tab hide.
  // 전송에 성공(큐잉)한 항목만 누적 맵에서 제거하고, 실패한 항목은 다음 flush에 재시도합니다.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const flush = () => {
      const pending: Array<{ id: string; sec: number }> = [];
      for (const [id, sec] of accumulatedRef.current.entries()) {
        if (sec >= MIN_FOCUS_SECONDS) {
          pending.push({ id, sec });
        } else {
          // 기준 미달 항목은 이번 flush에서 만료 처리합니다.
          accumulatedRef.current.delete(id);
        }
      }
      if (pending.length === 0) return;

      const toWireItems = (rawChunk: Array<{ id: string; sec: number }>) =>
        rawChunk.map(({ id, sec }) => ({
          id,
          sec: Math.min(MAX_FOCUS_SECONDS_PER_SESSION, sec),
        }));

      const removeSent = (rawChunk: Array<{ id: string; sec: number }>) => {
        for (const { id, sec } of rawChunk) {
          if (accumulatedRef.current.get(id) === sec) {
            accumulatedRef.current.delete(id);
          }
        }
      };

      const sendChunk = (rawChunk: Array<{ id: string; sec: number }>) => {
        const body = JSON.stringify({ patchId, items: toWireItems(rawChunk) });
        let queued = false;
        if (navigator.sendBeacon) {
          try {
            queued = navigator.sendBeacon(
              "/api/focus",
              new Blob([body], { type: "application/json" }),
            );
          } catch {
            queued = false;
          }
        }
        if (queued) {
          removeSent(rawChunk);
          return;
        }
        // sendBeacon 미지원/큐잉 실패 시 keepalive fetch로 폴백하고,
        // 응답 성공 시에만 누적분에서 제거합니다 (실패 시 다음 flush에서 재전송).
        fetch("/api/focus", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        })
          .then((r) => {
            if (r.ok) removeSent(rawChunk);
          })
          .catch(() => {
            // 전송 실패 — 항목을 누적 맵에 남겨 다음 flush에서 재시도합니다.
          });
      };

      // 비콘당 최대 항목 수로 청크를 나누되, 직렬화 크기 상한도 함께 준수합니다.
      // (SAFE_ID·patchId가 ASCII라 문자열 길이가 곧 바이트 길이입니다.)
      let chunk: Array<{ id: string; sec: number }> = [];
      for (const entry of pending) {
        const candidateBytes = JSON.stringify({
          patchId,
          items: toWireItems([...chunk, entry]),
        }).length;
        if (
          chunk.length > 0 &&
          (chunk.length >= MAX_ITEMS_PER_BEACON ||
            candidateBytes > MAX_BEACON_BODY_BYTES)
        ) {
          sendChunk(chunk);
          chunk = [];
        }
        chunk.push(entry);
      }
      if (chunk.length > 0) sendChunk(chunk);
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
