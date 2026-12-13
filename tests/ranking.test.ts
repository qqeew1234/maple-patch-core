import { describe, expect, it } from "vitest";
import {
  computeExposureScore,
  computeFocusScore,
  estimateExpectedDwellSeconds,
  rankPatchItems,
} from "@/algorithms/ranking";
import type { PatchItem } from "@/lib/schema";

const makeItem = (
  id: string,
  baseScore: number,
  overrides?: Partial<PatchItem>,
): PatchItem => ({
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
  ...overrides,
});

describe("Focus-based dynamic exposure ranking algorithm", () => {
  it("orders strictly by baseScore when focus metrics are zero", () => {
    const items = [makeItem("low", 60), makeItem("high", 85)];
    const ranked = rankPatchItems(items);
    expect(ranked[0].id).toBe("high");
    expect(ranked[1].id).toBe("low");
    expect(ranked[0].exposureScore).toBe(85);
  });

  it("defends against cold-start spikes from a single early view", () => {
    const items = [makeItem("low", 65), makeItem("high", 78)];
    const ranked = rankPatchItems(items, {
      low: { focusSeconds: 15, focusViews: 1 },
    });

    expect(ranked[0].id).toBe("high");
    expect(ranked[1].focusScore).toBeLessThan(1);
  });

  it("promotes a hot item with sustained relative views and dwell time without unbounded score inflation", () => {
    const items = [
      makeItem("hot", 72),
      makeItem("steady", 82),
      makeItem("normal", 60),
    ];
    const ranked = rankPatchItems(items, {
      hot: { focusSeconds: 2500 * 35, focusViews: 2500 },
      steady: { focusSeconds: 300 * 10, focusViews: 300 },
      normal: { focusSeconds: 200 * 8, focusViews: 200 },
    });

    expect(ranked[0].id).toBe("hot");
    expect(ranked[0].focusScore).toBeLessThanOrEqual(22.2);
    expect(
      computeExposureScore(72, { focusSeconds: 2500 * 35, focusViews: 2500 }),
    ).toBeLessThanOrEqual(94.2);
  });

  it("preserves relative ranking order when all traffic scales 10x uniformly", () => {
    const items = [
      makeItem("a", 88, { summary: "결정석 개편".repeat(20) }),
      makeItem("b", 72, { summary: "시너지 삭제 밸패".repeat(20) }),
      makeItem("c", 65, { summary: "코디 컬렉션".repeat(40) }),
      makeItem("d", 55, { summary: "PC방 보상".repeat(15) }),
    ];
    const baseMetrics = {
      a: { focusSeconds: 1200 * 12, focusViews: 1200 },
      b: { focusSeconds: 2500 * 35, focusViews: 2500 },
      c: { focusSeconds: 1500 * 45, focusViews: 1500 },
      d: { focusSeconds: 300 * 10, focusViews: 300 },
    };
    const scaledMetrics = Object.fromEntries(
      Object.entries(baseMetrics).map(([k, v]) => [
        k,
        { focusSeconds: v.focusSeconds * 10, focusViews: v.focusViews * 10 },
      ]),
    );

    const order1x = rankPatchItems(items, baseMetrics).map((i) => i.id);
    const order10x = rankPatchItems(items, scaledMetrics).map((i) => i.id);
    expect(order10x).toEqual(order1x);
  });

  it("normalizes dwell time against card text length to curb long-card bias", () => {
    const shortCard = makeItem("short", 70, { summary: "가".repeat(100) });
    const longCard = makeItem("long", 70, { summary: "가".repeat(500) });
    const shortExpected = estimateExpectedDwellSeconds(shortCard);
    const longExpected = estimateExpectedDwellSeconds(longCard);
    expect(longExpected).toBeGreaterThan(shortExpected);

    const shortScore = computeFocusScore(
      { focusSeconds: 200 * shortExpected, focusViews: 200 },
      { medianViews: 200, expectedDwellSeconds: shortExpected },
    );
    const longScore = computeFocusScore(
      { focusSeconds: 200 * longExpected, focusViews: 200 },
      { medianViews: 200, expectedDwellSeconds: longExpected },
    );
    expect(Math.abs(shortScore - longScore)).toBeLessThanOrEqual(0.05);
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
