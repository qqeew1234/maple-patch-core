import { describe, expect, it } from "vitest";
import { createAmbientDrift, getScrollOffset } from "@/scripts/ambientBackdrop";

function createSeededRandom(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 1_664_525 + 1_013_904_223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

describe("Moon Ash ambient drift", () => {
  it("maps scroll position to a smooth, bounded background offset", () => {
    expect(getScrollOffset(0)).toBe(0);
    expect(getScrollOffset(500)).toBe(60);
    expect(getScrollOffset(-500)).toBe(-60);
    expect(getScrollOffset(10_000)).toBe(180);
    expect(getScrollOffset(-10_000)).toBe(-180);
  });

  it("creates a repeatable signed drift within the intended ranges", () => {
    const drift = createAmbientDrift(createSeededRandom(42));
    const sameDrift = createAmbientDrift(createSeededRandom(42));

    expect(drift).toEqual(sameDrift);
    expect(Math.abs(drift.x)).toBeGreaterThanOrEqual(60);
    expect(Math.abs(drift.x)).toBeLessThanOrEqual(110);
    expect(Math.abs(drift.y)).toBeGreaterThanOrEqual(45);
    expect(Math.abs(drift.y)).toBeLessThanOrEqual(95);
    expect(drift.scale).toBeGreaterThanOrEqual(1.02);
    expect(drift.scale).toBeLessThanOrEqual(1.06);
    expect(drift.duration).toBeGreaterThanOrEqual(36);
    expect(drift.duration).toBeLessThanOrEqual(54);
    expect(drift.delay).toBeLessThanOrEqual(0);
    expect(drift.delay).toBeGreaterThanOrEqual(-54);
  });

  it("produces a different drift path for a new page load", () => {
    expect(createAmbientDrift(createSeededRandom(42))).not.toEqual(
      createAmbientDrift(createSeededRandom(43)),
    );
  });
});
