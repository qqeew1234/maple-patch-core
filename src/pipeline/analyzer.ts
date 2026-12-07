import { GoogleGenAI } from "@google/genai";
import {
  PATCH_REFINEMENT_JSON_SCHEMA,
  PATCH_SUMMARY_JSON_SCHEMA,
  PATCH_SUMMARY_RESPONSE_SCHEMA,
  REFINEMENT_SYSTEM_PROMPT,
  SYSTEM_PROMPT,
  buildRefinementUserPrompt,
  buildUserPrompt,
} from "./prompt";
import { validateAndNormalizePatch, type ValidationResult } from "./validator";
import type { PatchSummary } from "@/lib/schema";

export type LlmProvider = "openrouter" | "gemini";

export const DEFAULT_LLM_PROVIDER: LlmProvider = "openrouter";
export const GEMINI_ANALYZER_DISABLED = true;

export const OPENROUTER_API_URL =
  "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_OPENROUTER_MODEL = "openrouter/free";
export const DEFAULT_OPENROUTER_MAX_ATTEMPTS = 4;
export const DEFAULT_OPENROUTER_RETRY_DELAY_MS = 1_500;
export const DEFAULT_OPENROUTER_REQUEST_TIMEOUT_MS = 120_000;
export const DEFAULT_OPENROUTER_REFINEMENT_MAX_ATTEMPTS = 2;
export const DEFAULT_OPENROUTER_REFINEMENT_TIMEOUT_MS = 60_000;

export const DEFAULT_MAIN_MODEL = "gemini-3.8-flash";
export const DEFAULT_LITE_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_SHORT_NOTICE_MAX_CHARS = 12_000;

export type ModelSelectionTier = "main" | "lite" | "override" | "free-auto";

export interface ModelSelectionResult {
  model: string;
  tier: ModelSelectionTier;
  reason: string;
  charCount: number;
  threshold: number;
}

export interface LlmUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

export interface LlmRefinementMeta {
  enabled: boolean;
  applied: boolean;
  requestedModel: string;
  modelVersion: string | null;
  upstreamProvider?: string | null;
  cost?: number | null;
  refinedItemCount: number;
  fallbackReason?: string;
  usage: LlmUsageMetadata;
}

export interface LlmExecutionMeta {
  provider?: LlmProvider;
  requestedModel: string;
  modelVersion: string | null;
  upstreamProvider?: string | null;
  cost?: number | null;
  tier: ModelSelectionTier;
  routingReason: string;
  charCount: number;
  threshold: number;
  usage: LlmUsageMetadata;
  refinement?: LlmRefinementMeta;
}

export interface AnalyzePatchResult extends ValidationResult {
  llm: LlmExecutionMeta;
}

export interface SelectGeminiModelOptions {
  rawText: string;
  prevRawText?: string | null;
  modelOverride?: string;
  mainModel?: string;
  liteModel?: string;
  shortNoticeMaxChars?: number;
  env?: Record<string, string | undefined>;
}

export function selectGeminiModel(
  options: SelectGeminiModelOptions,
): ModelSelectionResult {
  const env = options.env ?? process.env;
  const mainModel =
    (options.mainModel ?? env.GEMINI_MODEL ?? DEFAULT_MAIN_MODEL).trim() ||
    DEFAULT_MAIN_MODEL;
  const liteModel =
    (options.liteModel ?? env.GEMINI_LITE_MODEL ?? DEFAULT_LITE_MODEL).trim() ||
    DEFAULT_LITE_MODEL;

  const envThresholdRaw = env.GEMINI_SHORT_NOTICE_MAX_CHARS;
  const parsedThreshold =
    options.shortNoticeMaxChars ??
    (envThresholdRaw !== undefined && envThresholdRaw.trim() !== ""
      ? Number(envThresholdRaw)
      : NaN);
  const threshold =
    Number.isFinite(parsedThreshold) && parsedThreshold >= 0
      ? Math.floor(parsedThreshold)
      : DEFAULT_SHORT_NOTICE_MAX_CHARS;

  const charCount = options.rawText.trim().length;

  if (options.modelOverride?.trim()) {
    return {
      model: options.modelOverride.trim(),
      tier: "override",
      reason: "CLI/옵션으로 모델 직접 지정",
      charCount,
      threshold,
    };
  }

  if (options.prevRawText && options.prevRawText.trim().length > 0) {
    return {
      model: mainModel,
      tier: "main",
      reason: "이전 버전 Diff 비교 포함",
      charCount,
      threshold,
    };
  }

  if (charCount <= threshold) {
    return {
      model: liteModel,
      tier: "lite",
      reason: `짧은 공지 (${charCount.toLocaleString("en-US")}자 <= ${threshold.toLocaleString("en-US")}자)`,
      charCount,
      threshold,
    };
  }

  return {
    model: mainModel,
    tier: "main",
    reason: `일반/대형 공지 (${charCount.toLocaleString("en-US")}자 > ${threshold.toLocaleString("en-US")}자)`,
    charCount,
    threshold,
  };
}

