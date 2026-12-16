import { Type, type Schema } from "@google/genai";
import {
  BALANCE_STRUCTURAL_TAG_GUIDE,
  CATEGORY_CLASSIFICATION_RULES,
  EXTRACTION_RULES,
  IMPORTANCE_TIERS,
  SCORING_DIMENSIONS,
} from "../algorithms/patchScoring";
import type { PatchSummary } from "../lib/schema";

const CATEGORY_GUIDE_LINES = CATEGORY_CLASSIFICATION_RULES.map(
  (r) =>
    `- ${r.category} (${r.label}): ${r.criteria} | 공존·구분: ${r.coexistRule}`,
).join("\n");

const SCORING_DIMENSION_LINES = SCORING_DIMENSIONS.map(
  (d) => `- ${d.axis}: ${d.detail}`,
).join("\n");

const IMPORTANCE_TIER_LINES = IMPORTANCE_TIERS.map(
  (t) => `- ${t.range} (${t.label}): ${t.description}`,
).join("\n");

const EXTRACTION_RULE_LINES = EXTRACTION_RULES.map(
  (rule, idx) => `${idx + 1}. ${rule}`,
).join("\n");

const STRUCTURAL_TAG_LINE = BALANCE_STRUCTURAL_TAG_GUIDE.join(", ");

const CATEGORY_ENUM = CATEGORY_CLASSIFICATION_RULES.map((r) => r.category);

export const SYSTEM_PROMPT = `당신은 메이플스토리 공식 패치노트를 사실 기반으로 간결하게 구조화하는 '멮패치핵심' 분석가입니다.
과장된 표현("긴급", "경보", "떡상", "논란 예상", "호평 예상", "역대급" 등)을 일절 사용하지 말고, 담백하고 정확한 한국어 개조식으로 정리하세요.

## 카테고리 분류 기준 (categories — 1개 이상 다중 태그 허용, archive는 단독 사용)
분류를 임의로 묶지 말고, 하나의 항목이 복수 카테고리에 해당하면 해당하는 태그를 모두 categories 배열에 넣으세요.
${CATEGORY_GUIDE_LINES}

## 세부 채점 3축 (점수 인플레이션 방지 · 변별력 기준)
${SCORING_DIMENSION_LINES}

## 기본 측정 점수(baseScore: 0~100) 산정 기준
${IMPORTANCE_TIER_LINES}

## 밸런스 표준 구조 태그 (balance_analysis.structural_tags 권장 어휘)
${STRUCTURAL_TAG_LINE}

## 핵심 사실 추출 및 UI 계약 규칙
${EXTRACTION_RULE_LINES}`;

export const DEFAULT_PREV_DIFF_MAX_CHARS = 24_000;

/**
 * 이전 원문 전체를 그대로 붙이면(20만 자 + 20만 자) 250K TPM 한도를 초과하므로,
 * 추가/삭제된 줄과 주변 문맥(±2줄)만 추출한 컴팩트 Diff를 생성합니다.
 */
export function buildCompactPrevDiff(
  prevRawText: string,
  nextRawText: string,
  maxChars = DEFAULT_PREV_DIFF_MAX_CHARS,
): string {
  const prevLines = prevRawText.replace(/\r\n/g, "\n").split("\n");
  const nextLines = nextRawText.replace(/\r\n/g, "\n").split("\n");

  const prevCounts = new Map<string, number>();
  for (const line of prevLines) {
    const key = line.trim();
    if (!key) continue;
    prevCounts.set(key, (prevCounts.get(key) ?? 0) + 1);
  }

  const nextCounts = new Map<string, number>();
  for (const line of nextLines) {
    const key = line.trim();
    if (!key) continue;
    nextCounts.set(key, (nextCounts.get(key) ?? 0) + 1);
  }

  const collectHunks = (
    lines: string[],
    otherCounts: Map<string, number>,
    prefix: "+" | "-",
  ): string[] => {
    const remaining = new Map(otherCounts);
    const changed = new Array<boolean>(lines.length).fill(false);

    for (let i = 0; i < lines.length; i++) {
      const key = lines[i].trim();
      if (!key) continue;
      const count = remaining.get(key) ?? 0;
      if (count > 0) {
        remaining.set(key, count - 1);
      } else {
        changed[i] = true;
      }
    }

    const included = new Set<number>();
    for (let i = 0; i < lines.length; i++) {
      if (!changed[i]) continue;
      for (
        let ctx = Math.max(0, i - 2);
        ctx <= Math.min(lines.length - 1, i + 2);
        ctx++
      ) {
        included.add(ctx);
      }
    }

    const sortedIdx = [...included].sort((a, b) => a - b);
    const out: string[] = [];
    let prevIdx = -2;
    for (const idx of sortedIdx) {
      if (prevIdx >= 0 && idx > prevIdx + 1) {
        out.push("...");
      }
      const line = lines[idx];
      if (line.trim() || changed[idx]) {
        out.push(`${changed[idx] ? prefix : " "} ${line}`);
      }
      prevIdx = idx;
    }
    return out;
  };

  const addedHunks = collectHunks(nextLines, prevCounts, "+");
  const removedHunks = collectHunks(prevLines, nextCounts, "-");

  if (addedHunks.length === 0 && removedHunks.length === 0) {
    return "";
  }

  const sections: string[] = [];
  if (addedHunks.length > 0) {
    sections.push("[추가·변경된 내용 (+)]", ...addedHunks);
  }
  if (removedHunks.length > 0) {
    if (sections.length > 0) sections.push("");
    sections.push("[이전 원문에서 제거·변경된 내용 (-)]", ...removedHunks);
  }

  const joined = sections.join("\n").trim();
  if (joined.length <= maxChars) return joined;
  return `${joined.slice(0, maxChars)}\n... (이하 Diff 생략: 총 ${joined.length.toLocaleString("en-US")}자 중 ${maxChars.toLocaleString("en-US")}자 표시)`;
}

