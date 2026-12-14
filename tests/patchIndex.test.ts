import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildPatchIndexEntries,
  rebuildPatchIndexFile,
  sortPatchIndexEntries,
} from "@/lib/patchIndex";
import { PatchIndexSchema, type PatchSummary } from "@/lib/schema";

function makePatch(
  overrides: Partial<PatchSummary>,
): PatchSummary {
  return {
    id: "1.2.421-live",
    version: "1.2.421",
    server: "live",
    title: "ver 1.2.421 업데이트",
    publishedAt: "2026-11-19",
    updatedAt: "2026-12-07",
    sourceUrl: "https://maplestory.nexon.com/news/update/816",
    previousVersionId: null,
    tldr: ["요약 1", "요약 2", "요약 3"],
    diff_from_prev: [],
    items: [
      {
        id: "item-1",
        baseScore: 70,
        metrics: { focusSeconds: 0, focusViews: 0 },
        categories: ["qol"],
        title: "테스트 개선 항목",
        summary: "테스트 요약입니다.",
        details: ["세부 내용 1"],
        persona_impacts: [],
        warnings: [],
        diff_from_prev: null,
      },
    ],
    ...overrides,
  };
}

describe("patch index rebuild", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(
      tempDirs
        .splice(0)
        .map((dir) => rm(dir, { recursive: true, force: true })),
    );
  });

  async function makeTempDir(): Promise<string> {
    const dir = await mkdtemp(
      path.join(tmpdir(), "maple-patch-index-"),
    );
    tempDirs.push(dir);
    return dir;
  }

  it("scans individual patch JSON files and rewrites a stale index deterministically", async () => {
    const dir = await makeTempDir();
    const liveNew = makePatch({
      id: "1.2.422-live",
      version: "1.2.422",
      server: "live",
      publishedAt: "2026-12-14",
      title: "ver 1.2.422 업데이트",
    });
    const testNew = makePatch({
      id: "1.2.422-test",
      version: "1.2.422",
      server: "test",
      publishedAt: "2026-12-14",
      title: "클라이언트 1.2.422 테스트월드 릴리즈",
      sourceUrl: "https://maplestory.nexon.com/testworld/news/all/1",
    });
    const liveOld = makePatch({
      id: "1.2.421-live",
      version: "1.2.421",
      server: "live",
      publishedAt: "2026-11-19",
    });

    // 파일명 순서와 무관하게 스캔하고, 낡은 인덱스와 비JSON 파일은 무시합니다.
    await writeFile(
      path.join(dir, "1.2.422-test.json"),
      JSON.stringify(testNew),
      "utf-8",
    );
    await writeFile(
      path.join(dir, "1.2.421-live.json"),
      JSON.stringify(liveOld),
      "utf-8",
    );
    await writeFile(
      path.join(dir, "1.2.422-live.json"),
      JSON.stringify(liveNew),
      "utf-8",
    );
    await writeFile(
      path.join(dir, "index.json"),
      JSON.stringify([{ id: "stale-only" }]),
      "utf-8",
    );
    await writeFile(path.join(dir, "notes.txt"), "ignore me", "utf-8");

    const entries = await rebuildPatchIndexFile(dir);

    // 발행일 내림차순, 동률이면 ID 오름차순으로 결정적입니다.
    expect(entries.map((e) => e.id)).toEqual([
      "1.2.422-live",
      "1.2.422-test",
      "1.2.421-live",
    ]);
    expect(entries[0]).toMatchObject({
      server: "live",
      totalItems: 1,
      publishedAt: "2026-12-14",
    });
    expect(entries[1]?.server).toBe("test");

    const written = PatchIndexSchema.parse(
      JSON.parse(await readFile(path.join(dir, "index.json"), "utf-8")) as unknown,
    );
    expect(written).toEqual(entries);
  });

  it("rejects a patch file whose name does not match its id", async () => {
    const dir = await makeTempDir();
    await writeFile(
      path.join(dir, "1.2.999-live.json"),
      JSON.stringify(makePatch({ id: "1.2.421-live" })),
      "utf-8",
    );

    await expect(rebuildPatchIndexFile(dir)).rejects.toThrow("일치하지 않습니다");
  });

  it("builds entries purely from summaries with the existing field mapping", () => {
    const entries = buildPatchIndexEntries([
      makePatch({ id: "1.2.421-live", publishedAt: "2026-11-19" }),
      makePatch({
        id: "1.2.422-test",
        version: "1.2.422",
        server: "test",
        publishedAt: "2026-12-14",
        title: "테스트월드 릴리즈",
      }),
    ]);

    expect(entries.map((e) => e.id)).toEqual([
      "1.2.422-test",
      "1.2.421-live",
    ]);
    expect(entries[1]).toEqual({
      id: "1.2.421-live",
      version: "1.2.421",
      server: "live",
      title: "ver 1.2.421 업데이트",
      publishedAt: "2026-11-19",
      updatedAt: "2026-12-07",
      totalItems: 1,
    });
    expect(sortPatchIndexEntries(entries)).toEqual(entries);
  });
});
