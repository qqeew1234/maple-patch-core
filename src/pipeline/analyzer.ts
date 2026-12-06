import { GoogleGenAI } from "@google/genai";
import {
  PATCH_SUMMARY_RESPONSE_SCHEMA,
  SYSTEM_PROMPT,
  buildUserPrompt,
} from "./prompt";
import { validateAndNormalizePatch, type ValidationResult } from "./validator";

export const DEFAULT_MAIN_MODEL = "gemini-3.8-flash";
export const DEFAULT_LITE_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_SHORT_NOTICE_MAX_CHARS = 12_000;

export type ModelSelectionTier = "main" | "lite" | "override";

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

export interface LlmExecutionMeta {
  requestedModel: string;
  modelVersion: string | null;
  tier: ModelSelectionTier;
  routingReason: string;
  charCount: number;
  threshold: number;
  usage: LlmUsageMetadata;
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

export interface AnalyzePatchOptions {
  rawText: string;
  version: string;
  server: "live" | "test";
  sourceUrl: string;
  patchId: string;
  publishedAt: string;
  prevRawText?: string | null;
  previousVersionId?: string | null;
  apiKey?: string;
  model?: string;
}

export async function analyzePatchWithGemini(
  options: AnalyzePatchOptions,
): Promise<AnalyzePatchResult> {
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
    prevRawText: options.prevRawText,
    previousVersionId: options.previousVersionId,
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
    previousVersionId: options.previousVersionId ?? null,
  };

  const usageMeta = response.usageMetadata as
    | (LlmUsageMetadata & Record<string, unknown>)
    | undefined;
  const responseWithVersion = response as { modelVersion?: string };

  const llm: LlmExecutionMeta = {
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