export function isOpenRouterFreeModel(model: string): boolean {
  const normalized = model.trim();
  return normalized === DEFAULT_OPENROUTER_MODEL || normalized.endsWith(":free");
}

export interface SelectOpenRouterModelOptions {
  rawText: string;
  modelOverride?: string;
  defaultModel?: string;
  freeOnly?: boolean;
  env?: Record<string, string | undefined>;
}

export function selectOpenRouterModel(
  options: SelectOpenRouterModelOptions,
): ModelSelectionResult {
  const env = options.env ?? process.env;
  const freeOnly =
    options.freeOnly ??
    (env.OPENROUTER_FREE_ONLY?.trim().toLowerCase() !== "false");

  const override = options.modelOverride?.trim();
  const model =
    override ||
    options.defaultModel?.trim() ||
    env.OPENROUTER_MODEL?.trim() ||
    DEFAULT_OPENROUTER_MODEL;

  if (freeOnly && !isOpenRouterFreeModel(model)) {
    throw new Error(
      `무료 전용 모드에서는 'openrouter/free' 또는 ':free' 모델만 호출할 수 있습니다. (요청 모델: ${model}; 참고: 'openrouter/auto'는 유료 모델 풀 전용입니다)`,
    );
  }

  const charCount = options.rawText.trim().length;

  if (override) {
    return {
      model,
      tier: "override",
      reason: freeOnly
        ? "CLI/옵션으로 무료 모델 직접 지정 (max_price=0)"
        : "CLI/옵션으로 OpenRouter 모델 직접 지정",
      charCount,
      threshold: 0,
    };
  }

  return {
    model,
    tier: "free-auto",
    reason: freeOnly
      ? "OpenRouter 무료 모델 자동 라우팅 (max_price=0)"
      : "OpenRouter 자동 라우팅",
    charCount,
    threshold: 0,
  };
}

export interface AnalyzePatchOptions {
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
  apiKey?: string;
  model?: string;
  provider?: LlmProvider;
  freeOnly?: boolean;
  enableDisabledGemini?: boolean;
  fetchImpl?: typeof fetch;
  maxAttempts?: number;
  retryDelayMs?: number;
  requestTimeoutMs?: number;
  enableSecondPassRefinement?: boolean;
  refinementMaxAttempts?: number;
  refinementTimeoutMs?: number;
}

interface OpenRouterChatResponse {
  model?: string;
  provider?: string;
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?:
        | string
        | Array<{ type?: string; text?: string }>
        | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    cost?: number;
    completion_tokens_details?: {
      reasoning_tokens?: number;
    };
  };
  error?: {
    message?: string;
    code?: number | string;
  };
}

