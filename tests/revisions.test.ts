import { describe, expect, it } from "vitest";
import { FilePatchRepository } from "@/lib/repository";
import {
  extractLatestRevisionDate,
  extractRevisionDateIso,
  inferRevisionKind,
  resolveItemRevisionMap,
  resolvePatchUpdatedAt,
} from "@/lib/revisions";

describe("revisions helper", () => {
  it("extracts Korean, ISO, and fallback-year short dates and selects the latest", () => {
    expect(
      extractRevisionDateIso(
        "12/3(목) 손자국메달 이벤트 내용이 추가되었습니다.(2026년 12월 3일(목) 오전 10시 수정)",
      ),
    ).toBe("2026-12-03");
    expect(
      extractRevisionDateIso("11/24(화) 코스모 확성기 월드 범위 수정", "2026"),
    ).toBe("2026-11-24");
    expect(
      extractLatestRevisionDate([
        "(2026년 11월 24일(화) 오후 12시 45분 수정)",
        "(2026년 12월 3일(목) 오전 10시 수정)",
      ]),
    ).toBe("2026-12-03");
  });

  it("distinguishes added vs modified revisions accurately", () => {
    expect(
      inferRevisionKind("12/3(목) 오전 10시 손자국메달 이벤트 내용 추가됨"),
    ).toBe("added");
    expect(
      inferRevisionKind(
        "11/24(화) 코스모 확성기 월드 범위 수정: 전체 월드 → 옥션 동일 그룹",
      ),
    ).toBe("modified");
    expect(inferRevisionKind("텍스트 무관", "added")).toBe("added");
  });

  it("matches live-synced 1.2.421-live diff_from_prev entries to corresponding items without false positives", async () => {
    const repo = new FilePatchRepository();
    const patch = await repo.getPatchById("1.2.421-live");
    expect(patch).not.toBeNull();

    const map = resolveItemRevisionMap(patch!);
    expect(map.get("handprint-medal")).toMatchObject({
      kind: "added",
      dateIso: "2026-12-03",
      dateShort: "12/03",
    });
    expect(map.get("cosmo-megaphone")).toMatchObject({
      kind: "modified",
      dateIso: "2026-11-24",
      dateShort: "11/24",
    });

    // Unrelated items must not be falsely matched
    expect(map.has("skill-changes-bowmaster")).toBe(false);
    expect(map.has("boss-crystal-limit")).toBe(false);

    // Real official latest revision date should override ingest run date
    expect(resolvePatchUpdatedAt(patch!)).toBe("2026-12-03");
  });
});
