export const BUILD_ID =
  // 배포 워크플로가 실제 체크아웃한 커밋을 명시합니다. sync-patches 경유 배포에서는
  // GITHUB_SHA가 트리거 커밋(수집 전 SHA)이라 데이터 커밋과 빌드 ID가 어긋납니다.
  process.env.BUILD_COMMIT_SHA ||
  process.env.WORKERS_CI_COMMIT_SHA ||
  process.env.CF_PAGES_COMMIT_SHA ||
  process.env.GITHUB_SHA ||
  String(Date.now());