function extractOpenRouterText(
  content:
    | string
    | Array<{ type?: string; text?: string }>
    | null
    | undefined,
): string {
  if (typeof content === "string") {
    return content.trim();
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .join("")
      .trim();
  }
  return "";
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function stripNullOptionalFields(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return raw;
  }

  const root = { ...(raw as Record<string, unknown>) };

  if (Array.isArray(root.diff_from_prev)) {
    root.diff_from_prev = root.diff_from_prev.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        return entry;
      }
      const nextDiff = { ...(entry as Record<string, unknown>) };
      if (nextDiff.changeType === null) delete nextDiff.changeType;
      if (nextDiff.updatedAt === null) delete nextDiff.updatedAt;
      return nextDiff;
    });
  }

  if (Array.isArray(root.items)) {
    root.items = root.items.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        return entry;
      }

      const item = { ...(entry as Record<string, unknown>) };
      const optionalItemKeys = [
        "subtitle",
        "balance_analysis",
        "bm_cost_breakdown",
        "cosmetic_meta",
        "changeType",
      ] as const;

      for (const key of optionalItemKeys) {
        if (item[key] === null) {
          delete item[key];
        }
      }

      if (Array.isArray(item.persona_impacts)) {
        item.persona_impacts = item.persona_impacts.map((impact) => {
          if (!impact || typeof impact !== "object" || Array.isArray(impact)) {
            return impact;
          }
          const nextImpact = { ...(impact as Record<string, unknown>) };
          if (nextImpact.job === null) {
            delete nextImpact.job;
          }
          return nextImpact;
        });
      }

      if (
        item.bm_cost_breakdown &&
        typeof item.bm_cost_breakdown === "object" &&
        !Array.isArray(item.bm_cost_breakdown)
      ) {
        const bm = { ...(item.bm_cost_breakdown as Record<string, unknown>) };
        if (bm.auction_note === null) {
          delete bm.auction_note;
        }
        item.bm_cost_breakdown = bm;
      }

      if (
        item.cosmetic_meta &&
        typeof item.cosmetic_meta === "object" &&
        !Array.isArray(item.cosmetic_meta)
      ) {
        const cosmetic = {
          ...(item.cosmetic_meta as Record<string, unknown>),
        };
        if (cosmetic.shared_scope === null) {
          delete cosmetic.shared_scope;
        }
        item.cosmetic_meta = cosmetic;
      }

      return item;
    });
  }

  return root;
}

function isSchemaIncompatibilityError(status: number, bodyText: string): boolean {
  if (status !== 400 && status !== 404) return false;
  return /structured_outputs|json_schema|response_format|No endpoints found/i.test(
    bodyText,
  );
}

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === "TimeoutError" ||
    err.name === "AbortError" ||
    /timed?\s*out|aborted/i.test(err.message)
  );
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface RawRefinementEntry {
  id?: unknown;
  categories?: unknown;
  baseScore?: unknown;
  warnings?: unknown;
  changeType?: unknown;
  diff_from_prev?: unknown;
}

interface RefinementPassResult {
  patch: PatchSummary;
  notes: string[];
  meta: LlmRefinementMeta;
}

function buildUsageMetadata(
  usage: OpenRouterChatResponse["usage"],
): LlmUsageMetadata {
  const reasoningTokens = usage?.completion_tokens_details?.reasoning_tokens;
  return {
    ...(usage?.prompt_tokens !== undefined
      ? { promptTokenCount: usage.prompt_tokens }
      : {}),
    ...(usage?.completion_tokens !== undefined
      ? { candidatesTokenCount: usage.completion_tokens }
      : {}),
    ...(reasoningTokens !== undefined
      ? { thoughtsTokenCount: reasoningTokens }
      : {}),
    ...(usage?.total_tokens !== undefined
      ? { totalTokenCount: usage.total_tokens }
      : {}),
  };
}

