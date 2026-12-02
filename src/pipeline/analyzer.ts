import { GoogleGenAI } from "@google/genai";
import {
  PATCH_SUMMARY_RESPONSE_SCHEMA,
  SYSTEM_PROMPT,
  buildUserPrompt,
} from "./prompt";
import { validateAndNormalizePatch, type ValidationResult } from "./validator";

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
): Promise<ValidationResult> {
  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY 환경변수가 설정되지 않았습니다. .env 파일을 확인하세요.",
    );
  }

  const model = options.model ?? process.env.GEMINI_MODEL ?? "gemini-2.5-pro";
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
    model,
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

  const parsedJson: unknown = JSON.parse(text);
  return validateAndNormalizePatch(parsedJson);
}
