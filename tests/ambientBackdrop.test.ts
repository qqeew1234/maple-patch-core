import { describe, expect, it } from "vitest";
import {
  AMBIENT_CONFIG,
  accumulateScrollTargetY,
  computeIdleDriftOffset,
  createInitialAmbientState,
  stepAmbientState,
} from "@/scripts/ambientBackdrop";

describe("ambientBackdrop math & state transitions", () => {
  it("accumulates scroll delta at 0.18x and clamps strictly to ±120px", () => {
    expect(accumulateScrollTargetY(0, 100)).toBeCloseTo(-18, 5);
    expect(accumulateScrollTargetY(-18, -50)).toBeCloseTo(-9, 5);
    expect(accumulateScrollTargetY(0, 5000)).toBe(
      -AMBIENT_CONFIG.maxScrollOffsetPx,
    );
    expect(accumulateScrollTargetY(0, -5000)).toBe(
      AMBIENT_CONFIG.maxScrollOffsetPx,
    );
    expect(accumulateScrollTargetY(12, 0)).toBe(12);
    expect(accumulateScrollTargetY(12, Number.NaN)).toBe(12);
  });

  it("bounds idle drift within ±14px X and ±12px Y across full cycles", () => {
    let maxAbsX = 0;
    let maxAbsY = 0;
    for (let t = 0; t <= 30_000; t += 250) {
      const { x, y } = computeIdleDriftOffset(t);
      maxAbsX = Math.max(maxAbsX, Math.abs(x));
      maxAbsY = Math.max(maxAbsY, Math.abs(y));
    }
    expect(maxAbsX).toBeLessThanOrEqual(AMBIENT_CONFIG.driftAmplitudeX + 1e-6);
    expect(maxAbsY).toBeLessThanOrEqual(AMBIENT_CONFIG.driftAmplitudeY + 1e-6);
    expect(maxAbsX).toBeGreaterThan(13);
    expect(maxAbsY).toBeGreaterThan(11);
  });

  it("converges smoothly with 0.06 Lerp and blends idleWeight without jumping", () => {
    const t0 = 10_000;
    let state = {
      ...createInitialAmbientState(t0),
      idleWeight: 0,
      targetY: -40,
      lastScrollAt: t0,
    };

    // Active scrolling (< 2.5s): idleWeight stays 0 and currentY eases toward -40
    const afterOneFrame = stepAmbientState(state, t0 + 16.6667, 16.6667);
    expect(afterOneFrame.idleWeight).toBe(0);
    expect(afterOneFrame.currentY).toBeCloseTo(-40 * 0.06, 2);

    // Run 60 frames (~1s, still < 2.5s)
    state = afterOneFrame;
    for (let i = 1; i < 60; i++) {
      state = stepAmbientState(state, t0 + (i + 1) * 16.6667, 16.6667);
    }
    expect(state.idleWeight).toBe(0);
    expect(state.currentY).toBeLessThan(-35);
    expect(state.currentY).toBeGreaterThan(-40);

    // Cross the 2.5s idle threshold: first idle frame must NOT jump suddenly
    const beforeIdleY = state.currentY;
    const beforeIdleX = state.currentX;
    const firstIdle = stepAmbientState(
      state,
      t0 + AMBIENT_CONFIG.idleDelayMs + 16.6667,
      16.6667,
    );
    expect(firstIdle.idleWeight).toBeGreaterThan(0);
    expect(firstIdle.idleWeight).toBeLessThan(0.05);
    expect(Math.abs(firstIdle.currentY - beforeIdleY)).toBeLessThan(1.5);
    expect(Math.abs(firstIdle.currentX - beforeIdleX)).toBeLessThan(1.5);

    // After sustained idle frames, idleWeight approaches 1
    let idleState = firstIdle;
    for (let i = 0; i < 180; i++) {
      idleState = stepAmbientState(
        idleState,
        t0 + AMBIENT_CONFIG.idleDelayMs + (i + 2) * 16.6667,
        16.6667,
      );
    }
    expect(idleState.idleWeight).toBeGreaterThan(0.95);

    // Resuming scroll blends idleWeight smoothly back down (no jump)
    const resumeTime = t0 + AMBIENT_CONFIG.idleDelayMs + 4000;
    const resumed = stepAmbientState(
      { ...idleState, lastScrollAt: resumeTime },
      resumeTime + 16.6667,
      16.6667,
    );
    expect(resumed.idleWeight).toBeLessThan(idleState.idleWeight);
    expect(resumed.idleWeight).toBeGreaterThan(0.9);
  });
});
