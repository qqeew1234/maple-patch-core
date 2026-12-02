import { z } from "zod";

export const TierSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

export const SentimentSignalSchema = z.enum([
  "praise",
  "controversy",
  "split",
  "neutral",
]);

export const PersonaGroupSchema = z.enum([
  "all",
  "single_world",
  "multi_world_boss",
  "low_spec",
  "mid_spec",
  "high_spec",
  "cosmetic",
  "job_specific",
]);

export const CategorySchema = z.enum([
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
]);

export const ItemMetricsSchema = z.object({
  views: z.number().int().nonnegative(),
  comments: z.number().int().nonnegative(),
  reactions: z.number().int().nonnegative(),
});

export const CommentEntrySchema = z.object({
  id: z.string(),
  author: z.string(),
  body: z.string(),
  createdAt: z.string(),
});

export const PersonaImpactSchema = z.object({
  group: PersonaGroupSchema,
  job: z.string().optional(),
  impact: z.enum(["buff", "nerf", "neutral", "mixed"]),
  reason: z.string(),
});

export const BalanceAnalysisSchema = z.object({
  job: z.string(),
  skill: z.string(),
  theoretical_damage_delta_pct: z.number().nullable(),
  structural_tags: z.array(z.string()),
  verdict: z.string(),
});

export const BmCostBreakdownSchema = z.object({
  item_name: z.string(),
  unit_price: z.number().nonnegative(),
  max_milestone_count: z.number().int().positive(),
  max_milestone_total: z.number().nonnegative(),
  maple_point_allowed: z.boolean(),
  tradable: z.boolean(),
  auction_note: z.string().optional(),
});

export const CosmeticMetaSchema = z.object({
  image_urls: z.array(z.string()),
  dyeable: z.boolean(),
  tradable: z.boolean(),
  shared_scope: z.string().optional(),
});

export const DailyActionSchema = z.object({
  id: z.string(),
  task: z.string(),
  frequency: z.enum(["daily", "weekly", "once"]),
  deadline: z.string().nullable(),
  tip: z.string().optional(),
});

export const DiffEntrySchema = z.object({
  category: z.string(),
  summary: z.string(),
  detail: z.string(),
  severity: z.enum(["critical", "major", "minor"]),
});

export const PatchItemSchema = z.object({
  id: z.string(),
  baseScore: z.number().min(0).max(100).default(50),
  metrics: ItemMetricsSchema.default({ views: 0, comments: 0, reactions: 0 }),
  tier: TierSchema.optional(),
  category: CategorySchema,
  title: z.string(),
  summary: z.string(),
  details: z.array(z.string()),
  sentiment_signal: SentimentSignalSchema.optional(),
  persona_impacts: z.array(PersonaImpactSchema),
  warnings: z.array(z.string()),
  balance_analysis: BalanceAnalysisSchema.optional(),
  bm_cost_breakdown: BmCostBreakdownSchema.optional(),
  cosmetic_meta: CosmeticMetaSchema.optional(),
  diff_from_prev: z.string().nullable(),
  promoted_from_bugfix: z.boolean().optional(),
});

export const PatchSummarySchema = z.object({
  id: z.string(),
  version: z.string(),
  server: z.enum(["live", "test"]),
  title: z.string(),
  publishedAt: z.string(),
  updatedAt: z.string(),
  sourceUrl: z.string(),
  previousVersionId: z.string().nullable(),
  tldr: z.tuple([z.string(), z.string(), z.string()]),
  diff_from_prev: z.array(DiffEntrySchema),
  daily_action_checklist: z.array(DailyActionSchema).optional().default([]),
  items: z.array(PatchItemSchema),
});

export const PatchIndexEntrySchema = z.object({
  id: z.string(),
  version: z.string(),
  server: z.enum(["live", "test"]),
  title: z.string(),
  publishedAt: z.string(),
  updatedAt: z.string(),
  tier0Count: z.number().int().nonnegative().optional(),
  totalItems: z.number().int().nonnegative(),
});

export const PatchIndexSchema = z.array(PatchIndexEntrySchema);

export type Tier = z.infer<typeof TierSchema>;
export type SentimentSignal = z.infer<typeof SentimentSignalSchema>;
export type PersonaGroup = z.infer<typeof PersonaGroupSchema>;
export type Category = z.infer<typeof CategorySchema>;
export type ItemMetrics = z.infer<typeof ItemMetricsSchema>;
export type CommentEntry = z.infer<typeof CommentEntrySchema>;
export type PersonaImpact = z.infer<typeof PersonaImpactSchema>;
export type BalanceAnalysis = z.infer<typeof BalanceAnalysisSchema>;
export type BmCostBreakdown = z.infer<typeof BmCostBreakdownSchema>;
export type CosmeticMeta = z.infer<typeof CosmeticMetaSchema>;
export type DailyAction = z.infer<typeof DailyActionSchema>;
export type DiffEntry = z.infer<typeof DiffEntrySchema>;
export type PatchItem = z.infer<typeof PatchItemSchema>;
export type PatchSummary = z.infer<typeof PatchSummarySchema>;
export type PatchIndexEntry = z.infer<typeof PatchIndexEntrySchema>;
