import { describe, expect, it } from "vitest";
import { GameMaintenanceError } from "@/pipeline/fetcher";
import {
  assertNoItemCountRegression,
  evaluateCloudflareBlockFailure,
  evaluateCloudflareRecovery,
  normalizeCloudflareBlockState,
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

  it("defers transient Cloudflare 403 blocks for 1st & 2nd runs, fails on 3rd, and resets on recovery", () => {
    const now = "2026-12-17T03:00:00.000Z";
    const nowMs = Date.parse(now);

    expect(normalizeCloudflareBlockState(null, nowMs)).toEqual({ count: 0 });
    expect(
      normalizeCloudflareBlockState(
        { count: 2, lastAt: "2026-12-17T01:00:00.000Z" },
        nowMs,
        12,
      ),
    ).toEqual({ count: 2, lastAt: "2026-12-17T01:00:00.000Z" });
    // 12시간 초과한 오래된 차단 이력은 만료 처리
    expect(
      normalizeCloudflareBlockState(
        { count: 2, lastAt: "2026-12-16T10:00:00.000Z" },
        nowMs,
        12,
      ),
    ).toEqual({ count: 0 });

    const autoArgs = { latest: true, force: false };
    const step1 = evaluateCloudflareBlockFailure({
      args: autoArgs,
      stateFile: "/tmp/cf.json",
      prevState: { count: 0 },
      maxConsecutiveBlocks: 3,
      nowIso: now,
    });
    expect(step1.shouldDefer).toBe(true);
    expect(step1.dirty).toBe(true);
    expect(step1.nextState.count).toBe(1);

    const step2 = evaluateCloudflareBlockFailure({
      args: autoArgs,
      stateFile: "/tmp/cf.json",
      prevState: step1.nextState,
      maxConsecutiveBlocks: 3,
      nowIso: now,
    });
    expect(step2.shouldDefer).toBe(true);
    expect(step2.nextState.count).toBe(2);

    const step3 = evaluateCloudflareBlockFailure({
      args: autoArgs,
      stateFile: "/tmp/cf.json",
      prevState: step2.nextState,
      maxConsecutiveBlocks: 3,
      nowIso: now,
    });
    expect(step3.shouldDefer).toBe(false);
    expect(step3.dirty).toBe(true);
    expect(step3.nextState.count).toBe(3);

    // --force, 비 --latest, stateFile 미설정 시 즉시 실패(유예 안 함)
    expect(
      evaluateCloudflareBlockFailure({
        args: { latest: true, force: true },
        stateFile: "/tmp/cf.json",
        prevState: { count: 0 },
      }).shouldDefer,
    ).toBe(false);
    expect(
      evaluateCloudflareBlockFailure({
        args: { latest: false, force: false },
        stateFile: "/tmp/cf.json",
        prevState: { count: 0 },
      }).shouldDefer,
    ).toBe(false);
    expect(
      evaluateCloudflareBlockFailure({
        args: autoArgs,
        stateFile: undefined,
        prevState: { count: 0 },
      }).shouldDefer,
    ).toBe(false);

    // 정상 복구 시 이전 차단 이력이 있으면 0으로 리셋(dirty=true), 원래 0이면 dirty=false
    expect(
      evaluateCloudflareRecovery({
        stateFile: "/tmp/cf.json",
        prevState: { count: 2, lastAt: now },
        nowIso: now,
      }),
    ).toEqual({ nextState: { count: 0, lastAt: now }, dirty: true });
    expect(
      evaluateCloudflareRecovery({
        stateFile: "/tmp/cf.json",
        prevState: { count: 0 },
        nowIso: now,
      }),
    ).toEqual({ nextState: { count: 0 }, dirty: false });
  });
});
