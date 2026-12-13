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
  /** 페이지 진입 직후 첫 인터랙션 전 자동 포커스 적립을 유예하는 시간(ms) */
  initialGraceMs: 2_000,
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

  // --- 베이지안 상대 랭킹 파라미터 (ranking.ts) ---
  /** 콜드스타트 신뢰도 감쇠 기준 조회수: conf = v / (v + coldStartViewsK) */
  coldStartViewsK: 30,
  /** 상대 인기도 계산 시 패치 중앙값 조회수의 하한 */
  medianViewsFloor: 20,
  /** 패치 내 상대 조회 인기도 상한 */
  relativePopCap: 2.5,
  /** 상대 조회 인기도 가중치 */
  relativePopWeight: 6.0,
  /** 평균 체류시간 베이지안 스무딩 강도 */
  dwellSmoothingM: 15,
  /** 텍스트 길이 기반 기대 체류시간 대비 비율 상한 */
  dwellRatioCap: 1.6,
  /** 체류 비율 가중치 */
  dwellRatioWeight: 4.5,
  /** 기대 체류시간 추정 상수: clamp(base + charCount / charsPerSecond, min, max) */
  expectedDwellBaseSec: 5,
  expectedDwellCharsPerSec: 25,
  expectedDwellMinSec: 8,
  expectedDwellMaxSec: 40,
} as const;