async function refinePatchClassificationWithOpenRouter(params: {
  basePatch: PatchSummary;
  apiKey: string;
  model: string;
  freeOnly: boolean;
  fetchFn: typeof fetch;
  maxAttempts: number;
  retryDelayMs: number;
  requestTimeoutMs: number;
}): Promise<RefinementPassResult> {
  const baseUserPrompt = buildRefinementUserPrompt(params.basePatch);
  let useStrictSchema = true;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= params.maxAttempts; attempt++) {
    const startedAt = Date.now();
    const formatLabel = useStrictSchema ? "json_schema" : "json_object";
    console.log(
      `[openrouter:pass2] 시도 ${attempt}/${params.maxAttempts} 요청 (model=${params.model}, format=${formatLabel}, timeout=${Math.round(params.requestTimeoutMs / 1000)}s)`,
    );

    const activeUserPrompt = useStrictSchema
      ? baseUserPrompt
      : `${baseUserPrompt}\n\n[출력 형식]\n반드시 아래 JSON Schema를 정확히 따르는 순수 JSON 객체만 출력하세요(설명·마크다운 코드블록 금지).\n${JSON.stringify(PATCH_REFINEMENT_JSON_SCHEMA)}`;

    const payload: Record<string, unknown> = {
      model: params.model,
      messages: [
        { role: "system", content: REFINEMENT_SYSTEM_PROMPT },
        { role: "user", content: activeUserPrompt },
      ],
      temperature: 0.1,
      reasoning: { effort: "low" },
      response_format: useStrictSchema
        ? {
            type: "json_schema",
            json_schema: {
              name: "maple_patch_refinement",
              strict: true,
              schema: PATCH_REFINEMENT_JSON_SCHEMA,
            },
          }
        : { type: "json_object" },
      plugins: [{ id: "response-healing" }],
      provider: params.freeOnly
        ? {
            sort: "throughput",
            max_price: { prompt: 0, completion: 0 },
          }
        : {
            sort: "throughput",
          },
    };

    try {
      const response = await params.fetchFn(OPENROUTER_API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://maplepatch.yunyun.page",
          "X-Title": "maple-patch-core",
        },
        body: JSON.stringify(payload),
        ...(params.requestTimeoutMs > 0
          ? { signal: AbortSignal.timeout(params.requestTimeoutMs) }
          : {}),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        if (
          useStrictSchema &&
          isSchemaIncompatibilityError(response.status, errText)
        ) {
          useStrictSchema = false;
        }
        lastError = new Error(
          `OpenRouter 2차 보정 API 오류 (HTTP ${response.status}): ${errText || response.statusText}`,
        );
        console.warn(
          `[openrouter:pass2] 시도 ${attempt}/${params.maxAttempts} 실패: ${lastError.message}`,
        );
        if (attempt < params.maxAttempts) {
          await sleep(params.retryDelayMs * attempt);
          continue;
        }
        throw lastError;
      }

      const data = (await response.json()) as OpenRouterChatResponse;
      if (data.error?.message) {
        lastError = new Error(`OpenRouter 2차 보정 응답 오류: ${data.error.message}`);
        console.warn(
          `[openrouter:pass2] 시도 ${attempt}/${params.maxAttempts} 실패: ${lastError.message}`,
        );
        if (attempt < params.maxAttempts) {
          await sleep(params.retryDelayMs * attempt);
          continue;
        }
        throw lastError;
      }

      const rawText = extractOpenRouterText(data.choices?.[0]?.message?.content);
      if (!rawText) {
        lastError = new Error(
          `OpenRouter 2차 보정 응답이 비어 있습니다 (model=${data.model ?? params.model}).`,
        );
        console.warn(
          `[openrouter:pass2] 시도 ${attempt}/${params.maxAttempts} 실패: ${lastError.message}`,
        );
        if (attempt < params.maxAttempts) {
          await sleep(params.retryDelayMs * attempt);
          continue;
        }
        throw lastError;
      }

      const parsed = JSON.parse(stripJsonCodeFences(rawText)) as {
        refinements?: unknown;
      };
      if (!parsed || !Array.isArray(parsed.refinements)) {
        throw new Error("2차 보정 응답에 refinements 배열이 없습니다.");
      }

      const refinementById = new Map<string, RawRefinementEntry>();
      for (const entry of parsed.refinements) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
        const rec = entry as RawRefinementEntry;
        if (typeof rec.id === "string" && rec.id.trim()) {
          refinementById.set(rec.id.trim(), rec);
        }
      }

      let refinedItemCount = 0;
      const mergedItems = params.basePatch.items.map((item) => {
        const ref = refinementById.get(item.id);
        if (!ref) return item;
        refinedItemCount++;

        const next: Record<string, unknown> = { ...item };
        if (Array.isArray(ref.categories) && ref.categories.length > 0) {
          next.categories = ref.categories;
        }
        if (
          typeof ref.baseScore === "number" ||
          typeof ref.baseScore === "string"
        ) {
          next.baseScore = ref.baseScore;
        }
        if (Array.isArray(ref.warnings)) {
          next.warnings = ref.warnings;
        }
        if (ref.changeType === null) {
          delete next.changeType;
        } else if (typeof ref.changeType === "string") {
          next.changeType = ref.changeType;
        }
        if (ref.diff_from_prev !== undefined) {
          next.diff_from_prev = ref.diff_from_prev;
        }
        return next;
      });

      const mergedRaw = {
        ...params.basePatch,
        items: mergedItems,
      };
      const revalidated = validateAndNormalizePatch(mergedRaw);
      const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      console.log(
        `[openrouter:pass2] 시도 ${attempt}/${params.maxAttempts} 성공 (${elapsedSec}s, model=${data.model ?? params.model}, refined=${refinedItemCount}/${params.basePatch.items.length})`,
      );

      return {
        patch: {
          ...revalidated.patch,
          id: params.basePatch.id,
          version: params.basePatch.version,
          server: params.basePatch.server,
          sourceUrl: params.basePatch.sourceUrl,
          publishedAt: params.basePatch.publishedAt,
          updatedAt: params.basePatch.updatedAt,
          previousVersionId: params.basePatch.previousVersionId,
        },
        notes: revalidated.notes,
        meta: {
          enabled: true,
          applied: true,
          requestedModel: params.model,
          modelVersion: typeof data.model === "string" ? data.model : null,
          upstreamProvider:
            typeof data.provider === "string" ? data.provider : null,
          cost: typeof data.usage?.cost === "number" ? data.usage.cost : null,
          refinedItemCount,
          usage: buildUsageMetadata(data.usage),
        },
      };
    } catch (err) {
      if (isTimeoutError(err)) {
        lastError = new Error(
          `OpenRouter 2차 보정 타임아웃 (${Math.round(params.requestTimeoutMs / 1000)}s 초과, format=${formatLabel})`,
        );
      } else {
        lastError = err instanceof Error ? err : new Error(String(err));
      }
      if (useStrictSchema) {
        useStrictSchema = false;
      }
      console.warn(
        `[openrouter:pass2] 시도 ${attempt}/${params.maxAttempts} 예외: ${lastError.message}`,
      );
      if (attempt < params.maxAttempts) {
        await sleep(params.retryDelayMs * attempt);
        continue;
      }
    }
  }

  throw (
    lastError ??
    new Error("OpenRouter 2차 AI 규칙 보정에 실패했습니다.")
  );
}

