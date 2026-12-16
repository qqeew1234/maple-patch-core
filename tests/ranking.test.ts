import { describe, expect, it } from "vitest";
import { rankPatchItems } from "@/algorithms/ranking";
import type { PatchItem } from "@/lib/schema";

const makeItem = (
  id: string,
  baseScore: number,
  overrides?: Partial<PatchItem>,
): PatchItem => ({
  id,
  baseScore,
  categories: ["economy"],
  title: id,
  summary: id,
  details: [],
  persona_impacts: [],
  warnings: [],
  diff_from_prev: null,
  ...overrides,
});

describe("Patch item ranking algorithm", () => {
  it("orders items strictly by baseScore descending", () => {
    const items = [
      makeItem("low", 30),
      makeItem("top", 92),
      makeItem("mid", 74),
    ];
    const ranked = rankPatchItems(items);
    expect(ranked.map((i) => i.id)).toEqual(["top", "mid", "low"]);
  });

  it("preserves original input order when baseScore values tie", () => {
    const items = [
      makeItem("first-80", 80),
      makeItem("second-80", 80),
      makeItem("third-80", 80),
      makeItem("top-90", 90),
    ];
    const ranked = rankPatchItems(items);
    expect(ranked.map((i) => i.id)).toEqual([
      "top-90",
      "first-80",
      "second-80",
      "third-80",
    ]);
  });

  it("does not mutate the input array", () => {
    const items = [makeItem("b", 40), makeItem("a", 85)];
    const ranked = rankPatchItems(items);
    expect(ranked.map((i) => i.id)).toEqual(["a", "b"]);
    expect(items.map((i) => i.id)).toEqual(["b", "a"]);
  });
});