export function buildUserPrompt(params: {
  rawText: string;
  version: string;
  server: "live" | "test";
  sourceUrl: string;
  patchId: string;
  publishedAt: string;
  updatedAt?: string;
  prevRawText?: string | null;
  previousVersionId?: string | null;
  revisionNotes?: string[];
}): string {
  const parts = [
    `[메타 정보]`,
    `- id: ${params.patchId}`,
    `- version: ${params.version}`,
    `- server: ${params.server}`,
    `- publishedAt: ${params.publishedAt}`,
    `- updatedAt: ${params.updatedAt ?? params.publishedAt}`,
    `- sourceUrl: ${params.sourceUrl}`,
    `- previousVersionId: ${params.previousVersionId ?? "null"}`,
  ];

  const cleanRevisionNotes = (params.revisionNotes ?? [])
    .map((n) => n.trim())
    .filter(Boolean);
  if (cleanRevisionNotes.length > 0) {
    parts.push(
      ``,
      `[공지 내 감지된 사후 수정 안내 — diff_from_prev 및 관련 항목의 item.diff_from_prev에 반영]`,
      ...cleanRevisionNotes.map((note, idx) => `${idx + 1}. ${note}`),
    );
  }

  parts.push(
    ``,
    `[공식 패치노트 원문]`,
    `원문 안의 ## 제목은 각각 별도의 공식 공지 경계입니다. 모든 공지의 항목을 빠짐없이 함께 분석하되, 서로 다른 이벤트·컨텐츠·직업 공지의 내용을 한 항목으로 잘못 합치지 마세요.`,
    params.rawText,
  );

  if (params.prevRawText) {
    const compactDiff = buildCompactPrevDiff(
      params.prevRawText,
      params.rawText,
    );
    if (compactDiff) {
      parts.push(
        ``,
        `[이전 스냅샷 대비 변경된 원문(Diff) — 변경점을 diff_from_prev에 추출]`,
        compactDiff,
      );
    }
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
          changeType: {
            type: Type.STRING,
            enum: ["added", "modified"],
            description: "사후 추가된 항목이면 added, 기존 내용 수정이면 modified",
          },
          updatedAt: {
            type: Type.STRING,
            description: "사후 수정·추가 일자 (YYYY-MM-DD)",
          },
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
          title: {
            type: Type.STRING,
            description: "15~32자 개조식 핵심 주제명 (괄호 세부 목록 금지)",
          },
          subtitle: {
            type: Type.STRING,
            description:
              "bm_cost_breakdown이 없는 캐시/가격 항목의 1줄 개조식 가격·조건 태그(그 외 생략)",
          },
          summary: {
            type: Type.STRING,
            description:
              "1~2문장(120자 이내) 개괄 요약, 개별 항목 나열 금지 (쉼표·슬래시로 3개 이상 나열 금지, 사소한 내역은 '외 자잘한 오류 다수 수정' 등으로 압축)",
          },
          details: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              "유저 체감도가 높은 핵심 항목 최대 5~6개(가장 중요한 핵심 수치·사실 3개를 앞쪽에 배치) 개조식 목록",
          },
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
            description: "cosmetic 카테고리 항목의 염색·거래·공유 정보",
            required: ["image_urls", "dyeable", "tradable"],
            properties: {
              image_urls: { type: Type.ARRAY, items: { type: Type.STRING } },
              dyeable: { type: Type.BOOLEAN },
              tradable: { type: Type.BOOLEAN },
              shared_scope: { type: Type.STRING },
            },
          },
          bundle_max_score: {
            type: Type.NUMBER,
            nullable: true,
            description:
              "여러 잡다한 항목을 묶은 카드일 때 묶음 내 최고 단일 항목의 S~D 티어 점수(0~100, 단일 주제 카드는 null)",
          },
          bundle_count: {
            type: Type.INTEGER,
            nullable: true,
            description:
              "여러 잡다한 항목을 묶은 카드일 때 묶인 개별 항목 수(2 이상 정수, 단일 주제 카드는 null)",
          },
          changeType: {
            type: Type.STRING,
            enum: ["added", "modified"],
            description: "사후 추가·수정된 항목인 경우 added 또는 modified",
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
        required: ["categories", "summary", "detail", "severity", "changeType", "updatedAt"],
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
          changeType: {
            type: ["string", "null"],
            enum: ["added", "modified", null],
            description: "사후 추가된 항목이면 added, 기존 내용 수정이면 modified",
          },
          updatedAt: {
            type: ["string", "null"],
            description: "사후 수정·추가 일자 (YYYY-MM-DD)",
          },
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
          "persona_impacts",
          "warnings",
          "balance_analysis",
          "bm_cost_breakdown",
          "cosmetic_meta",
          "bundle_max_score",
          "bundle_count",
          "changeType",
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
          title: {
            type: "string",
            description: "15~32자 개조식 핵심 주제명 (괄호 세부 목록 금지)",
          },
          subtitle: {
            type: ["string", "null"],
            description:
              "bm_cost_breakdown이 없는 캐시/가격 항목의 1줄 개조식 가격·조건 태그(그 외 null)",
          },
          summary: {
            type: "string",
            description:
              "1~2문장(120자 이내) 개괄 요약, 개별 항목 나열 금지 (쉼표·슬래시로 3개 이상 나열 금지, 사소한 내역은 '외 자잘한 오류 다수 수정' 등으로 압축)",
          },
          details: {
            type: "array",
            items: { type: "string" },
            description:
              "유저 체감도가 높은 핵심 항목 최대 5~6개(가장 중요한 핵심 수치·사실 3개를 앞쪽에 배치) 개조식 목록",
          },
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
            description: "cosmetic 카테고리 항목의 염색·거래·공유 정보",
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
          bundle_max_score: {
            type: ["number", "null"],
            description:
              "여러 잡다한 항목을 묶은 카드일 때 묶음 내 최고 단일 항목의 S~D 티어 점수(0~100, 단일 주제 카드는 null)",
          },
          bundle_count: {
            type: ["integer", "null"],
            description:
              "여러 잡다한 항목을 묶은 카드일 때 묶인 개별 항목 수(2 이상 정수, 단일 주제 카드는 null)",
          },
          changeType: {
            type: ["string", "null"],
            enum: ["added", "modified", null],
            description: "사후 추가·수정된 항목인 경우 added 또는 modified (그 외 null)",
          },
          diff_from_prev: { type: ["string", "null"] },
        },
      },
    },
  },
};

