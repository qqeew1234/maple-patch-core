import { describe, expect, it } from "vitest";
import { createAmbientRibbonMotions } from "@/scripts/ambientBackdrop";

function createSeededRandom(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 1_664_525 + 1_013_904_223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

describe("diagonal ambient SVG ribbons", () => {
  it("creates four independently timed ribbons on a diagonal path", () => {
    const motions = createAmbientRibbonMotions(createSeededRandom(42));
    const sameMotions = createAmbientRibbonMotions(createSeededRandom(42));

    expect(motions).toEqual(sameMotions);
    expect(motions).toHaveLength(4);

    for (const motion of motions) {
      expect(motion.left).toBeGreaterThanOrEqual(-36);
      expect(motion.left).toBeLessThanOrEqual(-18);
      expect(motion.top).toBeGreaterThanOrEqual(-8);
      expect(motion.top).toBeLessThanOrEqual(24);
      expect(motion.angle).toBeGreaterThanOrEqual(-35);
      expect(motion.angle).toBeLessThanOrEqual(-25);
      expect(motion.startX).toBeLessThanOrEqual(-52);
      expect(motion.startX).toBeGreaterThanOrEqual(-82);
      expect(motion.startY).toBeGreaterThanOrEqual(48);
      expect(motion.startY).toBeLessThanOrEqual(78);
      expect(motion.endX).toBeGreaterThanOrEqual(52);
      expect(motion.endX).toBeLessThanOrEqual(82);
      expect(motion.endY).toBeLessThanOrEqual(-48);
      expect(motion.endY).toBeGreaterThanOrEqual(-78);
      expect(motion.duration).toBeGreaterThanOrEqual(26);
      expect(motion.duration).toBeLessThanOrEqual(50);
      expect(motion.delay).toBeLessThanOrEqual(0);
      expect(motion.delay).toBeGreaterThanOrEqual(-motion.duration);
    }
  });

  it("randomizes each page-load pattern", () => {
    expect(createAmbientRibbonMotions(createSeededRandom(42))).not.toEqual(
      createAmbientRibbonMotions(createSeededRandom(43)),
    );
  });
});
