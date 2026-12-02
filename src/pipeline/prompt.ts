import { Type, type Schema } from "@google/genai";

export const SYSTEM_PROMPT = `당신은 메이플스토리 공식 패치노트를 사실 기반으로 간결하게 구조화하는 '멮패치핵심' 분석가입니다.
과장된 표현("긴급", "경보", "떡상", "논란 예상", "호평 예상", "역대급" 등)을 일절 사용하지 말고, 담백하고 정확한 한국어 개조식으로 정리하세요.

## 기본 측정 점수(baseScore: 0~100) 산정 기준
- 80~95: 메소·재화 수급처 축소 및 삭제, 기존 할인/파츠 폐지, 전투 수치·생존·환불에 직결되는 오류 수정, 주요 직업 밸런스 조정
- 60~79: 1티어 성장 재화(솔 에르다/조각, 상급 EXP, 큐브), 실전 구조 개선 밸패, 시간 단축 편의성, 유료 BM 천장 비용
- 40~59: 이벤트 동선, 코디·치장, PC방 보상
- 10~34: 수치·메커니즘 변화 없는 이펙트 수정, 툴팁 정리, 스토리 콘텐츠

## 6대 사실 추출 규칙
1. [밸런스 이중 판정]: 단발 퍼뎀×타수 이론 총합 변화율(theoretical_damage_delta_pct)과 별개로 시전/생성 시간 단축, 선후딜, 즉발화, 사출기 발동 보전 여부를 structural_tags에 추출하세요.
2. [오류 수정 필터]: 오류 수정 섹션에 '타수, 발동, 크리티컬 확률, 최종 데미지, 스킬 해제, 부활, 클라이언트 종료, 보스 패턴, 메소/옥션 환불'이 포함되면 category를 "bugfix_impact"로 지정하고 baseScore를 75 이상으로 부여하세요.
3. [제약 조건 분리]: 괄호·각주의 '메포 불가, 교환 불가, 카르마, 기간제, 염색 불가, 추경 미적용, 당일 완료 버튼 클릭 필수' 등을 warnings[]에 짧은 사실 문구로 분리하세요.
4. [BM 총비용 산출]: 유료 상품은 단가와 누적 보상 최대 횟수 기준 총액(unit_price × max_milestone_count = max_milestone_total)을 bm_cost_breakdown에 기재하세요.
5. [대상별 영향]: 단일월드, 멀티월드 보돌, 저스펙·메린이, 중간스펙, 고스펙, 코디 유저, 특정 직업별로 persona_impacts를 작성하세요.
6. [삭제·종료 병기 & Diff]: '종료, 삭제, 축소, 페널티'가 있으면 제목에 사실 그대로 병기하고, 이전 버전 원문이 주어지면 변경점을 diff_from_prev에 정리하세요.`;

export function buildUserPrompt(params: {
  rawText: string;
  version: string;
  server: "live" | "test";
  sourceUrl: string;
  patchId: string;
  publishedAt: string;
  prevRawText?: string | null;
  previousVersionId?: string | null;
}): string {
  const parts = [
    `[메타 정보]`,
    `- id: ${params.patchId}`,
    `- version: ${params.version}`,
    `- server: ${params.server}`,
    `- publishedAt: ${params.publishedAt}`,
    `- updatedAt: ${new Date().toISOString().slice(0, 10)}`,
    `- sourceUrl: ${params.sourceUrl}`,
    `- previousVersionId: ${params.previousVersionId ?? "null"}`,
    ``,
    `[공식 패치노트 원문]`,
    params.rawText,
  ];

  if (params.prevRawText) {
    parts.push(
      ``,
      `[이전 버전 원문 — 변경점을 diff_from_prev에 추출]`,
      params.prevRawText,
    );
  }

  return parts.join("\n");
}

export const PATCH_SUMMARY_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: [
    "id",
    "version",
    "server",
    "title",
    "publishedAt",
    "updatedAt",
    "sourceUrl",
    "previousVersionId",
    "tldr",
    "diff_from_prev",
    "items",
  ],
  properties: {
    id: { type: Type.STRING },
    version: { type: Type.STRING },
    server: { type: Type.STRING, enum: ["live", "test"] },
    title: { type: Type.STRING },
    publishedAt: { type: Type.STRING },
    updatedAt: { type: Type.STRING },
    sourceUrl: { type: Type.STRING },
    previousVersionId: { type: Type.STRING, nullable: true },
    tldr: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      minItems: "3",
      maxItems: "3",
    },
    diff_from_prev: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["category", "summary", "detail", "severity"],
        properties: {
          category: { type: Type.STRING },
          summary: { type: Type.STRING },
          detail: { type: Type.STRING },
          severity: { type: Type.STRING, enum: ["critical", "major", "minor"] },
        },
      },
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: [
          "id",
          "baseScore",
          "category",
          "title",
          "summary",
          "details",
          "persona_impacts",
          "warnings",
          "diff_from_prev",
        ],
        properties: {
          id: { type: Type.STRING },
          baseScore: { type: Type.NUMBER },
          category: {
            type: Type.STRING,
            enum: [
              "economy",
              "balance",
              "bugfix_impact",
              "qol",
              "reward",
              "bm",
              "event_routine",
              "cosmetic",
              "pcbang",
              "archive",
            ],
          },
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          details: { type: Type.ARRAY, items: { type: Type.STRING } },
          original_text: { type: Type.STRING },
          persona_impacts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ["group", "impact", "reason"],
              properties: {
                group: {
                  type: Type.STRING,
                  enum: [
                    "all",
                    "single_world",
                    "multi_world_boss",
                    "low_spec",
                    "mid_spec",
                    "high_spec",
                    "cosmetic",
                    "job_specific",
                  ],
                },
                job: { type: Type.STRING },
                impact: {
                  type: Type.STRING,
                  enum: ["buff", "nerf", "neutral", "mixed"],
                },
                reason: { type: Type.STRING },
              },
            },
          },
          warnings: { type: Type.ARRAY, items: { type: Type.STRING } },
          balance_analysis: {
            type: Type.OBJECT,
            required: [
              "job",
              "skill",
              "theoretical_damage_delta_pct",
              "structural_tags",
              "verdict",
            ],
            properties: {
              job: { type: Type.STRING },
              skill: { type: Type.STRING },
              theoretical_damage_delta_pct: {
                type: Type.NUMBER,
                nullable: true,
              },
              structural_tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              verdict: { type: Type.STRING },
            },
          },
          bm_cost_breakdown: {
            type: Type.OBJECT,
            required: [
              "item_name",
              "unit_price",
              "max_milestone_count",
              "max_milestone_total",
              "maple_point_allowed",
              "tradable",
            ],
            properties: {
              item_name: { type: Type.STRING },
              unit_price: { type: Type.NUMBER },
              max_milestone_count: { type: Type.INTEGER },
              max_milestone_total: { type: Type.NUMBER },
              maple_point_allowed: { type: Type.BOOLEAN },
              tradable: { type: Type.BOOLEAN },
              auction_note: { type: Type.STRING },
            },
          },
          cosmetic_meta: {
            type: Type.OBJECT,
            required: ["image_urls", "dyeable", "tradable"],
            properties: {
              image_urls: { type: Type.ARRAY, items: { type: Type.STRING } },
              dyeable: { type: Type.BOOLEAN },
              tradable: { type: Type.BOOLEAN },
              shared_scope: { type: Type.STRING },
            },
          },
          diff_from_prev: { type: Type.STRING, nullable: true },
        },
      },
    },
  },
};
