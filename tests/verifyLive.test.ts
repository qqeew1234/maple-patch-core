import { describe, expect, it } from "vitest";
import {
  evaluateLiveVerification,
  type LiveVerificationInput,
} from "@/lib/verifyLive";

const SHA = "bdbb2966e88f68f2248db8d19a9c6e6511e7b11c";
const NEWER_SHA = "9999999999999999999999999999999999999999";
const OLDER_SHA = "084ccc9cc6395802bd1680e69e785169d8b80115";

const PASSING: LiveVerificationInput = {
  expectedSha: SHA,
  buildId: SHA,
  buildIdCoversExpected: true,
  server: "test",
  targetPatchId: "1.2.209-test",
  targetVersion: "1.2.209",
  targetTitle: "클라이언트 1.2.209 테스트월드 릴리즈",
  patchPageStatus: 200,
  patchPageHtml:
    "<title>v1.2.209 테섭 · 멮패치핵심</title><h1>클라이언트 1.2.209 테스트월드 릴리즈</h1>",
};

describe("evaluateLiveVerification", () => {
  it("passes when the live build is exactly the expected commit and the target page matches", () => {
    expect(evaluateLiveVerification(PASSING)).toEqual([]);
  });

  it("passes when another workflow already deployed a newer commit containing ours", () => {
    const errors = evaluateLiveVerification({
      ...PASSING,
      buildId: NEWER_SHA,
      buildIdCoversExpected: true,
    });

    expect(errors).toEqual([]);
  });

  it("passes on content checks when ancestry cannot be determined", () => {
    const errors = evaluateLiveVerification({
      ...PASSING,
      buildId: NEWER_SHA,
      buildIdCoversExpected: null,
    });

    expect(errors).toEqual([]);
  });

  it("flags a stale live build that predates the expected commit", () => {
    const errors = evaluateLiveVerification({
      ...PASSING,
      buildId: OLDER_SHA,
      buildIdCoversExpected: false,
      patchPageStatus: 404,
      patchPageHtml: "<title>404</title>",
    });

    expect(errors.some((e) => e.includes("오래된 빌드"))).toBe(true);
    expect(errors.some((e) => e.includes("404"))).toBe(true);
    expect(errors.some((e) => e.includes("제목"))).toBe(true);
  });

  it("flags a stale revision page whose title no longer matches the target patch", () => {
    const errors = evaluateLiveVerification({
      ...PASSING,
      patchPageHtml:
        "<title>v1.2.209 테섭 · 멮패치핵심</title><h1>이전 버전 제목</h1>",
    });

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("클라이언트 1.2.209 테스트월드 릴리즈");
  });

  it("flags a missing expected SHA", () => {
    const errors = evaluateLiveVerification({
      ...PASSING,
      expectedSha: "",
    });

    expect(errors).toEqual(["기대 커밋 SHA가 비어 있습니다."]);
  });
});
