import { describe, expect, it } from "vitest";
import { CATEGORY_PRIORITY_ORDER } from "@/algorithms/patchScoring";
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

  it("retains expected structured fields in the 1.2.421-live seed patch", async () => {
    const repo = new FilePatchRepository();
    const seed = await repo.getPatchById("1.2.421-live");
    expect(seed).not.toBeNull();
    expect(seed?.version).toBe("1.2.421");
    expect(seed?.diff_from_prev.length).toBeGreaterThanOrEqual(1);
    expect(
      seed?.items.some((i) => i.balance_analysis?.job === "윈드브레이커"),
    ).toBe(true);
    expect(
      seed?.items.some((i) => i.bm_cost_breakdown?.max_milestone_total === 148500),
    ).toBe(true);
    expect(
      seed?.items.some(
        (i) => i.categories.includes("economy") && i.categories.includes("meso"),
      ),
    ).toBe(true);
    expect(
      seed?.items.some(
        (i) => i.categories.includes("cash") && i.categories.includes("bm"),
      ),
    ).toBe(true);
    expect(seed?.items.some((i) => Boolean(i.cosmetic_meta))).toBe(true);

    // Ensure all 12 categories are covered and dataset passes validator cleanly
    const coveredCategories = new Set(seed!.items.flatMap((i) => i.categories));
    for (const cat of CATEGORY_PRIORITY_ORDER) {
      expect(coveredCategories.has(cat)).toBe(true);
    }
    const { notes } = validateAndNormalizePatch(seed);
    expect(notes).toEqual([]);
  });

  it("rejects path traversal and invalid patch IDs safely", async () => {
    const repo = new FilePatchRepository();
    expect(await repo.getPatchById("../package")).toBeNull();
    expect(await repo.getPatchById("../../etc/passwd")).toBeNull();
    expect(await repo.getPatchById("1.2.421-live/../index")).toBeNull();
    expect(await repo.getPatchById("")).toBeNull();
  });
});
