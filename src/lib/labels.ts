import type { Category, PersonaGroup } from "./schema";

export const CATEGORY_LABEL: Record<Category, string> = {
  economy: "경제·메소",
  balance: "밸런스",
  bugfix_impact: "오류 수정",
  qol: "편의성",
  reward: "보상",
  bm: "캐시·BM",
  event_routine: "이벤트",
  cosmetic: "코디",
  pcbang: "PC방",
  archive: "기타",
};

export const CATEGORY_FILTER_ORDER: Array<{ id: Category | "all"; label: string }> = [
  { id: "all", label: "전체" },
  { id: "economy", label: "경제·메소" },
  { id: "balance", label: "밸런스" },
  { id: "bugfix_impact", label: "오류 수정" },
  { id: "qol", label: "편의성" },
  { id: "reward", label: "보상" },
  { id: "bm", label: "캐시·BM" },
  { id: "event_routine", label: "이벤트" },
  { id: "cosmetic", label: "코디" },
  { id: "pcbang", label: "PC방" },
];

export const PERSONA_FILTERS: Array<{
  id: PersonaGroup;
  label: string;
}> = [
  { id: "all", label: "전체" },
  { id: "single_world", label: "단일월드" },
  { id: "multi_world_boss", label: "멀티월드 보돌" },
  { id: "low_spec", label: "저스펙·메린이" },
  { id: "mid_spec", label: "중간스펙" },
  { id: "high_spec", label: "고스펙" },
  { id: "cosmetic", label: "코디 유저" },
];

export const PERSONA_GROUP_LABEL: Record<PersonaGroup, string> = {
  all: "전체",
  single_world: "단일월드",
  multi_world_boss: "멀티월드 보돌",
  low_spec: "저스펙·메린이",
  mid_spec: "중간스펙",
  high_spec: "고스펙",
  cosmetic: "코디 유저",
  job_specific: "직업",
};

export const IMPACT_LABEL: Record<
  "buff" | "nerf" | "neutral" | "mixed",
  { label: string; toneClass: string }
> = {
  buff: {
    label: "상향",
    toneClass: "text-emerald-400 border-emerald-400/30 bg-emerald-400/10",
  },
  nerf: {
    label: "하향",
    toneClass: "text-rose-400 border-rose-400/30 bg-rose-400/10",
  },
  mixed: {
    label: "복합",
    toneClass: "text-amber-300 border-amber-300/30 bg-amber-300/10",
  },
  neutral: {
    label: "변동없음",
    toneClass: "ui-ink-muted border-[var(--line)] bg-[var(--pill-bg)]",
  },
};

export function formatKrw(amount: number): string {
  return `${amount.toLocaleString("ko-KR")}원`;
}
