import { describe, expect, it } from "vitest";
import {
  comparePatchRecency,
  findActiveTestworldPatch,
  resolvePatchLifecycle,
  shouldPauseLiveSyncDuringTestWeek,
} from "@/lib/patchCycle";
import type { PatchIndexEntry } from "@/lib/schema";

const makeEntry = (
  id: string,
  server: "live" | "test",
  publishedAt: string,
): PatchIndexEntry => ({
  id,
  version: id.replace(/-(live|test)$/, ""),
  server,
  title: id,
  publishedAt,
  updatedAt: publishedAt,
  totalItems: 10,
});

describe("patchCycle weekly lifecycle & live sync pause", () => {
  const liveOld = makeEntry("1.2.421-live", "live", "2026-11-19");
  const testCurrent = makeEntry("1.2.209-test", "test", "2026-12-12");
  const liveNext = makeEntry("1.2.422-live", "live", "2026-12-17");

  it("detects active testworld week and transitions when new live arrives", () => {
    expect(findActiveTestworldPatch([liveOld, testCurrent])?.id).toBe(
      "1.2.209-test",
    );
    expect(findActiveTestworldPatch([liveOld, testCurrent, liveNext])).toBeNull();
    expect(findActiveTestworldPatch([liveOld])).toBeNull();
  });

  it("pauses old live sync during active testworld week, but allows new live or --force", () => {
    const paused = shouldPauseLiveSyncDuringTestWeek({
      fetchedLivePatchId: "1.2.421-live",
      fetchedLivePublishedAt: "2026-11-19",
      existingEntries: [liveOld, testCurrent],
    });
    expect(paused.paused).toBe(true);
    expect(paused.activeTestPatch?.id).toBe("1.2.209-test");

    const forced = shouldPauseLiveSyncDuringTestWeek({
      fetchedLivePatchId: "1.2.421-live",
      fetchedLivePublishedAt: "2026-11-19",
      existingEntries: [liveOld, testCurrent],
      force: true,
    });
    expect(forced.paused).toBe(false);

    const newLiveArrived = shouldPauseLiveSyncDuringTestWeek({
      fetchedLivePatchId: "1.2.422-live",
      fetchedLivePublishedAt: "2026-12-17",
      existingEntries: [liveOld, testCurrent],
    });
    expect(newLiveArrived.paused).toBe(false);
  });

  it("computes accurate periods and statuses across test week and live release", () => {
    const duringTestWeek = [liveOld, testCurrent];
    const testInfo = resolvePatchLifecycle(testCurrent, duringTestWeek);
    expect(testInfo).toMatchObject({
      status: "active",
      badgeLabel: "테섭 진행 중",
      periodLabel: "2026.12.12 ~ 진행 중",
      isCurrentMainWeek: true,
    });

    const liveStandingInfo = resolvePatchLifecycle(liveOld, duringTestWeek);
    expect(liveStandingInfo).toMatchObject({
      status: "live_standing",
      badgeLabel: "본섭 적용 중",
      periodLabel: "2026.11.19 ~ 차기 패치 전",
      isCurrentMainWeek: false,
    });

    const afterLiveRelease = [liveOld, testCurrent, liveNext];
    expect(resolvePatchLifecycle(liveNext, afterLiveRelease)).toMatchObject({
      status: "active",
      badgeLabel: "본섭 진행 중",
      periodLabel: "2026.12.17 ~ 진행 중",
      isCurrentMainWeek: true,
    });
    expect(resolvePatchLifecycle(testCurrent, afterLiveRelease)).toMatchObject({
      status: "ended",
      badgeLabel: "테섭 종료",
      periodLabel: "2026.12.12 ~ 2026.12.16",
      isCurrentMainWeek: false,
    });
    expect(resolvePatchLifecycle(liveOld, afterLiveRelease)).toMatchObject({
      status: "ended",
      badgeLabel: "종료",
      periodLabel: "2026.11.19 ~ 2026.12.16",
      isCurrentMainWeek: false,
    });
  });

  it("prefers live over test when publishedAt is identical", () => {
    const sameDayLive = makeEntry("1.2.422-live", "live", "2026-12-17");
    const sameDayTest = makeEntry("1.2.209-test", "test", "2026-12-17");
    const sorted = [sameDayTest, sameDayLive].sort(comparePatchRecency);
    expect(sorted.map((e) => e.id)).toEqual(["1.2.422-live", "1.2.209-test"]);
  });

  it("uses official testworld periodEnd for display and automatically resumes live sync once periodEnd passes", () => {
    const testWithPeriod: PatchIndexEntry = {
      ...testCurrent,
      periodEnd: "2026-12-17",
    };
    const entries = [liveOld, testWithPeriod];

    // 운영 기간 내(2026-12-16): 공식 종료일 표기 + 본섭 갱신 정지
    expect(
      resolvePatchLifecycle(testWithPeriod, entries, "2026-12-16"),
    ).toMatchObject({
      status: "active",
      badgeLabel: "테섭 진행 중",
      periodLabel: "2026.12.12 ~ 2026.12.17",
    });
    expect(
      shouldPauseLiveSyncDuringTestWeek({
        fetchedLivePatchId: "1.2.421-live",
        fetchedLivePublishedAt: "2026-11-19",
        existingEntries: entries,
        todayIso: "2026-12-16",
      }).paused,
    ).toBe(true);

    // 운영 기간 종료 후(2026-12-18): 테섭 종료 전환 + 본섭 갱신 재개
    expect(
      resolvePatchLifecycle(testWithPeriod, entries, "2026-12-18"),
    ).toMatchObject({
      status: "ended",
      badgeLabel: "테섭 종료",
      periodLabel: "2026.12.12 ~ 2026.12.17",
    });
    expect(
      shouldPauseLiveSyncDuringTestWeek({
        fetchedLivePatchId: "1.2.421-live",
        fetchedLivePublishedAt: "2026-11-19",
        existingEntries: entries,
        todayIso: "2026-12-18",
      }).paused,
    ).toBe(false);
  });
});
