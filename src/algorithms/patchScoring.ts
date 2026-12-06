import type { Category, PatchItem } from "../lib/schema";

/**
 * 업데이트 패치 요약·분류 및 기본 중요도(baseScore) 채점 정책 단일 설정.
 * prompt.ts(LLM 채점 기준표)와 validator.ts(최소 안전망)가 모두 이 파일만 참조합니다.
 */

export interface CategoryClassificationRule {
  category: Category;
  label: string;
  criteria: string;
}

export const CATEGORY_CLASSIFICATION_RULES: readonly CategoryClassificationRule[] = [
  {
    category: "economy",
    label: "경제",
    criteria: "경매장(옥션)·거래·시세·할인·마일리지 등 인게임 경제 시스템 변경",
  },
  {
    category: "meso",
    label: "메소",
    criteria: "결정석·필드 드롭·유니온 메소박스 등 메소 직접 수급·소모·차감 변경",
  },
  {
    category: "balance",
    label: "밸런스",
    criteria: "직업 스킬 퍼뎀·타수·쿨타임·선후딜·구조 개선 등 전투 밸런스 조정",
  },
  {
    category: "bugfix_impact",
    label: "오류 수정",
    criteria: "전투 수치·생존·클라이언트 튕김·보스 패턴·메소/옥션 환불에 영향 주는 오류 수정",
  },
  {
    category: "qol",
    label: "편의성",
    criteria: "UI·동선·시간 단축·프리셋·전투분석 등 플레이 편의 개선",
  },
  {
    category: "reward",
    label: "보상",
    criteria: "솔 에르다·조각·상급 EXP·큐브 등 핵심 성장 재화 지급(단독 보상 중심)",
  },
  {
    category: "cash",
    label: "캐시",
    criteria: "넥슨캐시·캐시샵·마일리지 결제·캐시 아이템 등 캐시 상품 및 기능 변경",
  },
  {
    category: "bm",
    label: "BM",
    criteria: "유료 패스·확률형 상자·누적 결제 천장·마일스톤 등 과금 비즈니스 모델 구조",
  },
  {
    category: "event_routine",
    label: "이벤트",
    criteria: "출석·사냥 미션·코인샵·미니게임 등 기간 한정 이벤트 진행/동선",
  },
  {
    category: "cosmetic",
    label: "코디",
    criteria: "외형·헤어/성형·염색·교환 가능 여부 등 치장 정보 중심 항목",
  },
  {
    category: "pcbang",
    label: "PC방",
    criteria: "프리미엄 PC방 접속 시간·누적 보상 전용 항목",
  },
  {
    category: "archive",
    label: "기타",
    criteria: "수치·메커니즘 변화 없는 단순 이펙트·툴팁·스토리·기타 안내",
  },
] as const;

export interface ImportanceTierRule {
  range: string;
  label: string;
  description: string;
}

export const IMPORTANCE_TIERS: readonly ImportanceTierRule[] = [
  {
    range: "80~95",
    label: "최상위 핵심",
    description:
      "메소·재화 수급처 축소 및 삭제, 기존 할인/파츠 폐지, 전투 수치·생존·환불에 직결되는 오류 수정, 주요 직업 밸런스 조정",
  },
  {
    range: "60~79",
    label: "주요 변화",
    description:
      "1티어 성장 재화(솔 에르다/조각, 상급 EXP, 큐브), 실전 구조 개선 밸패, 시간 단축 편의성, 유료 BM 천장 비용",
  },
  {
    range: "40~59",
    label: "일반 업데이트",
    description: "이벤트 동선, 코디·치장, PC방 보상",
  },
  {
    range: "10~34",
    label: "단순 참고",
    description: "수치·메커니즘 변화 없는 이펙트 수정, 툴팁 정리, 스토리 콘텐츠",
  },
] as const;

