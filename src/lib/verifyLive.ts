export interface LiveVerificationInput {
  expectedSha: string;
  buildId: string | null;
  /**
   * 라이브 buildId가 기대 커밋을 포함(동일하거나 후손)하는지 여부.
   * true: 다른 워크플로가 더 최신 커밋을 배포한 경우를 포함해 통과.
   * false: 라이브가 기대 커밋보다 오래된 빌드.
   * null: git 이력으로 판정 불가(내용 검사로 대체).
   */
  buildIdCoversExpected: boolean | null;
  server: "live" | "test";
  targetPatchId: string;
  targetVersion: string;
  targetTitle: string;
  patchPageStatus: number;
  patchPageHtml: string;
}

/**
 * 방금 갱신한 서버의 대상 패치가 라이브에 반영됐는지 검증합니다.
 * 다른 서버 워크플로가 먼저 배포해 라이브 SHA가 기대 커밋보다 앞서 있어도
 * 오탐 실패하지 않도록, SHA 정확 일치 대신 "기대 커밋을 포함하는 빌드인지"와
 * 대상 패치 페이지 내용을 기준으로 판단합니다.
 */
export function evaluateLiveVerification(
  input: LiveVerificationInput,
): string[] {
  const errors: string[] = [];

  if (!input.expectedSha) {
    errors.push("기대 커밋 SHA가 비어 있습니다.");
  }

  if (!input.buildId) {
    errors.push("라이브 buildId가 없습니다.");
  } else if (input.buildIdCoversExpected === false) {
    errors.push(
      `라이브 buildId(${input.buildId})가 배포 커밋(${input.expectedSha})보다 오래된 빌드입니다.`,
    );
  }

  if (!input.targetPatchId) {
    errors.push("대상 패치 ID가 비어 있습니다.");
  }

  if (input.patchPageStatus !== 200) {
    errors.push(
      `대상 패치 페이지(/patches/${input.targetPatchId}/) 응답이 ${input.patchPageStatus}입니다.`,
    );
  }

  const serverLabel = input.server === "live" ? "본섭" : "테섭";
  const expectedHeading = `v${input.targetVersion} ${serverLabel}`;
  if (!input.patchPageHtml.includes(expectedHeading)) {
    errors.push(
      `대상 패치 페이지에 제목(${expectedHeading})이 없습니다.`,
    );
  }
  if (input.targetTitle && !input.patchPageHtml.includes(input.targetTitle)) {
    errors.push(
      `대상 패치 페이지에 패치 제목(${input.targetTitle})이 없습니다.`,
    );
  }

  return errors;
}
