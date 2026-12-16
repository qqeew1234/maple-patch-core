import { describe, expect, it } from "vitest";
import {
  AMBIENT_CANVAS_SIZE,
  createAmbientBlobDistribution,
} from "@/scripts/ambientBackdrop";

function createSeededRandom(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 1_664_525 + 1_013_904_223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

describe("ambient backdrop procedural canvas", () => {
  it("uses a small 128x72 source canvas for viewport upscaling", () => {
    expect(AMBIENT_CANVAS_SIZE).toEqual({ width: 128, height: 72 });
  });

  it("creates a repeatable, scattered set of 7–10 low-opacity blobs", () => {
    const blobs = createAmbientBlobDistribution(createSeededRandom(42));
    const sameBlobs = createAmbientBlobDistribution(createSeededRandom(42));

    expect(blobs).toEqual(sameBlobs);
    expect(blobs.length).toBeGreaterThanOrEqual(7);
    expect(blobs.length).toBeLessThanOrEqual(10);

    for (const blob of blobs) {
      expect(blob.x).toBeGreaterThanOrEqual(-32);
      expect(blob.x).toBeLessThanOrEqual(160);
      expect(blob.y).toBeGreaterThanOrEqual(-18);
      expect(blob.y).toBeLessThanOrEqual(90);
      expect(blob.radius).toBeGreaterThanOrEqual(16);
      expect(blob.radius).toBeLessThanOrEqual(48);
      expect(blob.alpha).toBeGreaterThanOrEqual(0.06);
      expect(blob.alpha).toBeLessThanOrEqual(0.15);
    }
  });

  it("changes the blob distribution for a new page-load seed", () => {
    expect(createAmbientBlobDistribution(createSeededRandom(42))).not.toEqual(
      createAmbientBlobDistribution(createSeededRandom(43)),
    );
  });
});
