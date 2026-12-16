import { describe, expect, it } from "vitest";
import {
  BALANCE_STRUCTURAL_TAG_GUIDE,
  BOUNDARY_ANCHORS,
  CATEGORY_CLASSIFICATION_RULES,
  CATEGORY_PRIORITY_ORDER,
  IMPORTANCE_TIERS,
  SCORE_GUARDRAILS,
  SCORING_AXES,
  sortPatchItemsByBaseScore,
} from "@/algorithms/patchScoring";
import { CATEGORY_FILTER_ORDER } from "@/lib/labels";
import { REFINEMENT_SYSTEM_PROMPT, SYSTEM_PROMPT } from "@/pipeline/prompt";
import type { PatchItem } from "@/lib/schema";

const makeItem = (id: string, baseScore: number): PatchItem => ({
  id,
  baseScore,
  categories: ["economy"],
  title: id,
  summary: id,
  details: [],
  persona_impacts: [],
  warnings: [],
  diff_from_prev: null,
});

describe("Algorithm single-source-of-truth configs", () => {
  it("syncs patchScoring rules, 3-axis rubric, and boundary anchors into SYSTEM_PROMPT", () => {
    for (const rule of CATEGORY_CLASSIFICATION_RULES) {
      expect(SYSTEM_PROMPT).toContain(rule.category);
    }
    expect(
      CATEGORY_CLASSIFICATION_RULES.map((r) => r.category),
    ).toEqual(expect.arrayContaining(["economy", "meso", "cash", "bm"]));
    expect(SYSTEM_PROMPT).toContain("다중 태그");
    for (const tier of IMPORTANCE_TIERS) {
      expect(SYSTEM_PROMPT).toContain(tier.range);
      expect(SYSTEM_PROMPT).toContain(tier.label);
    }
    for (const axis of SCORING_AXES) {
      expect(SYSTEM_PROMPT).toContain(axis.tierBand);
      expect(SYSTEM_PROMPT).toContain(axis.criteria);
    }
    for (const anchor of BOUNDARY_ANCHORS) {
      expect(SYSTEM_PROMPT).toContain(anchor);
    }
    for (const tag of BALANCE_STRUCTURAL_TAG_GUIDE) {
      expect(SYSTEM_PROMPT).toContain(tag);
    }
    expect(SYSTEM_PROMPT).toContain("묶음 내 가장 중요한 단일 항목");
    expect(SYSTEM_PROMPT).not.toContain("bundle_max_score");
    expect(SYSTEM_PROMPT).not.toContain("bundle_count");
  });

  it("includes bundle anti-inflation and Pass 2 forced ranking rules in REFINEMENT_SYSTEM_PROMPT", () => {
    expect(REFINEMENT_SYSTEM_PROMPT).toContain("묶음 카드 점수 상승 방지 원칙");
    expect(REFINEMENT_SYSTEM_PROMPT).toContain("동점 해소");
    expect(REFINEMENT_SYSTEM_PROMPT).toContain("계층 역전 교정");
    expect(REFINEMENT_SYSTEM_PROMPT).not.toContain("bundle_max_score");
    expect(REFINEMENT_SYSTEM_PROMPT).not.toContain("bundle_count");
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
    expect(SCORE_GUARDRAILS).toEqual({ minScore: 0, maxScore: 100 });
  });

  it("sorts patch items strictly by baseScore without mutating input", () => {
    const items = [makeItem("mid", 60), makeItem("top", 90), makeItem("low", 30)];
    const sorted = sortPatchItemsByBaseScore(items);

    expect(sorted.map((i) => i.id)).toEqual(["top", "mid", "low"]);
    expect(items.map((i) => i.id)).toEqual(["mid", "top", "low"]);
  });
});
