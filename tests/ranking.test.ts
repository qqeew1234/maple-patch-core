import { describe, expect, it } from "vitest";
import { computeExposureScore, rankPatchItems } from "@/lib/ranking";
import type { PatchItem } from "@/lib/schema";

const makeItem = (id: string, baseScore: number): PatchItem => ({
  id,
  baseScore,
  metrics: { views: 0, comments: 0, reactions: 0 },
  category: "economy",
  title: id,
  summary: id,
  details: [],
  persona_impacts: [],
  warnings: [],
  diff_from_prev: null,
});

describe("Dynamic exposure ranking algorithm", () => {
  it("orders strictly by baseScore when engagement metrics are zero", () => {
    const items = [makeItem("low", 60), makeItem("high", 85)];
    const ranked = rankPatchItems(items);
    expect(ranked[0].id).toBe("high");
    expect(ranked[1].id).toBe("low");
    expect(ranked[0].exposureScore).toBe(85);
  });

  it("promotes a lower-baseScore item when views, reactions, and comments grow", () => {
    const items = [makeItem("low", 60), makeItem("high", 85)];
    const ranked = rankPatchItems(items, {
      low: { views: 120, comments: 15, reactions: 25 },
    });

    expect(ranked[0].id).toBe("low");
    expect(ranked[0].exposureScore).toBeGreaterThan(ranked[1].exposureScore);
    expect(
      computeExposureScore(60, { views: 120, comments: 15, reactions: 25 }),
    ).toBeGreaterThan(85);
  });
});
