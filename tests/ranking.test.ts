import { describe, expect, it } from "vitest";
import { computeExposureScore, rankPatchItems } from "@/algorithms/ranking";
import type { PatchItem } from "@/lib/schema";

const makeItem = (id: string, baseScore: number): PatchItem => ({
  id,
  baseScore,
  metrics: { focusSeconds: 0, focusViews: 0 },
  categories: ["economy"],
  title: id,
  summary: id,
  details: [],
  persona_impacts: [],
  warnings: [],
  diff_from_prev: null,
});

describe("Focus-based dynamic exposure ranking algorithm", () => {
  it("orders strictly by baseScore when focus metrics are zero", () => {
    const items = [makeItem("low", 60), makeItem("high", 85)];
    const ranked = rankPatchItems(items);
    expect(ranked[0].id).toBe("high");
    expect(ranked[1].id).toBe("low");
    expect(ranked[0].exposureScore).toBe(85);
  });

  it("promotes a lower-baseScore item when global focus seconds and views grow", () => {
    const items = [makeItem("low", 60), makeItem("high", 85)];
    const ranked = rankPatchItems(items, {
      low: { focusSeconds: 1800, focusViews: 45 },
    });

    expect(ranked[0].id).toBe("low");
    expect(ranked[0].exposureScore).toBeGreaterThan(ranked[1].exposureScore);
    expect(
      computeExposureScore(60, { focusSeconds: 1800, focusViews: 45 }),
    ).toBeGreaterThan(85);
  });

  it("handles NaN/negative remote metrics safely and breaks exposure ties by baseScore", () => {
    const items = [makeItem("a", 70), makeItem("b", 80)];
    const ranked = rankPatchItems(items, {
      a: { focusSeconds: Number.NaN, focusViews: -10 },
      b: { focusSeconds: Number.POSITIVE_INFINITY, focusViews: 0 },
    });

    expect(Number.isFinite(ranked[0].exposureScore)).toBe(true);
    expect(Number.isFinite(ranked[1].exposureScore)).toBe(true);
    expect(ranked[0].id).toBe("b");
    expect(ranked[0].exposureScore).toBe(80);
    expect(ranked[1].exposureScore).toBe(70);
  });
});
