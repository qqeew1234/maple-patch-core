import { describe, expect, it } from "vitest";
import { evaluateLiveVerification } from "@/lib/verifyLive";

const SHA = "bdbb2966e88f68f2248db8d19a9c6e6511e7b11c";

describe("evaluateLiveVerification", () => {
  it("passes when buildId, main page, and patch page all match", () => {
    const errors = evaluateLiveVerification({
      expectedSha: SHA,
      buildId: SHA,
      latestPatchId: "1.2.209-test",
      latestVersion: "1.2.209",
      mainHtml: `<a href="/patches/1.2.209-test">v1.2.209 테섭</a>`,
      patchPageStatus: 200,
    });

    expect(errors).toEqual([]);
  });

  it("flags the stale-deploy case where buildId is the trigger commit", () => {
    const errors = evaluateLiveVerification({
      expectedSha: SHA,
      buildId: "084ccc9cc6395802bd1680e69e785169d8b80115",
      latestPatchId: "1.2.209-test",
      latestVersion: "1.2.209",
      mainHtml: `<a href="/patches/1.2.421-live">v1.2.421 본섭</a>`,
      patchPageStatus: 404,
    });

    expect(errors).toHaveLength(4);
    expect(errors[0]).toContain("buildId");
    expect(errors[1]).toContain("/patches/1.2.209-test");
    expect(errors[2]).toContain("1.2.209");
    expect(errors[3]).toContain("404");
  });

  it("flags a missing expected SHA", () => {
    const errors = evaluateLiveVerification({
      expectedSha: "",
      buildId: SHA,
      latestPatchId: "1.2.209-test",
      latestVersion: "1.2.209",
      mainHtml: `/patches/1.2.209-test v1.2.209`,
      patchPageStatus: 200,
    });

    expect(errors).toEqual(["기대 커밋 SHA가 비어 있습니다."]);
  });
});
