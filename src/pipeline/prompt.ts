import { Type, type Schema } from "@google/genai";
import {
  CATEGORY_CLASSIFICATION_RULES,
  EXTRACTION_RULES,
  IMPORTANCE_TIERS,
} from "../algorithms/patchScoring";

const CATEGORY_GUIDE_LINES = CATEGORY_CLASSIFICATION_RULES.map(
  (r) => `- ${r.category} (${r.label}): ${r.criteria}`,
).join("\n");

const IMPORTANCE_TIER_LINES = IMPORTANCE_TIERS.map(
  (t) => `- ${t.range} (${t.label}): ${t.description}`,
).join("\n");

const EXTRACTION_RULE_LINES = EXTRACTION_RULES.map(
  (rule, idx) => `${idx + 1}. ${rule}`,
).join("\n");

const CATEGORY_ENUM = CATEGORY_CLASSIFICATION_RULES.map((r) => r.category);

export const SYSTEM_PROMPT = `당신은 메이플스토리 공식 패치노트를 사실 기반으로 간결하게 구조화하는 '멮패치핵심' 분석가입니다.
과장된 표현("긴급", "경보", "떡상", "논란 예상", "호평 예상", "역대급" 등)을 일절 사용하지 말고, 담백하고 정확한 한국어 개조식으로 정리하세요.

## 카테고리 분류 기준 (categories — 1개 이상 다중 태그 허용)
분류를 임의로 묶지 말고, 하나의 항목이 복수 카테고리에 해당하면 해당하는 태그를 모두 categories 배열에 넣으세요.
${CATEGORY_GUIDE_LINES}

## 기본 측정 점수(baseScore: 0~100) 산정 기준
${IMPORTANCE_TIER_LINES}

## 핵심 사실 추출 규칙
${EXTRACTION_RULE_LINES}`;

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
        required: ["categories", "summary", "detail", "severity"],
        properties: {
          categories: {
            type: Type.ARRAY,
            items: {
              type: Type.STRING,
              enum: CATEGORY_ENUM,
            },
            minItems: "1",
          },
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
          "categories",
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
          categories: {
            type: Type.ARRAY,
            items: {
              type: Type.STRING,
              enum: CATEGORY_ENUM,
            },
            minItems: "1",
          },
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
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

export const PATCH_SUMMARY_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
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
    id: { type: "string" },
    version: { type: "string" },
    server: { type: "string", enum: ["live", "test"] },
    title: { type: "string" },
    publishedAt: { type: "string" },
    updatedAt: { type: "string" },
    sourceUrl: { type: "string" },
    previousVersionId: { type: ["string", "null"] },
    tldr: {
      type: "array",
      items: { type: "string" },
      minItems: 3,
      maxItems: 3,
    },
    diff_from_prev: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["categories", "summary", "detail", "severity"],
        properties: {
          categories: {
            type: "array",
            items: {
              type: "string",
              enum: CATEGORY_ENUM,
            },
            minItems: 1,
          },
          summary: { type: "string" },
          detail: { type: "string" },
          severity: { type: "string", enum: ["critical", "major", "minor"] },
        },
      },
    },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "id",
          "baseScore",
          "categories",
          "title",
          "subtitle",
          "summary",
          "details",
          "original_text",
          "persona_impacts",
          "warnings",
          "balance_analysis",
          "bm_cost_breakdown",
          "cosmetic_meta",
          "diff_from_prev",
        ],
        properties: {
          id: { type: "string" },
          baseScore: { type: "number" },
          categories: {
            type: "array",
            items: {
              type: "string",
              enum: CATEGORY_ENUM,
            },
            minItems: 1,
          },
          title: { type: "string" },
          subtitle: { type: ["string", "null"] },
          summary: { type: "string" },
          details: { type: "array", items: { type: "string" } },
          original_text: { type: ["string", "null"] },
          persona_impacts: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["group", "job", "impact", "reason"],
              properties: {
                group: {
                  type: "string",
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
                job: { type: ["string", "null"] },
                impact: {
                  type: "string",
                  enum: ["buff", "nerf", "neutral", "mixed"],
                },
                reason: { type: "string" },
              },
            },
          },
          warnings: { type: "array", items: { type: "string" } },
          balance_analysis: {
            anyOf: [
              {
                type: "object",
                additionalProperties: false,
                required: [
                  "job",
                  "skill",
                  "theoretical_damage_delta_pct",
                  "structural_tags",
                  "verdict",
                ],
                properties: {
                  job: { type: "string" },
                  skill: { type: "string" },
                  theoretical_damage_delta_pct: { type: ["number", "null"] },
                  structural_tags: {
                    type: "array",
                    items: { type: "string" },
                  },
                  verdict: { type: "string" },
                },
              },
              { type: "null" },
            ],
          },
          bm_cost_breakdown: {
            anyOf: [
              {
                type: "object",
                additionalProperties: false,
                required: [
                  "item_name",
                  "unit_price",
                  "max_milestone_count",
                  "max_milestone_total",
                  "maple_point_allowed",
                  "tradable",
                  "auction_note",
                ],
                properties: {
                  item_name: { type: "string" },
                  unit_price: { type: "number" },
                  max_milestone_count: { type: "integer" },
                  max_milestone_total: { type: "number" },
                  maple_point_allowed: { type: "boolean" },
                  tradable: { type: "boolean" },
                  auction_note: { type: ["string", "null"] },
                },
              },
              { type: "null" },
            ],
          },
          cosmetic_meta: {
            anyOf: [
              {
                type: "object",
                additionalProperties: false,
                required: [
                  "image_urls",
                  "dyeable",
                  "tradable",
                  "shared_scope",
                ],
                properties: {
                  image_urls: { type: "array", items: { type: "string" } },
                  dyeable: { type: "boolean" },
                  tradable: { type: "boolean" },
                  shared_scope: { type: ["string", "null"] },
                },
              },
              { type: "null" },
            ],
          },
          diff_from_prev: { type: ["string", "null"] },
        },
      },
    },
  },
};
