import { BUGFIX_PROMOTION } from "../algorithms/patchScoring";
import {
  PatchSummarySchema,
  type Category,
  type PatchItem,
  type PatchSummary,
} from "@/lib/schema";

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

function normalizeCategories(categories: Category[]): Category[] {
  const seen = new Set<Category>();
  const result: Category[] = [];
  for (const c of categories) {
    if (!seen.has(c)) {
      seen.add(c);
      result.push(c);
    }
  }
  return result;
}

function normalizeDiffCategories(categories: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const c of categories) {
    const trimmed = c.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result.length > 0 ? result : categories;
}

const BUGFIX_CONTEXT_RE = /오류|현상|수정|해결|버그/;

function isBugfixCandidate(item: PatchItem): boolean {
  if (
    item.categories.includes("archive") ||
    item.categories.includes("bugfix_impact")
  ) {
    return true;
  }
  const haystack = `${item.title} ${item.summary} ${item.details.join(" ")}`;
  return BUGFIX_CONTEXT_RE.test(haystack);
}

function hasBugfixImpactKeyword(item: PatchItem): boolean {
  const haystack = `${item.title} ${item.summary} ${item.details.join(" ")}`;
  return BUGFIX_PROMOTION_KEYWORDS.some((kw) => haystack.includes(kw));
}

const TRAILING_PAREN_RE = /^(.+?)\s*\(([^()]+)\)\s*$/;
const PRICE_SUBTITLE_RE = /원|캐시|메포|천장|누적\s*보상|풀수령/;

function normalizeItemTitle(
  item: PatchItem,
  notes: string[],
): { title: string; subtitle?: string } {
  let title = item.title.trim();
  let subtitle = item.subtitle?.trim() || undefined;

  const match = title.match(TRAILING_PAREN_RE);
  if (match) {
    const cleanTitle = match[1].trim();
    const parenText = match[2].trim();
    if (cleanTitle && parenText) {
      if (PRICE_SUBTITLE_RE.test(parenText)) {
        title = cleanTitle;
        if (!subtitle) {
          subtitle = parenText.replace(/\s*\/\s*/g, " · ");
        }
        notes.push(
          `[제목 가격 부제 분리] ${item.id}: "${item.title}" → "${title}" / "${subtitle}"`,
        );
      } else {
        title = cleanTitle;
        notes.push(
          `[제목 괄호 상세 제거] ${item.id}: "${item.title}" → "${title}"`,
        );
      }
    }
  }

  return subtitle ? { title, subtitle } : { title };
}

export function validateAndNormalizePatch(raw: unknown): ValidationResult {
  const parsed = PatchSummarySchema.parse(raw);
  const notes: string[] = [];

  const normalizedItems = parsed.items.map((item) => {
    const titleFields = normalizeItemTitle(item, notes);
    const next: PatchItem = {
      ...item,
      ...titleFields,
      categories: normalizeCategories(item.categories),
      warnings: normalizeWarnings(item.warnings),
    };
    if (!titleFields.subtitle) {
      delete next.subtitle;
    }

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
    if (
      next.baseScore < BUGFIX_PROMOTION.minBaseScore &&
      isBugfixCandidate(next) &&
      hasBugfixImpactKeyword(next)
    ) {
      notes.push(
        `[오류수정 기본점수 보정] ${next.id}: baseScore ${next.baseScore} → ${BUGFIX_PROMOTION.minBaseScore}`,
      );
      next.baseScore = BUGFIX_PROMOTION.minBaseScore;
      next.categories = normalizeCategories([
        BUGFIX_PROMOTION.targetCategory,
        ...next.categories.filter((c) => c !== "archive"),
      ]);
    }

    return next;
  });

  const normalizedDiffs = parsed.diff_from_prev.map((d) => ({
    ...d,
    categories: normalizeDiffCategories(d.categories),
  }));

  return {
    patch: {
      ...parsed,
      diff_from_prev: normalizedDiffs,
      items: normalizedItems,
    },
    notes,
  };
}
