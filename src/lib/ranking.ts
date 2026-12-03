import { VIEWERSHIP_CONFIG } from "../algorithms/viewership";
import type { FocusMetrics, PatchItem } from "./schema";

export const MIN_FOCUS_SECONDS = VIEWERSHIP_CONFIG.minFocusSeconds;
export const MAX_FOCUS_SECONDS_PER_SESSION =
  VIEWERSHIP_CONFIG.maxFocusSecondsPerSession;

export interface RankedPatchItem extends PatchItem {
  effectiveMetrics: FocusMetrics;
  focusScore: number;
  exposureScore: number;
}

export function computeFocusScore(metrics: FocusMetrics): number {
  const secScore =
    Math.log10(Math.max(0, metrics.focusSeconds) + 1) *
    VIEWERSHIP_CONFIG.secondsLogWeight;
  const viewScore =
    Math.log10(Math.max(0, metrics.focusViews) + 1) *
    VIEWERSHIP_CONFIG.viewsLogWeight;
  return Math.round((secScore + viewScore) * 100) / 100;
}

export function computeExposureScore(
  baseScore: number,
  metrics: FocusMetrics,
): number {
  const focusScore = computeFocusScore(metrics);
  return Math.round((baseScore + focusScore) * 100) / 100;
}

export function mergeFocusMetrics(
  base: FocusMetrics,
  remote?: Partial<FocusMetrics>,
): FocusMetrics {
  return {
    focusSeconds: Math.max(0, base.focusSeconds + (remote?.focusSeconds ?? 0)),
    focusViews: Math.max(0, base.focusViews + (remote?.focusViews ?? 0)),
  };
}

export function rankPatchItems(
  items: PatchItem[],
  remoteMetrics?: Record<string, Partial<FocusMetrics>>,
): RankedPatchItem[] {
  return items
    .map((item) => {
      const effectiveMetrics = mergeFocusMetrics(
        item.metrics,
        remoteMetrics?.[item.id],
      );
      const focusScore = computeFocusScore(effectiveMetrics);
      const exposureScore = computeExposureScore(
        item.baseScore,
        effectiveMetrics,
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