export async function analyzePatchWithOpenRouter(
  options: AnalyzePatchOptions,
): Promise<AnalyzePatchResult> {
  const apiKey = (options.apiKey ?? process.env.OPENROUTER_API_KEY ?? "").trim();
  if (!apiKey) {
    throw new Error(
      "OPENROUTER_API_KEY 환경변수가 설정되지 않았습니다. .env 파일 또는 GitHub Secrets를 확인하세요.",
    );
  }

  const freeOnly =
    options.freeOnly ??
    (process.env.OPENROUTER_FREE_ONLY?.trim().toLowerCase() !== "false");

  const selection = selectOpenRouterModel({
    rawText: options.rawText,
    modelOverride: options.model,
    freeOnly,
  });

  const baseUserPrompt = buildUserPrompt({
    rawText: options.rawText,
    version: options.version,
    server: options.server,
    sourceUrl: options.sourceUrl,
    patchId: options.patchId,
    publishedAt: options.publishedAt,
    updatedAt: options.updatedAt,
    prevRawText: options.prevRawText,
    previousVersionId: options.previousVersionId,
    revisionNotes: options.revisionNotes,
  });

  const fetchFn = options.fetchImpl ?? fetch;
  const maxAttempts = Math.max(
    1,
    Math.floor(options.maxAttempts ?? DEFAULT_OPENROUTER_MAX_ATTEMPTS),
  );
  const retryDelayMs = Math.max(
    0,
    options.retryDelayMs ?? DEFAULT_OPENROUTER_RETRY_DELAY_MS,
  );
  const envTimeoutRaw = process.env.OPENROUTER_TIMEOUT_MS?.trim();
  const parsedEnvTimeout =
    envTimeoutRaw !== undefined && envTimeoutRaw !== ""
      ? Number(envTimeoutRaw)
      : NaN;
  const requestTimeoutMs = Math.max(
    0,
    Math.floor(
      options.requestTimeoutMs ??
        (Number.isFinite(parsedEnvTimeout) && parsedEnvTimeout >= 0
          ? parsedEnvTimeout
          : DEFAULT_OPENROUTER_REQUEST_TIMEOUT_MS),
    ),
  );

  let useStrictSchema = true;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const startedAt = Date.now();
    const formatLabel = useStrictSchema ? "json_schema" : "json_object";
    console.log(
      `[openrouter] 시도 ${attempt}/${maxAttempts} 요청 (model=${selection.model}, format=${formatLabel}, timeout=${Math.round(requestTimeoutMs / 1000)}s)`,
    );

    const activeUserPrompt = useStrictSchema
      ? baseUserPrompt
      : `${baseUserPrompt}\n\n[출력 형식]\n반드시 아래 JSON Schema를 정확히 따르는 순수 JSON 객체만 출력하세요(설명·마크다운 코드블록 금지).\n${JSON.stringify(PATCH_SUMMARY_JSON_SCHEMA)}`;

    const payload: Record<string, unknown> = {
      model: selection.model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: activeUserPrompt },
      ],
      temperature: 0.2,
      reasoning: { effort: "low" },
      response_format: useStrictSchema
        ? {
            type: "json_schema",
            json_schema: {
              name: "maple_patch_summary",
              strict: true,
              schema: PATCH_SUMMARY_JSON_SCHEMA,
            },
          }
        : { type: "json_object" },
      plugins: [{ id: "response-healing" }],
      provider: freeOnly
        ? {
            sort: "throughput",
            max_price: {
              prompt: 0,
              completion: 0,
            },
          }
        : {
            sort: "throughput",
          },
    };

    try {
      const response = await fetchFn(OPENROUTER_API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://maplepatch.yunyun.page",
          "X-Title": "maple-patch-core",
        },
        body: JSON.stringify(payload),
        ...(requestTimeoutMs > 0
          ? { signal: AbortSignal.timeout(requestTimeoutMs) }
          : {}),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        if (response.status === 401 || response.status === 403) {
          throw new Error(
            `OpenRouter 인증 실패 (HTTP ${response.status}): ${errText || response.statusText}`,
          );
        }

        if (
          useStrictSchema &&
          isSchemaIncompatibilityError(response.status, errText)
        ) {
          useStrictSchema = false;
          lastError = new Error(
            `OpenRouter json_schema 미지원 응답 (HTTP ${response.status}): ${errText || response.statusText}`,
          );
          console.warn(
            `[openrouter] 시도 ${attempt}/${maxAttempts} 실패 (json_object 폴백 전환): ${lastError.message}`,
          );
          if (attempt < maxAttempts) {
            await sleep(retryDelayMs * attempt);
            continue;
          }
          throw lastError;
        }

        lastError = new Error(
          `OpenRouter API 오류 (HTTP ${response.status}): ${errText || response.statusText}`,
        );
        console.warn(
          `[openrouter] 시도 ${attempt}/${maxAttempts} 실패: ${lastError.message}`,
        );
        if (attempt < maxAttempts) {
          await sleep(retryDelayMs * attempt);
          continue;
        }
        throw lastError;
      }

      const data = (await response.json()) as OpenRouterChatResponse;
      if (data.error?.message) {
        lastError = new Error(`OpenRouter 응답 오류: ${data.error.message}`);
        console.warn(
          `[openrouter] 시도 ${attempt}/${maxAttempts} 실패: ${lastError.message}`,
        );
        if (attempt < maxAttempts) {
          await sleep(retryDelayMs * attempt);
          continue;
        }
        throw lastError;
      }

      const rawText = extractOpenRouterText(data.choices?.[0]?.message?.content);
      if (!rawText) {
        lastError = new Error(
          `OpenRouter 응답이 비어 있습니다 (model=${data.model ?? selection.model}, finish_reason=${data.choices?.[0]?.finish_reason ?? "unknown"}).`,
        );
        console.warn(
          `[openrouter] 시도 ${attempt}/${maxAttempts} 실패: ${lastError.message}`,
        );
        if (attempt < maxAttempts) {
          await sleep(retryDelayMs * attempt);
          continue;
        }
        throw lastError;
      }

      const cleanedText = stripJsonCodeFences(rawText);
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(cleanedText);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        lastError = new Error(`OpenRouter JSON 응답 파싱 실패: ${reason}`);
        if (useStrictSchema) {
          useStrictSchema = false;
        }
        console.warn(
          `[openrouter] 시도 ${attempt}/${maxAttempts} 실패: ${lastError.message}`,
        );
        if (attempt < maxAttempts) {
          await sleep(retryDelayMs * attempt);
          continue;
        }
        throw lastError;
      }

      const normalizedJson = stripNullOptionalFields(parsedJson);
      const validated = validateAndNormalizePatch(normalizedJson);
      const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      console.log(
        `[openrouter] 시도 ${attempt}/${maxAttempts} 성공 (${elapsedSec}s, model=${data.model ?? selection.model}, provider=${data.provider ?? "unknown"}, items=${validated.patch.items.length})`,
      );
      const authoritativePatch = {
        ...validated.patch,
        id: options.patchId,
        version: options.version,
        server: options.server,
        sourceUrl: options.sourceUrl,
        publishedAt: options.publishedAt,
        updatedAt: options.updatedAt ?? validated.patch.updatedAt,
        previousVersionId: options.previousVersionId ?? null,
      };

      const usage = data.usage;
      const llm: LlmExecutionMeta = {
        provider: "openrouter",
        requestedModel: selection.model,
        modelVersion: typeof data.model === "string" ? data.model : null,
        upstreamProvider:
          typeof data.provider === "string" ? data.provider : null,
        cost: typeof usage?.cost === "number" ? usage.cost : null,
        tier: selection.tier,
        routingReason: useStrictSchema
          ? selection.reason
          : `${selection.reason} (json_object 폴백)`,
        charCount: selection.charCount,
        threshold: selection.threshold,
        usage: buildUsageMetadata(usage),
      };

      const enableRefinement =
        options.enableSecondPassRefinement ??
        (process.env.OPENROUTER_ENABLE_REFINEMENT?.trim().toLowerCase() !==
          "false");

      if (enableRefinement && authoritativePatch.items.length > 0) {
        const refinementMaxAttempts = Math.max(
          1,
          Math.floor(
            options.refinementMaxAttempts ??
              DEFAULT_OPENROUTER_REFINEMENT_MAX_ATTEMPTS,
          ),
        );
        const refinementTimeoutMs = Math.max(
          0,
          Math.floor(
            options.refinementTimeoutMs ??
              Math.min(
                requestTimeoutMs || DEFAULT_OPENROUTER_REFINEMENT_TIMEOUT_MS,
                DEFAULT_OPENROUTER_REFINEMENT_TIMEOUT_MS,
              ),
          ),
        );
        try {
          const refined = await refinePatchClassificationWithOpenRouter({
            basePatch: authoritativePatch,
            apiKey,
            model: selection.model,
            freeOnly,
            fetchFn,
            maxAttempts: refinementMaxAttempts,
            retryDelayMs,
            requestTimeoutMs: refinementTimeoutMs,
          });
          return {
            patch: refined.patch,
            notes: [...validated.notes, ...refined.notes],
            llm: {
              ...llm,
              refinement: refined.meta,
            },
          };
        } catch (refineErr) {
          const fallbackReason =
            refineErr instanceof Error ? refineErr.message : String(refineErr);
          console.warn(
            `[openrouter:pass2] 2차 AI 규칙 보정 실패 — 1차 결과 유지: ${fallbackReason}`,
          );
          return {
            patch: authoritativePatch,
            notes: validated.notes,
            llm: {
              ...llm,
              refinement: {
                enabled: true,
                applied: false,
                requestedModel: selection.model,
                modelVersion: null,
                refinedItemCount: 0,
                fallbackReason,
                usage: {},
              },
            },
          };
        }
      }

      return {
        patch: authoritativePatch,
        notes: validated.notes,
        llm,
      };
    } catch (err) {
      if (
        err instanceof Error &&
        /^OpenRouter 인증 실패/.test(err.message)
      ) {
        throw err;
      }
      if (isTimeoutError(err)) {
        lastError = new Error(
          `OpenRouter 요청 타임아웃 (${Math.round(requestTimeoutMs / 1000)}s 초과, format=${formatLabel})`,
        );
        if (useStrictSchema) {
          useStrictSchema = false;
        }
      } else {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (useStrictSchema) {
          useStrictSchema = false;
        }
      }
      console.warn(
        `[openrouter] 시도 ${attempt}/${maxAttempts} 예외: ${lastError.message}`,
      );
      if (attempt < maxAttempts) {
        await sleep(retryDelayMs * attempt);
        continue;
      }
    }
  }

  throw (
    lastError ??
    new Error("OpenRouter 패치 분석에 실패했습니다 (알 수 없는 오류).")
  );
}

