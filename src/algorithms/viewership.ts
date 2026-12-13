/**
 * 뷰어쉽(체류시간·조회수) 측정 및 노출 순위 알고리즘 단일 설정.
 * ranking.ts, useFocusTracker.ts, worker.ts가 모두 이 파일만 참조합니다.
 */
export const VIEWERSHIP_CONFIG = {
  /** 조회 1회로 인정하기 위한 최소 체류 시간(초) */
  minFocusSeconds: 3,
  /** 단일 세션에서 항목당 누적 가능한 최대 체류 시간(초) */
  maxFocusSecondsPerSession: 120,
  /** 사용자 입력이 없을 때 체류 누적을 중단하는 유휴 기준(ms) */
  idleTimeoutMs: 30_000,
  /** 카드에서 포인터/포커스가 벗어난 뒤 하이라이트 해제 지연(ms) */
  focusFadeMs: 2_500,
  /** 스크롤 시 읽기 초점으로 간주하는 뷰포트 세로 비율 */
  viewportCenterRatio: 0.45,
  /** 스크롤 초점 탐색 대상이 되는 뷰포트 상단·하단 가시 비율 */
  viewportVisibleMinRatio: 0.1,
  viewportVisibleMaxRatio: 0.9,
  /** /api/focus 비콘 1회당 허용되는 최대 항목 수 (클라이언트도 동일 상한으로 청크 분할) */
  maxItemsPerBeacon: 50,
  /** /api/focus 요청 본문 최대 크기(bytes) */
  maxBeaconBodyBytes: 4096,
  /** 누적 체류시간(초) log10 가중치 */
  secondsLogWeight: 10,
  /** 누적 조회수 log10 가중치 */
  viewsLogWeight: 8,
} as const;
