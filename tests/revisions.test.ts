import { describe, expect, it } from "vitest";
import {
  extractLatestRevisionDate,
  extractRevisionDateIso,
  inferRevisionKind,
  resolveItemRevisionMap,
  resolvePatchUpdatedAt,
} from "@/algorithms/revisions";
import { revisionKindLabel, revisionToneClass } from "@/lib/labels";
import type { PatchSummary } from "@/lib/schema";

const SAMPLE_PATCH: PatchSummary = {
  id: "1.2.421-live",
  version: "1.2.421",
  server: "live",
  title: "ver 1.2.421 업데이트",
  publishedAt: "2026-11-19",
  updatedAt: "2026-12-07",
  sourceUrl: "https://maplestory.nexon.com/news/update/816",
  previousVersionId: null,
  tldr: ["요약 1", "요약 2", "요약 3"],
  diff_from_prev: [
    {
      categories: ["event_routine", "reward"],
      summary: "12/3(목) 오전 10시 손자국메달 이벤트 내용 추가됨",
      detail: "경험치 4배 쿠폰 2개·손자국메달(영구, 교환불가)",
      severity: "minor",
    },
    {
      categories: ["cash", "qol"],
      summary: "11/24(화) 코스모 확성기 월드 범위 수정: 전체 월드 → 메이플 옥션 동일 그룹 월드만",
      detail: "동일 그룹 내 월드 간만 메시지 전송 가능",
      severity: "major",
    },
  ],
  items: [
    {
      id: "handprint-medal",
      baseScore: 50,
      metrics: { focusSeconds: 0, focusViews: 0 },
      categories: ["event_routine"],
      title: "손자국 메달 이벤트",
      summary: "지그문트 의뢰 완료 보상",
      details: [],
      persona_impacts: [],
      warnings: [],
      diff_from_prev: null,
    },
    {
      id: "cosmo-megaphone",
      baseScore: 55,
      metrics: { focusSeconds: 0, focusViews: 0 },
      categories: ["cash"],
      title: "코스모 확성기 판매",
      summary: "동일 옥션 그룹 확성기",
      details: [],
      persona_impacts: [],
      warnings: [],
      diff_from_prev: null,
    },
    {
      id: "skill-changes-bowmaster",
      baseScore: 90,
      metrics: { focusSeconds: 0, focusViews: 0 },
      categories: ["balance"],
      title: "보우마스터 스킬 수치 하향",
      summary: "애로우 레인 하향",
      details: [],
      persona_impacts: [],
      warnings: [],
      diff_from_prev: null,
    },
    {
      id: "boss-crystal-limit",
      baseScore: 95,
      metrics: { focusSeconds: 0, focusViews: 0 },
      categories: ["economy", "meso"],
      title: "강렬한 힘의 결정 주간 판매 제한 메이플ID 통합",
      summary: "메이플ID당 90개 제한",
      details: [],
      persona_impacts: [],
      warnings: [],
      diff_from_prev: null,
    },
  ],
};

describe("revisions helper", () => {
  it("extracts Korean, ISO, and fallback-year short dates and selects the latest", () => {
    expect(
      extractRevisionDateIso(
        "12/3(목) 손자국메달 이벤트 내용이 추가되었습니다.(2026년 12월 3일(목) 오전 10시 수정)",
      ),
    ).toBe("2026-12-03");
    expect(
      extractRevisionDateIso("11/24(화) 코스모 확성기 월드 범위 수정", "2026"),
    ).toBe("2026-11-24");
    expect(
      extractLatestRevisionDate([
        "(2026년 11월 24일(화) 오후 12시 45분 수정)",
        "(2026년 12월 3일(목) 오전 10시 수정)",
      ]),
    ).toBe("2026-12-03");
  });

  it("distinguishes added vs modified revisions accurately", () => {
    expect(
      inferRevisionKind("12/3(목) 오전 10시 손자국메달 이벤트 내용 추가됨"),
    ).toBe("added");
    expect(
      inferRevisionKind(
        "11/24(화) 코스모 확성기 월드 범위 수정: 전체 월드 → 옥션 동일 그룹",
      ),
    ).toBe("modified");
    expect(inferRevisionKind("텍스트 무관", "added")).toBe("added");
  });

  it("matches diff_from_prev entries to corresponding items without false positives", () => {
    const map = resolveItemRevisionMap(SAMPLE_PATCH);
    expect(map.get("handprint-medal")).toMatchObject({
      kind: "added",
      dateIso: "2026-12-03",
      dateShort: "12/03",
    });
    expect(map.get("cosmo-megaphone")).toMatchObject({
      kind: "modified",
      dateIso: "2026-11-24",
      dateShort: "11/24",
    });

    // Unrelated items must not be falsely matched
    expect(map.has("skill-changes-bowmaster")).toBe(false);
    expect(map.has("boss-crystal-limit")).toBe(false);

    // Real official latest revision date should override ingest run date
    expect(resolvePatchUpdatedAt(SAMPLE_PATCH)).toBe("2026-12-03");
  });

  it("maps revision kinds to labels and tone classes", () => {
    expect(revisionKindLabel("added")).toBe("추가");
    expect(revisionKindLabel("modified")).toBe("수정");
    expect(revisionToneClass("added")).toContain("emerald");
    expect(revisionToneClass("modified")).toContain("amber");
  });
});
