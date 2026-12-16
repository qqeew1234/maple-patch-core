import { describe, expect, it } from "vitest";
import {
  BALANCE_STRUCTURAL_TAG_GUIDE,
  CATEGORY_CLASSIFICATION_RULES,
  CATEGORY_PRIORITY_ORDER,
  IMPORTANCE_TIERS,
  SCORE_GUARDRAILS,
  SCORING_DIMENSIONS,
  computeBundleBaseScore,
  sortPatchItemsByBaseScore,
} from "@/algorithms/patchScoring";
import { VIEWERSHIP_CONFIG } from "@/algorithms/viewership";
import { CATEGORY_FILTER_ORDER } from "@/lib/labels";
import { SYSTEM_PROMPT } from "@/pipeline/prompt";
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

describe("Algorithm single-source-of-truth configs", () => {
  it("keeps VIEWERSHIP_CONFIG bounds and weights valid", () => {
    expect(VIEWERSHIP_CONFIG.minFocusSeconds).toBeGreaterThan(0);
    expect(VIEWERSHIP_CONFIG.maxFocusSecondsPerSession).toBeGreaterThan(
      VIEWERSHIP_CONFIG.minFocusSeconds,
    );
    expect(VIEWERSHIP_CONFIG.initialGraceMs).toBeGreaterThan(0);
    expect(VIEWERSHIP_CONFIG.coldStartViewsK).toBeGreaterThan(0);
    expect(VIEWERSHIP_CONFIG.relativePopWeight).toBeGreaterThan(0);
    expect(VIEWERSHIP_CONFIG.dwellRatioWeight).toBeGreaterThan(0);
  });

  it("syncs patchScoring rules directly into SYSTEM_PROMPT", () => {
    for (const rule of CATEGORY_CLASSIFICATION_RULES) {
      expect(SYSTEM_PROMPT).toContain(rule.category);
    }
    expect(
      CATEGORY_CLASSIFICATION_RULES.map((r) => r.category),
    ).toEqual(expect.arrayContaining(["economy", "meso", "cash", "bm"]));
    expect(SYSTEM_PROMPT).toContain("다중 태그");
    for (const dim of SCORING_DIMENSIONS) {
      expect(SYSTEM_PROMPT).toContain(dim.axis);
    }
    for (const tier of IMPORTANCE_TIERS) {
      expect(SYSTEM_PROMPT).toContain(tier.range);
      expect(SYSTEM_PROMPT).toContain(tier.label);
    }
    expect(SYSTEM_PROMPT).toContain("bundle_max_score");
    expect(SYSTEM_PROMPT).toContain("bundle_count");
    for (const tag of BALANCE_STRUCTURAL_TAG_GUIDE) {
      expect(SYSTEM_PROMPT).toContain(tag);
    }
  });

  it("aligns CATEGORY_PRIORITY_ORDER 1:1 with site CATEGORY_FILTER_ORDER and defines S~D tiers", () => {
    const uiCategories = CATEGORY_FILTER_ORDER.filter((c) => c.id !== "all").map(
      (c) => c.id,
    );
    expect(CATEGORY_PRIORITY_ORDER).toEqual(uiCategories);
    expect(IMPORTANCE_TIERS.map((t) => t.range)).toEqual([
      "88~96",
      "76~87",
      "58~75",
      "38~57",
      "10~34",
    ]);
    expect(SCORE_GUARDRAILS.singleJobLocalBalanceMaxBaseScore).toBe(75);
    expect(SCORE_GUARDRAILS.bundleMaxScore).toBe(96);
  });

  it("computes bundle card scores via max × multiplier (1.1x~1.2x) clamped at 96", () => {
    expect(computeBundleBaseScore(10, 2)).toBe(11);
    expect(computeBundleBaseScore(10, 30)).toBe(12);
    expect(computeBundleBaseScore(60, 2)).toBe(66);
    expect(computeBundleBaseScore(60, 15)).toBe(72);
    expect(computeBundleBaseScore(90, 10)).toBe(96);
    expect(computeBundleBaseScore(120, 5)).toBe(96);
  });

  it("sorts patch items strictly by baseScore without mutating input", () => {
    const items = [makeItem("mid", 60), makeItem("top", 90), makeItem("low", 30)];
    const sorted = sortPatchItemsByBaseScore(items);

    expect(sorted.map((i) => i.id)).toEqual(["top", "mid", "low"]);
    expect(items.map((i) => i.id)).toEqual(["mid", "top", "low"]);
  });
});
