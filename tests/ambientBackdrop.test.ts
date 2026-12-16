import { describe, expect, it } from "vitest";
import { createAmbientForms, getScrollOffset } from "@/scripts/ambientBackdrop";

function createSeededRandom(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 1_664_525 + 1_013_904_223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

describe("Moon Ash ambient forms", () => {
  it("maps scroll position to a smooth, bounded background offset", () => {
    expect(getScrollOffset(0)).toBe(0);
    expect(getScrollOffset(500)).toBe(60);
    expect(getScrollOffset(-500)).toBe(-60);
    expect(getScrollOffset(10_000)).toBe(180);
    expect(getScrollOffset(-10_000)).toBe(-180);
  });

  it("creates independently positioned, timed, blurred color forms", () => {
    const forms = createAmbientForms(createSeededRandom(42));
    const sameForms = createAmbientForms(createSeededRandom(42));

    expect(forms).toEqual(sameForms);
    expect(forms).toHaveLength(4);

    for (const form of forms) {
      expect(form.x).toBeGreaterThanOrEqual(-48);
      expect(form.x).toBeLessThanOrEqual(12);
      expect(form.y).toBeGreaterThanOrEqual(-18);
      expect(form.y).toBeLessThanOrEqual(108);
      expect(form.width).toBeGreaterThanOrEqual(132);
      expect(form.width).toBeLessThanOrEqual(176);
      expect(form.height).toBeGreaterThanOrEqual(24);
      expect(form.height).toBeLessThanOrEqual(42);
      expect(Math.abs(form.moveX)).toBeGreaterThanOrEqual(28);
      expect(Math.abs(form.moveX)).toBeLessThanOrEqual(58);
      expect(Math.abs(form.moveY)).toBeGreaterThanOrEqual(8);
      expect(Math.abs(form.moveY)).toBeLessThanOrEqual(24);
      expect(form.duration).toBeGreaterThanOrEqual(42);
      expect(form.duration).toBeLessThanOrEqual(86);
      expect(form.delay).toBeLessThanOrEqual(0);
      expect(form.delay).toBeGreaterThanOrEqual(-86);
      expect(form.opacity).toBeGreaterThan(0);
      expect(form.opacity).toBeLessThanOrEqual(0.24);
    }
  });

  it("gives forms theme-aware opacity and randomized paths on each load", () => {
    const darkForms = createAmbientForms(createSeededRandom(42), true);
    const lightForms = createAmbientForms(createSeededRandom(42), false);
    expect(darkForms).not.toEqual(createAmbientForms(createSeededRandom(43)));
    expect(darkForms[0].opacity).toBeGreaterThan(lightForms[0].opacity);
  });
});
