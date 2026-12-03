import { useCallback, useRef, useState } from "react";
import type { RefObject, TouchEvent } from "react";

export const SWIPE_CONFIG = {
  EDGE_GUARD_PX: 16,
  LOCK_DISTANCE_PX: 14,
  HORIZONTAL_LOCK_RATIO: 1.8,
  MIN_COMMIT_DISTANCE_PX: 88,
  MIN_COMMIT_WIDTH_RATIO: 0.24,
  FLICK_MIN_DISTANCE_PX: 64,
  FLICK_MIN_VELOCITY_PX_MS: 0.55,
  FLICK_HORIZONTAL_RATIO: 2.2,
} as const;

export type SwipeAxis = "horizontal" | "vertical" | null;
export type SwipeDirection = "prev" | "next";

export interface EvaluateSwipeParams {
  dx: number;
  dy: number;
  elapsedMs: number;
  containerWidth: number;
  axis: SwipeAxis;
  hasPrev: boolean;
  hasNext: boolean;
}

export function evaluateSwipeGesture({
  dx,
  dy,
  elapsedMs,
  containerWidth,
  axis,
  hasPrev,
  hasNext,
}: EvaluateSwipeParams): SwipeDirection | null {
  if (axis !== "horizontal" || dx === 0) return null;

  const direction: SwipeDirection = dx > 0 ? "prev" : "next";
  if (direction === "prev" && !hasPrev) return null;
  if (direction === "next" && !hasNext) return null;

  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  const distanceThreshold = Math.max(
    SWIPE_CONFIG.MIN_COMMIT_DISTANCE_PX,
    containerWidth * SWIPE_CONFIG.MIN_COMMIT_WIDTH_RATIO,
  );

  const isDistanceCommit = absX >= distanceThreshold;
  const velocity = elapsedMs > 0 ? absX / elapsedMs : 0;
  const isFlickCommit =
    absX >= SWIPE_CONFIG.FLICK_MIN_DISTANCE_PX &&
    velocity >= SWIPE_CONFIG.FLICK_MIN_VELOCITY_PX_MS &&
    absX > absY * SWIPE_CONFIG.FLICK_HORIZONTAL_RATIO;

  return isDistanceCommit || isFlickCommit ? direction : null;
}

export function computeDampedDragX(
  dx: number,
  hasPrev: boolean,
  hasNext: boolean,
): number {
  const canMoveInDirection = (dx > 0 && hasPrev) || (dx < 0 && hasNext);
  if (canMoveInDirection) {
    return Math.max(-140, Math.min(140, dx * 0.52));
  }
  return Math.max(-28, Math.min(28, dx * 0.16));
}

interface UseModalSwipeOptions {
  hasPrev: boolean;
  hasNext: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  containerRef: RefObject<HTMLElement | null>;
}

interface TouchTrackState {
  active: boolean;
  startX: number;
  startY: number;
  startTime: number;
  axis: SwipeAxis;
  lastDx: number;
  lastDy: number;
}

const INITIAL_TRACK: TouchTrackState = {
  active: false,
  startX: 0,
  startY: 0,
  startTime: 0,
  axis: null,
  lastDx: 0,
  lastDy: 0,
};

export function useModalSwipe({
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  containerRef,
}: UseModalSwipeOptions) {
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const trackRef = useRef<TouchTrackState>({ ...INITIAL_TRACK });

  const reset = useCallback(() => {
    trackRef.current = { ...INITIAL_TRACK };
    setDragX(0);
    setIsDragging(false);
  }, []);

  const onTouchStart = useCallback(
    (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        reset();
        return;
      }
      const touch = e.touches[0];
      const vw = typeof window !== "undefined" ? window.innerWidth : 0;
      if (
        vw > 0 &&
        (touch.clientX < SWIPE_CONFIG.EDGE_GUARD_PX ||
          touch.clientX > vw - SWIPE_CONFIG.EDGE_GUARD_PX)
      ) {
        reset();
        return;
      }
      trackRef.current = {
        active: true,
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: Date.now(),
        axis: null,
        lastDx: 0,
        lastDy: 0,
      };
    },
    [reset],
  );

  const onTouchMove = useCallback(
    (e: TouchEvent) => {
      const state = trackRef.current;
      if (!state.active) return;
      if (e.touches.length !== 1) {
        reset();
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;
      state.lastDx = dx;
      state.lastDy = dy;

      if (state.axis === null) {
        if (Math.hypot(dx, dy) < SWIPE_CONFIG.LOCK_DISTANCE_PX) {
          return;
        }
        state.axis =
          Math.abs(dx) > Math.abs(dy) * SWIPE_CONFIG.HORIZONTAL_LOCK_RATIO
            ? "horizontal"
            : "vertical";
      }

      if (state.axis === "vertical") {
        return;
      }

      setIsDragging(true);
      setDragX(computeDampedDragX(dx, hasPrev, hasNext));
    },
    [hasPrev, hasNext, reset],
  );

  const onTouchEnd = useCallback(() => {
    const state = trackRef.current;
    if (!state.active) return;

    const { axis, lastDx, lastDy, startTime } = state;
    const containerWidth = containerRef.current?.clientWidth ?? 360;
    const elapsedMs = Math.max(1, Date.now() - startTime);

    reset();

    const decision = evaluateSwipeGesture({
      dx: lastDx,
      dy: lastDy,
      elapsedMs,
      containerWidth,
      axis,
      hasPrev,
      hasNext,
    });

    if (decision === "prev") {
      onPrev?.();
    } else if (decision === "next") {
      onNext?.();
    }
  }, [containerRef, hasPrev, hasNext, onPrev, onNext, reset]);

  const onTouchCancel = useCallback(() => {
    reset();
  }, [reset]);

  return {
    dragX,
    isDragging,
    swipeHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
    },
  };
}