export const REFINEMENT_SYSTEM_PROMPT = `당신은 '멮패치핵심'의 2차 분류·채점·규칙 보정 검수관입니다.
1차 AI가 원문에서 추출한 패치 항목 목록을 전체적으로 검토하여, 원문 사실은 건드리지 않고 각 항목의 카테고리(categories), 기본 중요도(baseScore), 주의 조건(warnings), 사후 수정 연결(changeType, diff_from_prev)만 규칙에 맞게 정밀 보정하세요.

## 카테고리 분류 기준 (12종 — 다중 태그 허용, archive는 단독 사용)
${CATEGORY_GUIDE_LINES}

## 세부 채점 3축 (점수 인플레이션 방지 · 변별력 기준)
${SCORING_DIMENSION_LINES}

## 기본 중요도(baseScore: 0~100) 상대 균형 기준
${IMPORTANCE_TIER_LINES}

## 2차 규칙 보정 지침
1. [S~D 티어 상대 균형]: 전체 항목을 한눈에 비교해 S티어(88~96: 신규 보스, 단일 직업 리마스터·신규 직업, 6차 HEXA/스펙업, 만렙·신규 지역, 전 유저 경제 대격변) > A티어(76~87: 챌린저스 월드, 버닝, 다수 직업 밸패, 대형 편의성) > B티어(58~75: 단일 직업 국소 밸런스 ≤ 75, 유료 BM, 1티어 보상, 소규모 경제, 치명적 버그 수정) > C티어(38~57: 일반 이벤트, 코디, PC방, 일반 오류 묶음) > D티어(10~34: 단순 참고 archive 단독) 간 점수 역전을 바로잡으세요.
2. [묶음 카드 과대평가 방지]: bundle_max_score와 bundle_count가 있는 묶음 카드는 개별 점수를 합산하지 말고 bundle_max_score × 1.1 (최대 1.2배, 상한 96점) 기준으로 유지하세요. 저점수 오류/참고 항목을 많이 묶었다고 S·A티어로 올리지 마세요.
3. [카테고리 정밀화]:
   - 일반 직업 스킬 밸런스 패치에 경미한 이펙트/툴팁 오류 수정이 함께 적혀 있더라도 치명적 전투·생존·크래시·환불 오류가 아니면 "bugfix_impact"를 제거하고 "balance"만 유지하세요.
   - "archive"는 다른 실질 카테고리가 1개라도 있으면 절대 함께 넣지 마세요.
   - hasBalance=true이면 "balance", hasBm=true이면 "cash"·"bm", hasCosmetic=true이면 "cosmetic"이 반드시 포함되어야 합니다.
4. [warnings[] 카드 1줄 계약 정제]: warnings는 카드 하단 1줄 요약(line-clamp-1)에 표시됩니다. 각 항목은 15자 이내 명사형 제약 조건(예: "메포 불가", "교환 불가", "메이플ID당 1회", "~12/17 02:00", "염색 불가")으로 압축하고 가장 치명적인 제약을 맨 앞에 두세요. 제약 조건이 아닌 일반 홍보·타 섹션 안내 문구는 제거하세요.
5. [사후 수정 연결 정합화]: root_diff_from_prev에 해당하는 실제 대상 항목에만 간결한 변경 요약(diff_from_prev)과 changeType("added" 또는 "modified")을 연결하고, 무관한 항목은 둘 다 null로 두세요.
6. [ID 보존]: 입력 items에 존재하는 id만 refinements 배열에 반환하고, 새 항목을 추가하거나 id를 변경하지 마세요.`;

