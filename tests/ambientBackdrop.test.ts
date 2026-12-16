import { describe, expect, it } from "vitest";
import { createAmbientGradientLayers } from "@/scripts/ambientBackdrop";

function createSeededRandom(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 1_664_525 + 1_013_904_223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

describe("ambient backdrop radial gradients", () => {
  it("creates four randomly placed gradients with independent continuous drift", () => {
    const layers = createAmbientGradientLayers(createSeededRandom(42));
    const sameLayers = createAmbientGradientLayers(createSeededRandom(42));

    expect(layers).toEqual(sameLayers);
    expect(layers).toHaveLength(4);

    for (const layer of layers) {
      expect(layer.x).toBeGreaterThanOrEqual(-10);
      expect(layer.x).toBeLessThanOrEqual(110);
      expect(layer.y).toBeGreaterThanOrEqual(-10);
      expect(layer.y).toBeLessThanOrEqual(110);
      expect(layer.width).toBeGreaterThanOrEqual(64);
      expect(layer.width).toBeLessThanOrEqual(82);
      expect(layer.height).toBeGreaterThanOrEqual(44);
      expect(layer.height).toBeLessThanOrEqual(62);
      expect(layer.alpha).toBe(0.06);
      expect(layer.stop).toBeGreaterThanOrEqual(60);
      expect(layer.stop).toBeLessThanOrEqual(65);
      expect(Math.abs(layer.driftX)).toBeGreaterThanOrEqual(100);
      expect(Math.abs(layer.driftX)).toBeLessThanOrEqual(160);
      expect(Math.abs(layer.driftY)).toBeGreaterThanOrEqual(70);
      expect(Math.abs(layer.driftY)).toBeLessThanOrEqual(130);
      expect(layer.duration).toBeGreaterThanOrEqual(24);
      expect(layer.duration).toBeLessThanOrEqual(44);
      expect(layer.delay).toBeLessThanOrEqual(0);
      expect(layer.delay).toBeGreaterThanOrEqual(-44);
    }
  });

  it("uses muted colors and produces a new layout for a new page load", () => {
    const darkLayers = createAmbientGradientLayers(createSeededRandom(7), true);
    const lightLayers = createAmbientGradientLayers(createSeededRandom(7), false);
    const nextLoad = createAmbientGradientLayers(createSeededRandom(8), true);

    expect(darkLayers[0].color).not.toEqual(lightLayers[0].color);
    expect(nextLoad).not.toEqual(darkLayers);
    expect(darkLayers.every((layer) => layer.alpha <= 0.06)).toBe(true);
    expect(lightLayers.every((layer) => layer.alpha <= 0.045)).toBe(true);
  });
});