export const BUGFIX_PROMOTION = {
  minBaseScore: 75,
  targetCategory: "bugfix_impact" as const,
  keywords: [
    "타수",
    "발동",
    "크리티컬 확률",
    "최종 데미지",
    "스킬 해제",
    "부활",
    "클라이언트 종료",
    "튕김",
    "보스 패턴",
    "메소",
    "옥션",
    "환불",
    "오차감",
  ] as const,
} as const;

export const EXTRACTION_RULES: readonly string[] = [
  `[밸런스 이중 판정]: 단발 퍼뎀×타수 이론 총합 변화율(theoretical_damage_delta_pct)과 별개로 시전/생성 시간 단축, 선후딜, 즉발화, 사출기 발동 보전 여부를 structural_tags에 추출하세요.`,
  `[오류 수정 필터]: 오류 수정 섹션에 '${BUGFIX_PROMOTION.keywords.join(", ")}'이 포함되면 categories에 "${BUGFIX_PROMOTION.targetCategory}"를 포함시키고 baseScore를 ${BUGFIX_PROMOTION.minBaseScore} 이상으로 부여하세요.`,
  `[제약 조건 분리]: 괄호·각주의 '메포 불가, 교환 불가, 카르마, 기간제, 염색 불가, 추경 미적용, 당일 완료 버튼 클릭 필수' 등을 warnings[]에 짧은 사실 문구로 분리하세요.`,
  `[BM 총비용 산출]: 유료 상품은 단가와 누적 보상 최대 횟수 기준 총액(unit_price × max_milestone_count = max_milestone_total)을 bm_cost_breakdown에 기재하세요.`,
  `[대상별 영향]: 단일월드, 멀티월드 보돌, 저스펙·메린이, 중간스펙, 고스펙, 코디 유저, 특정 직업별로 persona_impacts를 작성하세요.`,
  `[삭제·종료 병기 & Diff]: '종료, 삭제, 축소, 페널티'가 있으면 제목에 사실 그대로 병기하고, 이전 버전 원문이 주어지면 변경점을 diff_from_prev에 정리하세요.`,
  `[제목 간결화 & 가격 조건 분리]: 제목(title)에는 핵심 주제명만 간결하게 적고 괄호 안에 스킬 수치·세부 목록을 나열하지 마세요(예: '보우마스터 스킬 하향', '윈드브레이커 볼텍스 스피어 개편'). 캐시·BM 상품의 짧은 가격·결제 조건 태그(예: '누적 보상 풀수령 총 247,500원', '49,800원 · 메포 불가')만 subtitle 필드에 개조식으로 기재하고, 서술형 문장은 summary나 details에 작성하세요.`,
  `[원자적 항목 분리 — 1 주제 · 1 대상군]: 영향 대상(직업·유저군)이나 시스템 도메인이 서로 다른 변경점은 절대 하나의 카드에 억지로 묶지 말고 개별 항목으로 분리하세요(예: 필드 메소 페널티 / 유니온 메소박스 종료 / 마일리지 30% 할인 종료는 각각 별도 카드, 옥션 환불 / 메르세데스 오류 / 다크나이트 오류 / 키다운 튕김도 각각 별도 카드).`,
  `[다중 태그 독립 분류]: 하나의 항목이 두 개 이상의 카테고리에 해당하면 카테고리를 하나로 묶지 말고 해당하는 태그를 모두 categories 배열에 중복 없이 넣으세요(예: 결정석 판매 제한 → ["economy", "meso"], 마일리지 시스템 종료 → ["economy", "cash"], 넥슨캐시 유료 패스/확률형 상자 → ["cash", "bm"], 단순 캐시 아이템 기능 변경 → ["cash"]).`,
] as const;

/**
 * 뷰어쉽(체류·조회)과 무관하게 순수 기본 중요도(baseScore) 내림차순으로 정렬합니다.
 */
export function sortPatchItemsByBaseScore(items: PatchItem[]): PatchItem[] {
  return [...items].sort((a, b) => b.baseScore - a.baseScore);
}
