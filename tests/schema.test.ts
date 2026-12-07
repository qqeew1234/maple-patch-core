import { describe, expect, it } from "vitest";
import { FilePatchRepository } from "@/lib/repository";
import { validateAndNormalizePatch } from "@/pipeline/validator";

describe("PatchRepository & patch dataset integrity", () => {
  it("loads and validates index.json and every indexed patch file dynamically", async () => {
    const repo = new FilePatchRepository();
    const list = await repo.listPatches();
    expect(list.length).toBeGreaterThanOrEqual(1);

    // Ensure descending publishedAt ordering
    for (let i = 1; i < list.length; i++) {
      expect(list[i - 1].publishedAt >= list[i].publishedAt).toBe(true);
    }

    for (const entry of list) {
      const patch = await repo.getPatchById(entry.id);
      expect(patch).not.toBeNull();
      expect(patch?.id).toBe(entry.id);
      expect(patch?.version).toBe(entry.version);
      expect(patch?.server).toBe(entry.server);
      expect(patch?.title).toBe(entry.title);
      expect(patch?.publishedAt).toBe(entry.publishedAt);
      expect(patch?.updatedAt).toBe(entry.updatedAt);
      expect(patch?.items.length).toBe(entry.totalItems);
      expect(patch?.tldr).toHaveLength(3);
      expect(patch?.items.every((i) => typeof i.baseScore === "number")).toBe(
        true,
      );
    }

    const latest = await repo.getLatestPatch();
    expect(latest).not.toBeNull();
    expect(latest?.id).toBe(list[0].id);
  });

  it("validates structural integrity of the 1.2.421-live patch dataset", async () => {
    const repo = new FilePatchRepository();
    const seed = await repo.getPatchById("1.2.421-live");
    expect(seed).not.toBeNull();
    expect(seed?.version).toBe("1.2.421");
    expect(seed?.items.length).toBeGreaterThanOrEqual(1);
    expect(
      seed?.items.every(
        (i) =>
          i.categories.length >= 1 &&
          i.baseScore >= 0 &&
          i.baseScore <= 100,
      ),
    ).toBe(true);
    expect(() => validateAndNormalizePatch(seed)).not.toThrow();
  });

  it("rejects path traversal and invalid patch IDs safely", async () => {
    const repo = new FilePatchRepository();
    expect(await repo.getPatchById("../package")).toBeNull();
    expect(await repo.getPatchById("../../etc/passwd")).toBeNull();
    expect(await repo.getPatchById("1.2.421-live/../index")).toBeNull();
    expect(await repo.getPatchById("")).toBeNull();
  });
});
