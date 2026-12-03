import { useEffect, useRef } from "react";
import type { RefObject } from "react";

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
export type SwipeCommitAction = SwipeDirection | "cancel";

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
  maxDistance = 420,
): number {
  const canMoveInDirection = (dx > 0 && hasPrev) || (dx < 0 && hasNext);
  if (canMoveInDirection) {
    return Math.max(-maxDistance, Math.min(maxDistance, dx));
  }
  return Math.max(-56, Math.min(56, dx * 0.22));
}

interface UseModalDeckSwipeOptions {
  enabled: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  stageRef: RefObject<HTMLElement | null>;
  trackRef: RefObject<HTMLElement | null>;
  isAnimatingRef: RefObject<boolean>;
  onDragStart?: () => void;
  onCommit: (action: SwipeCommitAction) => void;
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

export function useModalDeckSwipe({
  enabled,
  hasPrev,
  hasNext,
  stageRef,
  trackRef,
  isAnimatingRef,
  onDragStart,
  onCommit,
}: UseModalDeckSwipeOptions) {
  const callbacksRef = useRef({ onDragStart, onCommit });
  callbacksRef.current = { onDragStart, onCommit };

  useEffect(() => {
    const stage = stageRef.current;
    if (!enabled || !stage) return;

    const state: TouchTrackState = {
      active: false,
      startX: 0,
      startY: 0,
      startTime: 0,
      axis: null,
      lastDx: 0,
      lastDy: 0,
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isAnimatingRef.current || e.touches.length !== 1) {
        state.active = false;
        return;
      }
      const touch = e.touches[0];
      const vw = window.innerWidth;
      if (
        vw > 0 &&
        (touch.clientX < SWIPE_CONFIG.EDGE_GUARD_PX ||
          touch.clientX > vw - SWIPE_CONFIG.EDGE_GUARD_PX)
      ) {
        state.active = false;
        return;
      }
      state.active = true;
      state.startX = touch.clientX;
      state.startY = touch.clientY;
      state.startTime = Date.now();
      state.axis = null;
      state.lastDx = 0;
      state.lastDy = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!state.active || isAnimatingRef.current) return;
      if (e.touches.length !== 1) {
        const wasHorizontal = state.axis === "horizontal";
        state.active = false;
        if (wasHorizontal) callbacksRef.current.onCommit("cancel");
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

        if (state.axis === "horizontal") {
          callbacksRef.current.onDragStart?.();
          if (trackRef.current) {
            trackRef.current.style.transition = "none";
          }
        }
      }

      if (state.axis === "vertical") {
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const track = trackRef.current;
      if (track) {
        const stageWidth = stage.clientWidth || 360;
        const offset = computeDampedDragX(dx, hasPrev, hasNext, stageWidth + 16);
        track.style.transform = `translate3d(${offset}px, 0, 0)`;
      }
    };

    const onTouchEnd = () => {
      if (!state.active) return;
      const { axis, lastDx, lastDy, startTime } = state;
      state.active = false;

      if (axis !== "horizontal") return;

      const stageWidth = stage.clientWidth || 360;
      const elapsedMs = Math.max(1, Date.now() - startTime);
      const decision = evaluateSwipeGesture({
        dx: lastDx,
        dy: lastDy,
        elapsedMs,
        containerWidth: stageWidth,
        axis,
        hasPrev,
        hasNext,
      });

      callbacksRef.current.onCommit(decision ?? "cancel");
    };

    const onTouchCancel = () => {
      if (!state.active) return;
      const wasHorizontal = state.axis === "horizontal";
      state.active = false;
      if (wasHorizontal) {
        callbacksRef.current.onCommit("cancel");
      }
    };

    stage.addEventListener("touchstart", onTouchStart, { passive: true });
    stage.addEventListener("touchmove", onTouchMove, { passive: false });
    stage.addEventListener("touchend", onTouchEnd, { passive: true });
    stage.addEventListener("touchcancel", onTouchCancel, { passive: true });

    return () => {
      stage.removeEventListener("touchstart", onTouchStart);
      stage.removeEventListener("touchmove", onTouchMove);
      stage.removeEventListener("touchend", onTouchEnd);
      stage.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [enabled, hasPrev, hasNext, stageRef, trackRef, isAnimatingRef]);
}
