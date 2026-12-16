import { describe, expect, it } from "vitest";
import { createSilverSweepMotions } from "@/scripts/ambientBackdrop";

function createSeededRandom(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 1_664_525 + 1_013_904_223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

describe("Silver Noir light sweeps", () => {
  it("creates independently phased primary and afterglow sweeps", () => {
    const sweeps = createSilverSweepMotions(createSeededRandom(42));
    const sameSweeps = createSilverSweepMotions(createSeededRandom(42));

    expect(sweeps).toEqual(sameSweeps);
    expect(sweeps).toHaveLength(2);

    for (const sweep of sweeps) {
      expect(sweep.angle).toBeGreaterThanOrEqual(-43);
      expect(sweep.angle).toBeLessThanOrEqual(-34);
      expect(sweep.startX).toBeLessThanOrEqual(-58);
      expect(sweep.startX).toBeGreaterThanOrEqual(-82);
      expect(sweep.startY).toBeGreaterThanOrEqual(46);
      expect(sweep.startY).toBeLessThanOrEqual(68);
      expect(sweep.endX).toBeGreaterThanOrEqual(58);
      expect(sweep.endX).toBeLessThanOrEqual(82);
      expect(sweep.endY).toBeLessThanOrEqual(-46);
      expect(sweep.endY).toBeGreaterThanOrEqual(-68);
      expect(sweep.delay).toBeLessThanOrEqual(-4);
      expect(sweep.delay).toBeGreaterThanOrEqual(-sweep.duration);
    }

    expect(sweeps[0].duration).toBeGreaterThanOrEqual(22);
    expect(sweeps[0].duration).toBeLessThanOrEqual(27);
    expect(sweeps[1].duration).toBeGreaterThanOrEqual(34);
    expect(sweeps[1].duration).toBeLessThanOrEqual(41);
  });

  it("randomizes the initial angles and phase on each page load", () => {
    expect(createSilverSweepMotions(createSeededRandom(42))).not.toEqual(
      createSilverSweepMotions(createSeededRandom(43)),
    );
  });
});
