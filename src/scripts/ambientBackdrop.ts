export const AMBIENT_CONFIG = {
  scrollDeltaFactor: 0.08,
  maxScrollOffsetPx: 60,
  lerpFactor: 0.06,
  idleDelayMs: 2500,
  idleBlendFactor: 0.03,
  driftAmplitudeX: 25,
  driftAmplitudeY: 20,
  driftPeriodXMs: 24_000,
  driftPeriodYMs: 29_000,
} as const;

export interface AmbientState {
  currentX: number;
  currentY: number;
  targetY: number;
  idleWeight: number;
  driftElapsedMs: number;
  lastScrollAt: number;
}

export function createInitialAmbientState(nowMs: number): AmbientState {
  return {
    currentX: 0,
    currentY: 0,
    targetY: 0,
    idleWeight: 1,
    driftElapsedMs: 0,
    lastScrollAt: nowMs - AMBIENT_CONFIG.idleDelayMs,
  };
}

export function accumulateScrollTargetY(
  prevTargetY: number,
  deltaY: number,
): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return prevTargetY;
  const next = prevTargetY - deltaY * AMBIENT_CONFIG.scrollDeltaFactor;
  const max = AMBIENT_CONFIG.maxScrollOffsetPx;
  return Math.max(-max, Math.min(max, next));
}

export function computeIdleDriftOffset(elapsedMs: number): {
  x: number;
  y: number;
} {
  const x =
    Math.sin((elapsedMs / AMBIENT_CONFIG.driftPeriodXMs) * Math.PI * 2) *
    AMBIENT_CONFIG.driftAmplitudeX;
  const y =
    Math.cos((elapsedMs / AMBIENT_CONFIG.driftPeriodYMs) * Math.PI * 2) *
    AMBIENT_CONFIG.driftAmplitudeY;
  return { x, y };
}

export function stepAmbientState(
  state: AmbientState,
  nowMs: number,
  dtMs: number,
): AmbientState {
  const dt = Math.min(Math.max(dtMs, 0), 100);
  const frameRatio = dt / 16.6667;
  const moveAlpha = 1 - Math.pow(1 - AMBIENT_CONFIG.lerpFactor, frameRatio);
  const idleAlpha =
    1 - Math.pow(1 - AMBIENT_CONFIG.idleBlendFactor, frameRatio);

  const isIdle = nowMs - state.lastScrollAt >= AMBIENT_CONFIG.idleDelayMs;
  const idleTarget = isIdle ? 1 : 0;
  const idleWeight =
    state.idleWeight + (idleTarget - state.idleWeight) * idleAlpha;

  const driftElapsedMs = state.driftElapsedMs + dt;
  const drift = computeIdleDriftOffset(driftElapsedMs);

  const goalX = drift.x * idleWeight;
  const goalY = state.targetY + drift.y * idleWeight;

  const currentX = state.currentX + (goalX - state.currentX) * moveAlpha;
  const currentY = state.currentY + (goalY - state.currentY) * moveAlpha;

  return {
    currentX,
    currentY,
    targetY: state.targetY,
    idleWeight,
    driftElapsedMs,
    lastScrollAt: state.lastScrollAt,
  };
}

export function initAmbientBackdrop(): void {
  const backdrop = document.getElementById("ambient-backdrop");
  if (!backdrop) return;

  const reducedMotionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  const lastScrollTopMap = new WeakMap<EventTarget, number>();

  let state = createInitialAmbientState(performance.now());
  let rafId: number | null = null;
  let lastFrameTime = performance.now();
  let lastTransform = "";
  let scrollListening = false;

  function applyTransform(x: number, y: number): void {
    const next = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    if (next === lastTransform) return;
    lastTransform = next;
    backdrop!.style.transform = next;
  }

  function onScroll(e: Event): void {
    const target = e.target;
    let key: EventTarget;
    let scrollTop: number;

    if (
      target === document ||
      target === document.documentElement ||
      target === document.body ||
      target === window ||
      !target
    ) {
      key = document;
      scrollTop = window.scrollY;
    } else if (target instanceof Element) {
      key = target;
      scrollTop = target.scrollTop;
    } else {
      return;
    }

    const prev = lastScrollTopMap.get(key);
    lastScrollTopMap.set(key, scrollTop);
    if (prev === undefined) {
      // 첫 이벤트는 기준점만 시드해 초기 복원 스크롤로 인한 급격한 이동 방지
      if (Math.abs(scrollTop) > 240) return;
      state.targetY = accumulateScrollTargetY(state.targetY, scrollTop);
    } else {
      const delta = scrollTop - prev;
      if (delta === 0) return;
      state.targetY = accumulateScrollTargetY(state.targetY, delta);
    }
    state.lastScrollAt = performance.now();
  }

  function tick(now: number): void {
    const dt = now - lastFrameTime;
    lastFrameTime = now;
    state = stepAmbientState(state, now, dt);
    applyTransform(state.currentX, state.currentY);
    rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop(): void {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function startLoop(): void {
    if (rafId !== null || document.hidden || reducedMotionMq.matches) return;
    lastFrameTime = performance.now();
    rafId = window.requestAnimationFrame(tick);
  }

  function disableAmbient(): void {
    stopLoop();
    if (scrollListening) {
      window.removeEventListener("scroll", onScroll, true);
      scrollListening = false;
    }
    applyTransform(0, 0);
  }

  function enableAmbient(): void {
    if (reducedMotionMq.matches) {
      disableAmbient();
      return;
    }
    if (!scrollListening) {
      window.addEventListener("scroll", onScroll, {
        capture: true,
        passive: true,
      });
      scrollListening = true;
    }
    startLoop();
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      stopLoop();
    } else {
      startLoop();
    }
  });

  if (typeof reducedMotionMq.addEventListener === "function") {
    reducedMotionMq.addEventListener("change", function () {
      if (reducedMotionMq.matches) {
        disableAmbient();
      } else {
        enableAmbient();
      }
    });
  }

  enableAmbient();
}
