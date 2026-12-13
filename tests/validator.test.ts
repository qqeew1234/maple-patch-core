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

  it("does not misclassify balance skill-modification items as bugfix_impact", () => {
    const { patch } = validateAndNormalizePatch({
      ...basePatch,
      items: [
        {
          id: "balance-skill-mod",
          baseScore: 70,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["balance"] as const,
          title: "신궁 스킬 수정 사항",
          summary: "스킬 타수 및 최종 데미지 발동 조건이 조정되었습니다.",
          details: ["타수 10회 → 8회 압축"],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
      ],
    });

    const item = patch.items[0];
    expect(item.categories).toEqual(["balance"]);
    expect(item.baseScore).toBe(70);
  });

  it("promotes freezing/crash/deathcount bugfixes and enforces archive cap & economy nerf floor", () => {
    const { patch } = validateAndNormalizePatch({
      ...basePatch,
      items: [
        {
          id: "bugfix-freeze",
          baseScore: 40,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["archive"] as const,
          title: "보스전 클라이언트 프리징 현상 수정",
          summary: "파티원 이탈 시 강제 종료 및 데스카운트 손실 오류 수정",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
        {
          id: "archive-overrated",
          baseScore: 68,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["archive"] as const,
          title: "차원의 도서관 신규 스토리 추가",
          summary: "사도 스토리 열람 기능이 추가되었습니다.",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
        {
          id: "economy-undervalued",
          baseScore: 55,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["meso", "economy"] as const,
          title: "유니온 메소박스 판매 종료",
          summary: "유니온 코인샵 메소박스 판매가 종료되었습니다.",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
      ],
    });

    // Sorted descending by baseScore: economy(78) -> bugfix(75) -> archive(34)
    expect(patch.items.map((i) => i.id)).toEqual([
      "economy-undervalued",
      "bugfix-freeze",
      "archive-overrated",
    ]);
    expect(patch.items[0].baseScore).toBe(78);
    expect(patch.items[0].categories).toEqual(["economy", "meso"]);
    expect(patch.items[1].baseScore).toBe(75);
    expect(patch.items[1].categories).toEqual(["bugfix_impact"]);
    expect(patch.items[2].baseScore).toBe(34);
  });

  it("syncs structured fields to categories, strips archive when mixed, sorts categories, removes redundant BM subtitle, and handles free-model fallbacks", () => {
    const { patch } = validateAndNormalizePatch({
      ...basePatch,
      tldr: ["요약1", "요약2", "요약3", "초과요약"],
      diff_from_prev: [
        {
          categories: ["이벤트", "캐시"],
          summary: "수정 안내",
          detail: "상세 내용",
          severity: "minor" as const,
        },
      ],
      items: [
        {
          id: "dup-item",
          baseScore: "72.4" as unknown as number,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["코디", "기타"] as unknown as readonly ["cosmetic"],
          title: "콜라보 패스",
          subtitle: "49,800원 · 중복 부제",
          summary: "유료 코디 패스",
          details: [],
          persona_impacts: [
            {
              group: "job_specific" as const,
              job: "   ",
              impact: "buff" as const,
              reason: "직업 누락 테스트",
            },
          ],
          warnings: [],
          bm_cost_breakdown: {
            item_name: "콜라보 패스",
            unit_price: 49800,
            max_milestone_count: 1,
            max_milestone_total: 49800,
            maple_point_allowed: false,
            tradable: false,
          },
          cosmetic_meta: {
            image_urls: [],
            dyeable: false,
            tradable: false,
          },
          diff_from_prev: null,
        },
        {
          id: "dup-item",
          baseScore: 52,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["캐시"] as unknown as readonly ["cash"],
          title: "코스모 확성기",
          subtitle: "1,500캐시 · 메포 불가 · 계정당 1회 구매 가능합니다.",
          summary: "확성기",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
      ],
    });

    expect(patch.tldr).toEqual(["요약1", "요약2", "요약3"]);
    expect(patch.diff_from_prev[0].categories).toEqual(["event_routine", "cash"]);

    const first = patch.items[0];
    expect(first.id).toBe("dup-item");
    expect(first.baseScore).toBe(72);
    expect(first.categories).toEqual(["cash", "bm", "cosmetic"]);
    expect(first.subtitle).toBeUndefined();
    expect(first.persona_impacts[0].group).toBe("all");
    expect(first.persona_impacts[0].job).toBeUndefined();

    const second = patch.items[1];
    expect(second.id).toBe("dup-item-2");
    expect(second.subtitle).toBe("1,500캐시 · 메포 불가");
  });

  it("coerces non-string item.diff_from_prev objects/arrays, missing arrays, and Korean impact labels", () => {
    const { patch } = validateAndNormalizePatch({
      ...basePatch,
      diff_from_prev: null,
      items: [
        {
          id: "obj-diff-item",
          baseScore: 60,
          categories: ["cash"],
          title: "코스모 확성기",
          summary: "확성기 변경",
          details: undefined,
          warnings: "메포 불가",
          persona_impacts: [
            {
              group: "all",
              impact: "상향",
              reason: "편의성 개선",
            },
          ],
          diff_from_prev: {
            summary: "전송 범위 축소",
            detail: "옥션 그룹 월드로 제한",
          },
        },
        {
          id: "empty-obj-diff-item",
          baseScore: 50,
          categories: ["event_routine"],
          title: "손자국 메달",
          summary: "이벤트 안내",
          diff_from_prev: {},
        },
        {
          id: "arr-diff-item",
          baseScore: 45,
          categories: ["qol"],
          title: "전투분석",
          summary: "자동 시작",
          diff_from_prev: ["11/24 수정", "12/3 추가"],
        },
      ],
    });

    expect(patch.diff_from_prev).toEqual([]);
    const first = patch.items.find((i) => i.id === "obj-diff-item")!;
    expect(first.diff_from_prev).toBe("전송 범위 축소 (옥션 그룹 월드로 제한)");
    expect(first.details).toEqual([]);
    expect(first.warnings).toEqual(["메포 불가"]);
    expect(first.persona_impacts[0].impact).toBe("buff");

    const second = patch.items.find((i) => i.id === "empty-obj-diff-item")!;
    expect(second.diff_from_prev).toBeNull();
    expect(second.persona_impacts).toEqual([]);

    const third = patch.items.find((i) => i.id === "arr-diff-item")!;
    expect(third.diff_from_prev).toBe("11/24 수정 · 12/3 추가");
  });

  it("infers diff changeType/updatedAt and links matching items when item.diff_from_prev is null", () => {
    const { patch } = validateAndNormalizePatch({
      ...basePatch,
      publishedAt: "2026-11-19",
      diff_from_prev: [
        {
          categories: ["event_routine"],
          summary: "12/3(목) 손자국메달 이벤트 내용 추가됨",
          detail: "경험치 4배 쿠폰 2장 및 영구 훈장 지급",
          severity: "minor" as const,
        },
        {
          categories: ["cash"],
          summary: "11/24(화) 코스모 확성기 월드 범위 수정",
          detail: "동일 옥션 그룹 월드로 전송 범위 축소",
          severity: "major" as const,
        },
      ],
      items: [
        {
          id: "handprint",
          baseScore: 50,
          categories: ["event_routine"] as const,
          title: "손자국 메달 이벤트",
          summary: "이벤트 안내",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
        {
          id: "cosmo",
          baseScore: 55,
          categories: ["cash"] as const,
          title: "코스모 확성기 판매",
          summary: "확성기 안내",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
      ],
    });

    expect(patch.diff_from_prev[0]).toMatchObject({
      changeType: "added",
      updatedAt: "2026-12-03",
    });
    expect(patch.diff_from_prev[1]).toMatchObject({
      changeType: "modified",
      updatedAt: "2026-11-24",
    });

    const handprint = patch.items.find((i) => i.id === "handprint")!;
    expect(handprint.changeType).toBe("added");
    expect(handprint.diff_from_prev).toContain("손자국메달");

    const cosmo = patch.items.find((i) => i.id === "cosmo")!;
    expect(cosmo.changeType).toBe("modified");
    expect(cosmo.diff_from_prev).toContain("코스모 확성기");
  });

  it("sanitizes unsafe LLM item ids and pads diff updatedAt dates", () => {
    const { patch } = validateAndNormalizePatch({
      ...basePatch,
      diff_from_prev: [
        {
          categories: ["qol"],
          summary: "편의성 수정",
          detail: "상세",
          severity: "minor" as const,
          updatedAt: "2026-12-3",
        },
      ],
      items: [
        {
          id: "Bad Item ID/with slash",
          baseScore: 50,
          categories: ["qol"] as const,
          title: "아이템",
          summary: "요약",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
        {
          id: "스킬 변경 안내",
          baseScore: 50,
          categories: ["qol"] as const,
          title: "아이템2",
          summary: "요약2",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
      ],
    });

    expect(patch.items.map((i) => i.id)).toEqual([
      "Bad-Item-ID-with-slash",
      "item",
    ]);
    expect(patch.diff_from_prev[0].updatedAt).toBe("2026-12-03");
  });

  it("promotes drop-rate/probability bugfixes, excludes event-end economyNerf false positives, and stratifies broad vs single-job baseScores", () => {
    const { patch } = validateAndNormalizePatch({
      ...basePatch,
      items: [
        {
          id: "drop-bug",
          baseScore: 55,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["archive"] as const,
          title: "아이템 드롭률 및 크리티컬 확률 적용 오류 수정",
          summary: "특정 상황에서 드롭률이 낮게 적용되던 현상을 수정합니다.",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
        {
          id: "event-end",
          baseScore: 50,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["economy", "event_routine"] as const,
          title: "블루 아카이브 이벤트 기간 종료 안내",
          summary: "판매 기간 종료 및 구매 횟수 제한 안내",
          details: [],
          persona_impacts: [],
          warnings: [],
          diff_from_prev: null,
        },
        {
          id: "broad-nerf",
          baseScore: 76,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["economy", "meso"] as const,
          title: "아즈모스 협곡 및 메이플 주화 삭제",
          summary: "메소 수급처 삭제 및 결정석 개편",
          details: [],
          persona_impacts: [
            {
              group: "multi_world_boss" as const,
              impact: "nerf" as const,
              reason: "주간 수익 감소",
            },
          ],
          warnings: [],
          diff_from_prev: null,
        },
        {
          id: "single-job-fix",
          baseScore: 90,
          metrics: { focusSeconds: 0, focusViews: 0 },
          categories: ["balance"] as const,
          title: "특정 직업 단일 스킬 쿨타임 조정",
          summary: "단일 직업 스킬 수치 조정",
          details: [],
          persona_impacts: [
            {
              group: "job_specific" as const,
              job: "아델",
              impact: "buff" as const,
              reason: "소폭 상향",
            },
          ],
          warnings: [],
          diff_from_prev: null,
        },
      ],
    });

    const dropBug = patch.items.find((i) => i.id === "drop-bug")!;
    expect(dropBug.baseScore).toBeGreaterThanOrEqual(75);
    expect(dropBug.categories).toContain("bugfix_impact");

    const eventEnd = patch.items.find((i) => i.id === "event-end")!;
    expect(eventEnd.baseScore).toBe(50);

    const broadNerf = patch.items.find((i) => i.id === "broad-nerf")!;
    expect(broadNerf.baseScore).toBeGreaterThanOrEqual(86);

    const singleJob = patch.items.find((i) => i.id === "single-job-fix")!;
    expect(singleJob.baseScore).toBeLessThanOrEqual(83);
  });
});
