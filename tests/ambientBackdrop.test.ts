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
  it("creates four low-opacity gradients with coverage across all quadrants", () => {
    const layers = createAmbientGradientLayers(createSeededRandom(42));
    const sameLayers = createAmbientGradientLayers(createSeededRandom(42));

    expect(layers).toEqual(sameLayers);
    expect(layers).toHaveLength(4);
    expect(layers[0].x).toBeLessThan(40);
    expect(layers[1].x).toBeGreaterThan(60);
    expect(layers[2].y).toBeGreaterThan(60);
    expect(layers[3].y).toBeGreaterThan(60);

    for (const layer of layers) {
      expect(layer.x).toBeGreaterThanOrEqual(12);
      expect(layer.x).toBeLessThanOrEqual(92);
      expect(layer.y).toBeGreaterThanOrEqual(12);
      expect(layer.y).toBeLessThanOrEqual(90);
      expect(layer.width).toBeGreaterThanOrEqual(64);
      expect(layer.width).toBeLessThanOrEqual(80);
      expect(layer.height).toBeGreaterThanOrEqual(44);
      expect(layer.height).toBeLessThanOrEqual(60);
      expect(layer.alpha).toBe(0.06);
      expect(layer.stop).toBeGreaterThanOrEqual(62);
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
