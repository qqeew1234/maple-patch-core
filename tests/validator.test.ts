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
      metrics: { focusSeconds: 0, focusViews: 0 },
      categories: ["cash", "bm", "cash"] as const,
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
      metrics: { focusSeconds: 0, focusViews: 0 },
      categories: ["archive"] as const,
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
    expect(bm.categories).toEqual(["cash", "bm"]);
    expect(bm.bm_cost_breakdown?.max_milestone_total).toBe(148500);
    expect(bm.warnings).toEqual(["메포 불가", "염색 불가"]);

    const bugfix = patch.items.find((i) => i.id === "bugfix-hidden")!;
    expect(bugfix.baseScore).toBe(75);
    expect(bugfix.categories).toEqual(["bugfix_impact"]);

    expect(notes.length).toBe(2);
  });

  it("strips verbose detail parentheticals from title and moves price parentheticals to subtitle", () => {
    const { patch } = validateAndNormalizePatch({
      ...basePatch,
      items: [
        {
          id: "balance-verbose",
          baseScore: 85,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["balance"] as const,
          title: "보우마스터 스킬 하향 (공격력 -40 · 애로우 레인 -20%)",
          summary: "스킬 하향",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
        {
          id: "bm-price",
          baseScore: 74,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["cash", "bm"] as const,
          title: "블루 아카이브 코디·굿즈 컬렉션 Vol.1 (누적 보상 풀수령 총 247,500원)",
          summary: "누적 보상",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
      ],
    });

    const bal = patch.items.find((i) => i.id === "balance-verbose")!;
    expect(bal.title).toBe("보우마스터 스킬 하향");
    expect(bal.subtitle).toBeUndefined();

    const bm = patch.items.find((i) => i.id === "bm-price")!;
    expect(bm.title).toBe("블루 아카이브 코디·굿즈 컬렉션 Vol.1");
    expect(bm.subtitle).toBe("누적 보상 풀수령 총 247,500원");
  });

  it("does not misclassify non-bugfix event items mentioning meso as bugfix_impact", () => {
    const { patch } = validateAndNormalizePatch({
      ...basePatch,
      items: [
        {
          id: "event-meso",
          baseScore: 50,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["event_routine"] as const,
          title: "출석 체크 이벤트 보상",
          summary: "일일 출석 시 메소 주머니와 코인을 지급합니다.",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
      ],
    });

    const item = patch.items[0];
    expect(item.categories).toEqual(["event_routine"]);
    expect(item.baseScore).toBe(50);
  });
});
