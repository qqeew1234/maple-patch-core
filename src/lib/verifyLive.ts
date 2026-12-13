export interface LiveVerificationInput {
  expectedSha: string;
  buildId: string | null;
  latestPatchId: string;
  latestVersion: string;
  mainHtml: string;
  patchPageStatus: number;
}

/**
 * 배포된 라이브 페이지가 기대 커밋의 데이터와 일치하는지 검증합니다.
 * 워크플로 성공만으로는 확인되지 않던 "조용한 미반영"(예: 트리거 SHA로 빌드)을 잡기 위함입니다.
 */
export function evaluateLiveVerification(input: LiveVerificationInput): string[] {
  const errors: string[] = [];

  if (!input.expectedSha) {
    errors.push("기대 커밋 SHA가 비어 있습니다.");
  } else if (input.buildId !== input.expectedSha) {
    errors.push(
      `라이브 buildId(${input.buildId ?? "없음"})가 배포 커밋(${input.expectedSha})과 일치하지 않습니다.`,
    );
  }

  const expectedLink = `/patches/${input.latestPatchId}`;
  if (!input.mainHtml.includes(expectedLink)) {
    errors.push(
      `메인 페이지에 최신 패치 링크(${expectedLink})가 없습니다.`,
    );
  }
  if (!input.mainHtml.includes(input.latestVersion)) {
    errors.push(
      `메인 페이지에 최신 버전(v${input.latestVersion})이 없습니다.`,
    );
  }

  if (input.patchPageStatus !== 200) {
    errors.push(
      `최신 패치 페이지(/patches/${input.latestPatchId}/) 응답이 ${input.patchPageStatus}입니다.`,
    );
  }

  return errors;
}
