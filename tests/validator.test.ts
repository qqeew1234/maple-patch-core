import { describe, expect, it } from "vitest";
import { validateAndNormalizePatch } from "@/pipeline/validator";

const basePatch = {
  id: "1.2.999-live",
  version: "1.2.999",
  server: "live" as const,
  title: "테스트 패치",
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  sourceUrl: "https://maplestory.nexon.com/news/update/999",
  previousVersionId: null,
  tldr: ["요약1", "요약2", "요약3"] as [string, string, string],
  diff_from_prev: [],
  items: [
    {
      id: "bm-test",
      baseScore: 70,
      metrics: { views: 0, comments: 0, reactions: 0 },
      category: "bm" as const,
      title: "테스트 컬렉션",
      summary: "누적 보상 테스트",
      details: [],
      persona_impacts: [],
      warnings: [" 메포 불가 ", "메포 불가", "염색 불가"],
      bm_cost_breakdown: {
        item_name: "컬렉션",
        unit_price: 9900,
        max_milestone_count: 15,
        max_milestone_total: 99999,
        maple_point_allowed: false,
        tradable: true,
      },
      diff_from_prev: null,
    },
    {
      id: "bugfix-hidden",
      baseScore: 20,
      metrics: { views: 0, comments: 0, reactions: 0 },
      category: "archive" as const,
      title: "오류 수정",
      summary: "특정 스킬 타수 감소 및 크리티컬 확률 미적용 현상 수정",
      details: [],
      persona_impacts: [],
      warnings: [],
      diff_from_prev: null,
    },
  ],
};

describe("validateAndNormalizePatch", () => {
  it("corrects mismatched BM milestone total, deduplicates warnings, and boosts critical bugfix baseScore", () => {
    const { patch, notes } = validateAndNormalizePatch(basePatch);

    const bm = patch.items.find((i) => i.id === "bm-test")!;
    expect(bm.bm_cost_breakdown?.max_milestone_total).toBe(148500);
    expect(bm.warnings).toEqual(["메포 불가", "염색 불가"]);

    const bugfix = patch.items.find((i) => i.id === "bugfix-hidden")!;
    expect(bugfix.baseScore).toBe(75);
    expect(bugfix.category).toBe("bugfix_impact");

    expect(notes.length).toBe(2);
  });
});
