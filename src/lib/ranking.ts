import type { CommentEntry, ItemMetrics, PatchItem } from "./schema";

export const LOW_EXPOSURE_THRESHOLD = 35;

export interface RankedPatchItem extends PatchItem {
  effectiveMetrics: ItemMetrics;
  engagementScore: number;
  exposureScore: number;
}

export interface PersistedPatchEngagement {
  metricsDelta: Record<string, ItemMetrics>;
  reactedIds: string[];
  comments: Record<string, CommentEntry[]>;
}

export interface MetricsStore {
  load(patchId: string): PersistedPatchEngagement;
  save(patchId: string, data: PersistedPatchEngagement): void;
}

export function computeEngagementScore(metrics: ItemMetrics): number {
  const viewsScore = Math.log10(Math.max(0, metrics.views) + 1) * 8;
  const commentsScore = Math.log10(Math.max(0, metrics.comments) + 1) * 18;
  const reactionsScore = Math.log10(Math.max(0, metrics.reactions) + 1) * 12;
  return Math.round((viewsScore + commentsScore + reactionsScore) * 100) / 100;
}

export function computeExposureScore(
  baseScore: number,
  metrics: ItemMetrics,
): number {
  const engagement = computeEngagementScore(metrics);
  return Math.round((baseScore + engagement) * 100) / 100;
}

export function mergeMetrics(
  base: ItemMetrics,
  delta?: Partial<ItemMetrics>,
): ItemMetrics {
  return {
    views: Math.max(0, base.views + (delta?.views ?? 0)),
    comments: Math.max(0, base.comments + (delta?.comments ?? 0)),
    reactions: Math.max(0, base.reactions + (delta?.reactions ?? 0)),
  };
}

export function rankPatchItems(
  items: PatchItem[],
  deltas?: Record<string, Partial<ItemMetrics>>,
  mode: "exposure" | "base" = "exposure",
): RankedPatchItem[] {
  return items
    .map((item) => {
      const effectiveMetrics = mergeMetrics(item.metrics, deltas?.[item.id]);
      const engagementScore = computeEngagementScore(effectiveMetrics);
      const exposureScore = computeExposureScore(
        item.baseScore,
        effectiveMetrics,
      );
      return {
        ...item,
        effectiveMetrics,
        engagementScore,
        exposureScore,
      };
    })
    .sort((a, b) => {
      const diff =
        mode === "exposure"
          ? b.exposureScore - a.exposureScore
          : b.baseScore - a.baseScore;
      if (diff !== 0) return diff;
      return b.baseScore - a.baseScore;
    });
}

const EMPTY_ENGAGEMENT: PersistedPatchEngagement = {
  metricsDelta: {},
  reactedIds: [],
  comments: {},
};

export class LocalMetricsStore implements MetricsStore {
  private key(patchId: string): string {
    return `maple-patch-core:metrics:v1:${patchId}`;
  }

  load(patchId: string): PersistedPatchEngagement {
    if (typeof window === "undefined") return EMPTY_ENGAGEMENT;
    try {
      const raw = window.localStorage.getItem(this.key(patchId));
      if (!raw) return EMPTY_ENGAGEMENT;
      const parsed = JSON.parse(raw) as Partial<PersistedPatchEngagement>;
      return {
        metricsDelta: parsed.metricsDelta ?? {},
        reactedIds: Array.isArray(parsed.reactedIds) ? parsed.reactedIds : [],
        comments: parsed.comments ?? {},
      };
    } catch {
      return EMPTY_ENGAGEMENT;
    }
  }

  save(patchId: string, data: PersistedPatchEngagement): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(this.key(patchId), JSON.stringify(data));
    } catch {
      // ignore storage quota errors
    }
  }
}

export const defaultMetricsStore: MetricsStore = new LocalMetricsStore();
