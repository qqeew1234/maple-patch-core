import { describe, expect, it } from "vitest";
import { GameMaintenanceError } from "@/pipeline/fetcher";
import {
  assertNoItemCountRegression,
  parseArgs,
  shouldDeferForMaintenance,
  validateNoticeUrlForServer,
} from "../scripts/ingest";

describe("ingest CLI argument validation", () => {
  it("accepts well-formed version/prev/date arguments", () => {
    const args = parseArgs([
      "--latest",
      "--version",
      "1.2.421",
      "--prev",
      "1.2.420-live",
      "--date",
      "2026-11-19",
      "--server",
      "live",
    ]);
    expect(args.version).toBe("1.2.421");
    expect(args.prev).toBe("1.2.420-live");
    expect(args.publishedAt).toBe("2026-11-19");
    expect(args.dateExplicit).toBe(true);
  });

  it("rejects path-traversal prev ids and malformed versions/dates", () => {
    expect(() => parseArgs(["--latest", "--prev", "../secret"])).toThrow(
      /--prev/,
    );
    expect(() => parseArgs(["--latest", "--version", "1.2.421/../evil"])).toThrow(
      /--version/,
    );
    expect(() => parseArgs(["--latest", "--date", "2026-13-40"])).toThrow(
      /--date/,
    );
  });

  it("keeps manual live and test notice URLs on their matching server", () => {
    expect(() =>
      validateNoticeUrlForServer(
        "https://maplestory.nexon.com/news/update/816",
        "live",
      ),
    ).not.toThrow();
    expect(() =>
      validateNoticeUrlForServer(
        "https://maplestory.nexon.com/testworld/news/all/211",
        "test",
      ),
    ).not.toThrow();
    expect(() =>
      validateNoticeUrlForServer(
        "https://maplestory.nexon.com/news/update/816",
        "test",
      ),
    ).toThrow(/일치하지 않습니다/);
    expect(() =>
      validateNoticeUrlForServer(
        "https://maplestory.nexon.com/testworld/news/all/211",
        "live",
      ),
    ).toThrow(/일치하지 않습니다/);
    expect(() =>
      validateNoticeUrlForServer("https://example.com/news/update/816", "live"),
    ).toThrow(/maplestory\.nexon\.com/);
  });

  it("blocks severe item count regressions unless --force is set", () => {
    expect(() => assertNoItemCountRegression(34, 5, false)).toThrow(
      /항목 수 급감 감지/,
    );
    expect(() => assertNoItemCountRegression(34, 5, true)).not.toThrow();
    expect(() => assertNoItemCountRegression(34, 20, false)).not.toThrow();
    expect(() => assertNoItemCountRegression(6, 2, false)).not.toThrow();
  });

  it("defers only non-forced live --latest runs when GameMaintenanceError occurs", () => {
    const maintErr = new GameMaintenanceError(
      new Error("OPENAPI00010"),
      new Error("403"),
    );

    expect(
      shouldDeferForMaintenance(
        { server: "live", latest: true, force: false },
        maintErr,
      ),
    ).toBe(true);
    expect(
      shouldDeferForMaintenance(
        { server: "live", latest: true, force: true },
        maintErr,
      ),
    ).toBe(false);
    expect(
      shouldDeferForMaintenance(
        { server: "test", latest: true, force: false },
        maintErr,
      ),
    ).toBe(false);
    expect(
      shouldDeferForMaintenance(
        { server: "live", latest: true, force: false },
        new Error("generic failure"),
      ),
    ).toBe(false);
  });
});
