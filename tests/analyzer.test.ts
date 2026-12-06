import { describe, expect, it } from "vitest";
import {
  DEFAULT_LITE_MODEL,
  DEFAULT_MAIN_MODEL,
  DEFAULT_SHORT_NOTICE_MAX_CHARS,
  analyzePatchWithGemini,
  selectGeminiModel,
} from "@/pipeline/analyzer";

describe("selectGeminiModel", () => {
  it("routes short notices (<= 12,000 chars) without diff to gemini-3.5-flash-lite", () => {
    const res = selectGeminiModel({
      rawText: "가".repeat(3_500),
      env: {},
    });

    expect(res.model).toBe(DEFAULT_LITE_MODEL);
    expect(res.tier).toBe("lite");
    expect(res.threshold).toBe(DEFAULT_SHORT_NOTICE_MAX_CHARS);
  });

  it("handles exact boundary (12,000 -> lite, 12,001 -> main)", () => {
    const atBoundary = selectGeminiModel({
      rawText: "a".repeat(12_000),
      env: {},
    });
    const overBoundary = selectGeminiModel({
      rawText: "a".repeat(12_001),
      env: {},
    });

    expect(atBoundary.model).toBe(DEFAULT_LITE_MODEL);
    expect(atBoundary.tier).toBe("lite");
    expect(overBoundary.model).toBe(DEFAULT_MAIN_MODEL);
    expect(overBoundary.tier).toBe("main");
  });

  it("uses main model (gemini-3.8-flash) when prevRawText diff is present", () => {
    const res = selectGeminiModel({
      rawText: "짧은 수정 공지",
      prevRawText: "이전 버전 원문",
      env: {},
    });

    expect(res.model).toBe(DEFAULT_MAIN_MODEL);
    expect(res.tier).toBe("main");
  });

  it("respects explicit modelOverride and custom env vars", () => {
    const overridden = selectGeminiModel({
      rawText: "짧은 공지",
      modelOverride: "gemini-3.8-flash",
      env: {},
    });
    expect(overridden.model).toBe("gemini-3.8-flash");
    expect(overridden.tier).toBe("override");

    const customEnv = selectGeminiModel({
      rawText: "a".repeat(5_001),
      env: {
        GEMINI_MODEL: "custom-main",
        GEMINI_LITE_MODEL: "custom-lite",
        GEMINI_SHORT_NOTICE_MAX_CHARS: "5000",
      },
    });
    expect(customEnv.model).toBe("custom-main");
    expect(customEnv.threshold).toBe(5000);
  });
});

describe("analyzePatchWithGemini", () => {
  it("throws a clear error when GEMINI_API_KEY is missing", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      await expect(
        analyzePatchWithGemini({
          rawText: "테스트 공지",
          version: "1.2.999",
          server: "live",
          sourceUrl: "https://maplestory.nexon.com/news/update/999",
          patchId: "1.2.999-live",
          publishedAt: "2026-12-06",
        }),
      ).rejects.toThrow("GEMINI_API_KEY");
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
