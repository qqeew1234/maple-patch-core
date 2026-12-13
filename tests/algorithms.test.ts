import { describe, expect, it } from "vitest";
import {
  BALANCE_STRUCTURAL_TAG_GUIDE,
  BUGFIX_PROMOTION,
  CATEGORY_CLASSIFICATION_RULES,
  CATEGORY_PRIORITY_ORDER,
  IMPORTANCE_TIERS,
  SCORE_GUARDRAILS,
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
    for (const tier of IMPORTANCE_TIERS) {
      expect(SYSTEM_PROMPT).toContain(tier.range);
    }
    expect(SYSTEM_PROMPT).toContain(String(BUGFIX_PROMOTION.minBaseScore));
    for (const kw of BUGFIX_PROMOTION.keywords) {
      expect(SYSTEM_PROMPT).toContain(kw);
    }
    for (const tag of BALANCE_STRUCTURAL_TAG_GUIDE) {
      expect(SYSTEM_PROMPT).toContain(tag);
    }
  });

  it("aligns CATEGORY_PRIORITY_ORDER 1:1 with site CATEGORY_FILTER_ORDER and has gapless score tiers", () => {
    const uiCategories = CATEGORY_FILTER_ORDER.filter((c) => c.id !== "all").map(
      (c) => c.id,
    );
    expect(CATEGORY_PRIORITY_ORDER).toEqual(uiCategories);
    expect(IMPORTANCE_TIERS.map((t) => t.range)).toEqual([
      "80~95",
      "60~79",
      "35~59",
      "10~34",
    ]);
    expect(SCORE_GUARDRAILS.archiveMaxBaseScore).toBe(34);
    expect(SCORE_GUARDRAILS.economyNerfMinBaseScore).toBeGreaterThanOrEqual(75);
  });

  it("sorts patch items strictly by baseScore without mutating input", () => {
    const items = [makeItem("mid", 60), makeItem("top", 90), makeItem("low", 30)];
    const sorted = sortPatchItemsByBaseScore(items);

    expect(sorted.map((i) => i.id)).toEqual(["top", "mid", "low"]);
    expect(items.map((i) => i.id)).toEqual(["mid", "top", "low"]);
  });
});
