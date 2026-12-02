import { describe, expect, it } from "vitest";
import { FilePatchRepository } from "@/lib/repository";

describe("PatchRepository & 1.2.421 seed data", () => {
  it("loads and validates index.json and 1.2.421-live.json via Zod", async () => {
    const repo = new FilePatchRepository();
    const list = await repo.listPatches();
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list[0].id).toBe("1.2.421-live");

    const latest = await repo.getLatestPatch();
    expect(latest).not.toBeNull();
    expect(latest?.version).toBe("1.2.421");
    expect(latest?.tldr).toHaveLength(3);
    expect(latest?.diff_from_prev.length).toBeGreaterThanOrEqual(1);
    expect(latest?.items.every((i) => typeof i.baseScore === "number")).toBe(true);
    expect(latest?.items.some((i) => i.balance_analysis?.job === "윈드브레이커")).toBe(true);
    expect(latest?.items.some((i) => i.bm_cost_breakdown?.max_milestone_total === 148500)).toBe(true);
  });
});