export function buildRefinementUserPrompt(patch: PatchSummary): string {
  const compactPayload = {
    version: patch.version,
    publishedAt: patch.publishedAt,
    updatedAt: patch.updatedAt,
    root_diff_from_prev: patch.diff_from_prev,
    items: patch.items.map((item) => ({
      id: item.id,
      title: item.title,
      subtitle: item.subtitle ?? null,
      summary: item.summary,
      details: item.details.slice(0, 4),
      categories: item.categories,
      bundle_max_score: item.bundle_max_score ?? null,
      bundle_count: item.bundle_count ?? null,
      baseScore: item.baseScore,
      warnings: item.warnings,
      hasBalance: Boolean(item.balance_analysis),
      hasBm: Boolean(item.bm_cost_breakdown),
      hasCosmetic: Boolean(item.cosmetic_meta),
      changeType: item.changeType ?? null,
      diff_from_prev: item.diff_from_prev,
    })),
  };

  return [
    `[1차 추출 결과 — 전체 항목 규칙 검수 및 보정 대상]`,
    JSON.stringify(compactPayload),
  ].join("\n");
}

export const PATCH_REFINEMENT_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["refinements"],
  properties: {
    refinements: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "id",
          "categories",
          "baseScore",
          "bundle_max_score",
          "bundle_count",
          "warnings",
          "changeType",
          "diff_from_prev",
        ],
        properties: {
          id: { type: "string" },
          categories: {
            type: "array",
            items: {
              type: "string",
              enum: CATEGORY_ENUM,
            },
            minItems: 1,
          },
          baseScore: { type: "number" },
          bundle_max_score: { type: ["number", "null"] },
          bundle_count: { type: ["integer", "null"] },
          warnings: {
            type: "array",
            items: { type: "string" },
          },
          changeType: {
            type: ["string", "null"],
            enum: ["added", "modified", null],
          },
          diff_from_prev: { type: ["string", "null"] },
        },
      },
    },
  },
};

export const PATCH_REFINEMENT_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ["refinements"],
  properties: {
    refinements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: [
          "id",
          "categories",
          "baseScore",
          "bundle_max_score",
          "bundle_count",
          "warnings",
          "changeType",
          "diff_from_prev",
        ],
        properties: {
          id: { type: Type.STRING },
          categories: {
            type: Type.ARRAY,
            items: {
              type: Type.STRING,
              enum: CATEGORY_ENUM,
            },
            minItems: "1",
          },
          baseScore: { type: Type.NUMBER },
          bundle_max_score: { type: Type.NUMBER, nullable: true },
          bundle_count: { type: Type.INTEGER, nullable: true },
          warnings: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          changeType: {
            type: Type.STRING,
            enum: ["added", "modified"],
            nullable: true,
          },
          diff_from_prev: { type: Type.STRING, nullable: true },
        },
      },
    },
  },
};
