import { VIEWERSHIP_CONFIG } from "./viewership";
import type { FocusMetrics, PatchItem } from "../lib/schema";

export const MIN_FOCUS_SECONDS = VIEWERSHIP_CONFIG.minFocusSeconds;
export const MAX_FOCUS_SECONDS_PER_SESSION =
  VIEWERSHIP_CONFIG.maxFocusSecondsPerSession;

export interface RankedPatchItem extends PatchItem {
  effectiveMetrics: FocusMetrics;
  focusScore: number;
  exposureScore: number;
}

export interface FocusScoreContext {
  /** 패치 전체 항목의 조회수 중앙값 (생략 시 medianViewsFloor 사용) */
  medianViews?: number;
  /** 카드 분량 기반 기대 체류시간(초) */
  expectedDwellSeconds?: number;
}

function safeNonNegative(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, value)
    : 0;
}

/**
 * 한국어 스캔 읽기 속도(약 25자/초) 기준으로 카드 분량별 기대 체류시간(초)을 추정합니다.
 * 장문 카드가 단순히 텍스트가 길다는 이유로 체류 점수를 독식하는 편향을 완화합니다.
 */
export function estimateExpectedDwellSeconds(
  item?: Pick<PatchItem, "title" | "summary" | "details">,
): number {
  if (!item) return 15;
  const charCount =
    item.title.length +
    item.summary.length +
    item.details.reduce((acc, line) => acc + line.length, 0);
  const raw =
    VIEWERSHIP_CONFIG.expectedDwellBaseSec +
    charCount / VIEWERSHIP_CONFIG.expectedDwellCharsPerSec;
  return Math.max(
    VIEWERSHIP_CONFIG.expectedDwellMinSec,
    Math.min(VIEWERSHIP_CONFIG.expectedDwellMaxSec, raw),
  );
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * 베이지안 콜드스타트 감쇠 + 패치 상대 조회 인기도 + 분량 보정 체류 비율 기반 포커스 점수.
 * 트래픽 규모와 무관하게 [0, ~22.2] 범위로 수렴해 baseScore 변별력을 보존합니다.
 */
export function computeFocusScore(
  metrics: FocusMetrics,
  context?: FocusScoreContext,
): number {
  const views = safeNonNegative(metrics.focusViews);
  const seconds = safeNonNegative(metrics.focusSeconds);
  if (views <= 0) return 0;

  const conf = views / (views + VIEWERSHIP_CONFIG.coldStartViewsK);

  const baselineViews = Math.max(
    safeNonNegative(context?.medianViews),
    VIEWERSHIP_CONFIG.medianViewsFloor,
  );
  const relPop = Math.min(
    VIEWERSHIP_CONFIG.relativePopCap,
    Math.log2(1 + views / baselineViews),
  );

  const expectedDwell = Math.max(
    VIEWERSHIP_CONFIG.expectedDwellMinSec,
    safeNonNegative(context?.expectedDwellSeconds) || 15,
  );
  const smoothDwell =
    (seconds + VIEWERSHIP_CONFIG.dwellSmoothingM * expectedDwell) /
    (views + VIEWERSHIP_CONFIG.dwellSmoothingM);
  const dwellRatio = Math.min(
    VIEWERSHIP_CONFIG.dwellRatioCap,
    smoothDwell / expectedDwell,
  );

  const score =
    conf *
    (VIEWERSHIP_CONFIG.relativePopWeight * relPop +
      VIEWERSHIP_CONFIG.dwellRatioWeight * dwellRatio);

  return Math.round(score * 100) / 100;
}

export function computeExposureScore(
  baseScore: number,
  metrics: FocusMetrics,
  context?: FocusScoreContext,
): number {
  const focusScore = computeFocusScore(metrics, context);
  return Math.round((baseScore + focusScore) * 100) / 100;
}

export function mergeFocusMetrics(
  base: FocusMetrics,
  remote?: Partial<FocusMetrics>,
): FocusMetrics {
  return {
    focusSeconds:
      safeNonNegative(base.focusSeconds) + safeNonNegative(remote?.focusSeconds),
    focusViews:
      safeNonNegative(base.focusViews) + safeNonNegative(remote?.focusViews),
  };
}

export function rankPatchItems(
  items: PatchItem[],
  remoteMetrics?: Record<string, Partial<FocusMetrics>>,
): RankedPatchItem[] {
  const merged = items.map((item) => ({
    item,
    effectiveMetrics: mergeFocusMetrics(item.metrics, remoteMetrics?.[item.id]),
  }));

  const positiveViews = merged
    .map((m) => m.effectiveMetrics.focusViews)
    .filter((v) => v > 0);
  const medianViews = computeMedian(positiveViews);

  return merged
    .map(({ item, effectiveMetrics }) => {
      const context: FocusScoreContext = {
        medianViews,
        expectedDwellSeconds: estimateExpectedDwellSeconds(item),
      };
      const focusScore = computeFocusScore(effectiveMetrics, context);
      const exposureScore = computeExposureScore(
        item.baseScore,
        effectiveMetrics,
        context,
      );
      return {
        ...item,
        effectiveMetrics,
        focusScore,
        exposureScore,
      };
    })
    .sort((a, b) => {
      const diff = b.exposureScore - a.exposureScore;
      if (diff !== 0) return diff;
      return b.baseScore - a.baseScore;
    });
}
