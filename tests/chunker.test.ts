import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_CHUNK_THRESHOLD_CHARS,
  DEFAULT_MAX_CHUNKS,
  splitNoticeIntoChunks,
} from "@/pipeline/chunker";

describe("splitNoticeIntoChunks", () => {
  it("keeps short/medium notices (<= 24,000 chars) as a single chunk", () => {
    const text = "짧은 패치노트 본문\n".repeat(500);
    expect(text.length).toBeLessThanOrEqual(DEFAULT_CHUNK_THRESHOLD_CHARS);

    const chunks = splitNoticeIntoChunks(text);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      index: 0,
      total: 1,
      text,
    });
  });

  it("splits the real 1.2.421-live.txt (68KB) into 3~5 balanced chunks without losing sections", () => {
    const rawPath = path.resolve(process.cwd(), "data/raw/1.2.421-live.txt");
    const rawText = readFileSync(rawPath, "utf-8");

    const chunks = splitNoticeIntoChunks(rawText);
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks.length).toBeLessThanOrEqual(DEFAULT_MAX_CHUNKS);

    // Every chunk has consistent metadata and non-trivial content
    for (let i = 0; i < chunks.length; i++) {
      expect(chunks[i].index).toBe(i);
      expect(chunks[i].total).toBe(chunks.length);
      expect(chunks[i].heading.length).toBeGreaterThan(0);
      expect(chunks[i].text.length).toBeGreaterThan(3_000);
    }

    // Combined chunks retain early, middle, and final sections
    const combined = chunks.map((c) => c.text).join("\n");
    expect(combined).toContain("윈터 카운트다운");
    expect(combined).toContain("스킬 수정 사항");
    expect(combined).toContain("오류 수정");
  });

  it("strictly enforces maxChunks even on very large synthetic notices", () => {
    const sections = Array.from({ length: 12 }, (_, idx) => {
      const title = `섹션 제목 ${idx + 1}`;
      return `${title}\n${title}\n${"가나다라마바사아자차카타파하 ".repeat(400)}`;
    }).join("\n\n");

    const chunks = splitNoticeIntoChunks(sections, {
      thresholdChars: 5_000,
      targetChunkChars: 8_000,
      maxChunks: 4,
    });

    expect(chunks.length).toBeLessThanOrEqual(4);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.map((c) => c.text).join("\n")).toContain("섹션 제목 12");
  });
});
