import { BUGFIX_PROMOTION } from "../algorithms/patchScoring";
import { PatchSummarySchema, type PatchItem, type PatchSummary } from "@/lib/schema";

export const BUGFIX_PROMOTION_KEYWORDS = BUGFIX_PROMOTION.keywords;

export interface ValidationResult {
  patch: PatchSummary;
  notes: string[];
}

function normalizeWarnings(warnings: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const w of warnings) {
    const trimmed = w.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

function hasBugfixImpactKeyword(item: PatchItem): boolean {
  const haystack = `${item.title} ${item.summary} ${item.details.join(" ")}`;
  return BUGFIX_PROMOTION_KEYWORDS.some((kw) => haystack.includes(kw));
}

export function validateAndNormalizePatch(raw: unknown): ValidationResult {
  const parsed = PatchSummarySchema.parse(raw);
  const notes: string[] = [];

  const normalizedItems = parsed.items.map((item) => {
    const next: PatchItem = {
      ...item,
      warnings: normalizeWarnings(item.warnings),
    };

    // Deterministic BM milestone total cross-check
    if (next.bm_cost_breakdown) {
      const expected =
        next.bm_cost_breakdown.unit_price *
        next.bm_cost_breakdown.max_milestone_count;
      if (
        expected > 0 &&
        next.bm_cost_breakdown.max_milestone_total !== expected
      ) {
        notes.push(
          `[BM 검산 보정] ${next.id}: ${next.bm_cost_breakdown.max_milestone_total} → ${expected}`,
        );
        next.bm_cost_breakdown = {
          ...next.bm_cost_breakdown,
          max_milestone_total: expected,
        };
      }
    }

    // Ensure critical bugfixes are never buried with low baseScore
    if (next.baseScore < BUGFIX_PROMOTION.minBaseScore && hasBugfixImpactKeyword(next)) {
      notes.push(
        `[오류수정 기본점수 보정] ${next.id}: baseScore ${next.baseScore} → ${BUGFIX_PROMOTION.minBaseScore}`,
      );
      next.baseScore = BUGFIX_PROMOTION.minBaseScore;
      next.category = BUGFIX_PROMOTION.targetCategory;
    }

    return next;
  });

  return {
    patch: {
      ...parsed,
      items: normalizedItems,
    },
    notes,
  };
}
