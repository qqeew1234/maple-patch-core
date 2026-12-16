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
    expect(Math.abs(drift.x)).toBeGreaterThanOrEqual(82);
    expect(Math.abs(drift.x)).toBeLessThanOrEqual(132);
    expect(Math.abs(drift.y)).toBeGreaterThanOrEqual(58);
    expect(Math.abs(drift.y)).toBeLessThanOrEqual(104);
    expect(drift.scale).toBeGreaterThanOrEqual(1.02);
    expect(drift.scale).toBeLessThanOrEqual(1.045);
    expect(drift.duration).toBeGreaterThanOrEqual(48);
    expect(drift.duration).toBeLessThanOrEqual(68);
    expect(drift.delay).toBeLessThanOrEqual(0);
    expect(drift.delay).toBeGreaterThanOrEqual(-68);
  });

  it("produces a different drift path for a new page load", () => {
    expect(createAmbientDrift(createSeededRandom(42))).not.toEqual(
      createAmbientDrift(createSeededRandom(43)),
    );
  });
});
