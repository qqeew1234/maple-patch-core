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
  it("creates three or four low-opacity gradients with varied positions and sizes", () => {
    const layers = createAmbientGradientLayers(createSeededRandom(42));
    const sameLayers = createAmbientGradientLayers(createSeededRandom(42));

    expect(layers).toEqual(sameLayers);
    expect(layers.length).toBeGreaterThanOrEqual(3);
    expect(layers.length).toBeLessThanOrEqual(4);

    for (const layer of layers) {
      expect(layer.x).toBeGreaterThanOrEqual(-15);
      expect(layer.x).toBeLessThanOrEqual(115);
      expect(layer.y).toBeGreaterThanOrEqual(-15);
      expect(layer.y).toBeLessThanOrEqual(115);
      expect(layer.width).toBeGreaterThanOrEqual(28);
      expect(layer.width).toBeLessThanOrEqual(72);
      expect(layer.height).toBeGreaterThanOrEqual(22);
      expect(layer.height).toBeLessThanOrEqual(56);
      expect(layer.alpha).toBeGreaterThanOrEqual(0.03);
      expect(layer.alpha).toBeLessThanOrEqual(0.06);
      expect(layer.stop).toBeGreaterThanOrEqual(55);
      expect(layer.stop).toBeLessThanOrEqual(65);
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