/**
 * [비활성화됨] 기존 Gemini 호출 로직.
 * 삭제하지 않고 보존하며, 기본 상태에서는 호출이 차단됩니다.
 * 재활성화가 필요할 경우 ENABLE_GEMINI_ANALYZER=true 또는 enableDisabledGemini: true를 명시하세요.
 */
export async function analyzePatchWithGemini(
  options: AnalyzePatchOptions,
): Promise<AnalyzePatchResult> {
  const geminiEnabled =
    options.enableDisabledGemini === true ||
    process.env.ENABLE_GEMINI_ANALYZER === "true";
  if (!geminiEnabled) {
    throw new Error(
      "Gemini 호출은 현재 비활성화되어 있습니다(OpenRouter 무료 자동 라우팅 사용 중). 재활성화하려면 ENABLE_GEMINI_ANALYZER=true를 설정하세요.",
    );
  }

  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY 환경변수가 설정되지 않았습니다. .env 파일을 확인하세요.",
    );
  }

  const selection = selectGeminiModel({
    rawText: options.rawText,
    prevRawText: options.prevRawText,
    modelOverride: options.model,
  });

  const ai = new GoogleGenAI({ apiKey });

  const userPrompt = buildUserPrompt({
    rawText: options.rawText,
    version: options.version,
    server: options.server,
    sourceUrl: options.sourceUrl,
    patchId: options.patchId,
    publishedAt: options.publishedAt,
    updatedAt: options.updatedAt,
    prevRawText: options.prevRawText,
    previousVersionId: options.previousVersionId,
    revisionNotes: options.revisionNotes,
  });

  const response = await ai.models.generateContent({
    model: selection.model,
    contents: userPrompt,
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseSchema: PATCH_SUMMARY_RESPONSE_SCHEMA,
      temperature: 0.2,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini 응답이 비어 있습니다.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Gemini JSON 응답 파싱 실패: ${reason}`);
  }
  const validated = validateAndNormalizePatch(parsedJson);
  const authoritativePatch = {
    ...validated.patch,
    id: options.patchId,
    version: options.version,
    server: options.server,
    sourceUrl: options.sourceUrl,
    publishedAt: options.publishedAt,
    updatedAt: options.updatedAt ?? validated.patch.updatedAt,
    previousVersionId: options.previousVersionId ?? null,
  };

  const usageMeta = response.usageMetadata as
    | (LlmUsageMetadata & Record<string, unknown>)
    | undefined;
  const responseWithVersion = response as { modelVersion?: string };

  const llm: LlmExecutionMeta = {
    provider: "gemini",
    requestedModel: selection.model,
    modelVersion: responseWithVersion.modelVersion ?? null,
    tier: selection.tier,
    routingReason: selection.reason,
    charCount: selection.charCount,
    threshold: selection.threshold,
    usage: {
      ...(usageMeta?.promptTokenCount !== undefined
        ? { promptTokenCount: usageMeta.promptTokenCount }
        : {}),
      ...(usageMeta?.candidatesTokenCount !== undefined
        ? { candidatesTokenCount: usageMeta.candidatesTokenCount }
        : {}),
      ...(usageMeta?.thoughtsTokenCount !== undefined
        ? { thoughtsTokenCount: usageMeta.thoughtsTokenCount }
        : {}),
      ...(usageMeta?.totalTokenCount !== undefined
        ? { totalTokenCount: usageMeta.totalTokenCount }
        : {}),
    },
  };

  return {
    patch: authoritativePatch,
    notes: validated.notes,
    llm,
  };
}

export async function analyzePatch(
  options: AnalyzePatchOptions,
): Promise<AnalyzePatchResult> {
  const providerRaw =
    options.provider ??
    process.env.LLM_PROVIDER?.trim().toLowerCase() ??
    DEFAULT_LLM_PROVIDER;

  if (providerRaw === "openrouter") {
    return analyzePatchWithOpenRouter(options);
  }
  if (providerRaw === "gemini") {
    return analyzePatchWithGemini(options);
  }

  throw new Error(
    `지원하지 않는 LLM_PROVIDER 값입니다: ${String(providerRaw)} ("openrouter" 또는 "gemini"만 허용)`,
  );
}
