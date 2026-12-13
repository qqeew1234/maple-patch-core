import {
  CATEGORY_LABEL,
  IMPACT_LABEL,
  PERSONA_GROUP_LABEL,
  formatKrw,
  formatStructuralTag,
  personaWhoLabel,
  revisionKindLabel,
} from "../lib/labels";
import type { ResolvedItemRevision } from "./revisions";
import type { PatchSummary } from "../lib/schema";

/**
 * Client-side patch search: whitespace-insensitive multi-token AND matching
 * over weighted fields, Hangul choseong (initial jamo) matching, and a
 * curated job-abbreviation alias map. All pure functions — the index is
 * precomputed once per patch and matching is a substring scan (items are
 * small per patch, so no external fuzzy library is needed).
 */

const CHOSEONG = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const CHOSEONG_SET = new Set(Array.from(CHOSEONG));

/** Lowercase and strip whitespace / common separators so spacing variants match. */
export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s·,\./\-()\[\]{}'"'‘’“”~:;!?]/g, "");
}

/**
 * Decompose Hangul syllables to their initial jamo (choseong), keeping
 * standalone jamo and alphanumerics. E.g. "보우마스터" -> "ㅂㅇㅁㅅㅌ".
 */
export function decomposeChoseong(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 0xac00 && code <= 0xd7a3) {
      out += CHOSEONG[Math.floor((code - 0xac00) / 588)];
    } else if (CHOSEONG_SET.has(ch)) {
      out += ch;
    } else if (/[a-z0-9]/i.test(ch)) {
      out += ch.toLowerCase();
    }
  }
  return out;
}

function hasChoseong(token: string): boolean {
  return Array.from(token).some((ch) => CHOSEONG_SET.has(ch));
}

function isPureChoseong(token: string): boolean {
  const chars = Array.from(token);
  return chars.length > 0 && chars.every((ch) => CHOSEONG_SET.has(ch));
}

/** Ordered (not necessarily contiguous) subsequence check, for pure-jamo
 * queries like "ㅂㅁ" which abbreviate "보마" inside "보우마스터". */
function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0;
  for (const ch of haystack) {
    if (ch === needle[i]) i += 1;
    if (i >= needle.length) return true;
  }
  return i >= needle.length;
}

/** Split the query on whitespace and normalize each token. */
export function tokenizeSearchQuery(query: string): string[] {
  return query
    .split(/\s+/)
    .map(normalizeSearchText)
    .filter(Boolean);
}

/**
 * Job / term abbreviation aliases (normalized key -> canonical term as it
 * appears in patch text). Identity entries for full names are included so
 * the list doubles as the canonical job vocabulary.
 */
export const JOB_ALIASES: Record<string, string> = {
  보마: "보우마스터",
  윈브: "윈드브레이커",
  나로: "나이트로드",
  섀도: "섀도어",
  듀블: "듀얼블레이드",
  불독: "아크메이지(불,독)",
  썬콜: "아크메이지(썬,콜)",
  닼나: "다크나이트",
  팔라: "팔라딘",
  패파: "패스파인더",
  소마: "소울마스터",
  플위: "플레임위자드",
  나워: "나이트워커",
  메르: "메르세데스",
  루미: "루미너스",
  데벤: "데몬어벤져",
  데슬: "데몬슬레이어",
  배메: "배틀메이지",
  와헌: "와일드헌터",
  엔버: "엔젤릭버스터",
  카인: "카인",
  칼리: "칼리",
  일리움: "일리움",
  카데나: "카데나",
  호영: "호영",
  라라: "라라",
  아델: "아델",
  블래: "블래스터",
  메카: "메카닉",
  제논: "제논",
  은월: "은월",
  신궁: "신궁",
  미하: "미하일",
  키네: "키네시스",
  아란: "아란",
  에반: "에반",
  스트: "스트라이커",
  캐논: "캐논슈터",
  카이저: "카이저",
  바이퍼: "바이퍼",
  메포: "메이플포인트",
};

export interface SearchField {
  weight: number;
  /** Normalized text (lowercase, separators stripped). */
  text: string;
  /** Choseong decomposition of the same text. */
  choseong: string;
}

export interface SearchIndexEntry {
  /** Normalized title / summary, used for phrase bonuses. */
  title: string;
  summary: string;
  fields: SearchField[];
}

export type SearchIndex = Map<string, SearchIndexEntry>;

function addField(
  fields: SearchField[],
  weight: number,
  ...texts: Array<string | undefined | null>
) {
  const joined = texts.filter(Boolean).join(" ");
  const text = normalizeSearchText(joined);
  if (!text) return;
  fields.push({ weight, text, choseong: decomposeChoseong(joined) });
}

/** Precompute the weighted, normalized search index for every patch item. */
export function buildSearchIndex(
  patch: PatchSummary,
  revisionMap: Map<string, ResolvedItemRevision>,
): SearchIndex {
  const index: SearchIndex = new Map();

  for (const item of patch.items) {
    const fields: SearchField[] = [];

    addField(fields, 100, item.title);
    if (item.balance_analysis) {
      addField(
        fields,
        60,
        item.balance_analysis.job,
        item.balance_analysis.skill,
      );
    }
    if (item.subtitle) addField(fields, 50, item.subtitle);
    addField(fields, 35, item.summary);
    addField(fields, 25, ...item.details);

    for (const pi of item.persona_impacts) {
      addField(
        fields,
        20,
        personaWhoLabel(pi),
        PERSONA_GROUP_LABEL[pi.group],
        IMPACT_LABEL[pi.impact].label,
        pi.reason,
      );
    }

    addField(fields, 15, ...item.warnings);

    addField(
      fields,
      10,
      ...item.categories.flatMap((cat) => [cat, CATEGORY_LABEL[cat]]),
    );

    if (item.balance_analysis) {
      const pct = item.balance_analysis.theoretical_damage_delta_pct;
      addField(
        fields,
        10,
        item.balance_analysis.verdict,
        ...item.balance_analysis.structural_tags.map(formatStructuralTag),
        pct !== null ? `${pct > 0 ? "+" : ""}${pct}%` : "",
      );
    }

    if (item.bm_cost_breakdown) {
      const bm = item.bm_cost_breakdown;
      addField(
        fields,
        10,
        bm.item_name,
        bm.auction_note,
        formatKrw(bm.max_milestone_total),
        formatKrw(bm.unit_price),
        String(bm.max_milestone_total),
        String(bm.unit_price),
        bm.maple_point_allowed ? "메포 가능" : "메포 불가",
        bm.tradable ? "거래 가능" : "교환 불가",
      );
    }

    if (item.cosmetic_meta) {
      const cm = item.cosmetic_meta;
      addField(
        fields,
        10,
        cm.shared_scope,
        cm.dyeable ? "염색 가능" : "염색 불가",
        cm.tradable ? "거래 가능" : "교환 불가",
      );
    }

    const revision = revisionMap.get(item.id);
    addField(
      fields,
      10,
      item.diff_from_prev,
      revision?.text,
      revision ? revisionKindLabel(revision.kind) : "",
      revision?.dateShort,
    );

    index.set(item.id, {
      title: normalizeSearchText(item.title),
      summary: normalizeSearchText(item.summary),
      fields,
    });
  }

  return index;
}

function matchFieldWeight(token: string, field: SearchField): number {
  if (field.text.includes(token)) return field.weight;

  const alias = JOB_ALIASES[token];
  if (alias && field.text.includes(normalizeSearchText(alias))) {
    return field.weight;
  }

  if (isPureChoseong(token)) {
    // Bare jamo queries ("ㅂㅁ") abbreviate syllables, so match as an
    // ordered subsequence of the field's choseong string.
    if (token.length >= 2 && isSubsequence(token, field.choseong)) {
      return field.weight * 0.5;
    }
    return 0;
  }

  if (hasChoseong(token)) {
    const choseong = decomposeChoseong(token);
    if (choseong.length >= 2 && field.choseong.includes(choseong)) {
      return field.weight * 0.5;
    }
  }

  return 0;
}

/**
 * Filter items by multi-token AND matching and rank by weighted score
 * (title matches first), falling back to the incoming order on ties.
 * An empty query returns the items in their original order.
 */
export function searchItems<T extends { id: string }>(
  items: readonly T[],
  query: string,
  index: SearchIndex,
): T[] {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return [...items];

  const phrase = normalizeSearchText(query);
  const scored: Array<{ item: T; score: number; order: number }> = [];

  items.forEach((item, order) => {
    const entry = index.get(item.id);
    if (!entry) return;

    let total = 0;
    for (const token of tokens) {
      let best = 0;
      for (const field of entry.fields) {
        const w = matchFieldWeight(token, field);
        if (w > best) best = w;
      }
      if (best === 0) return; // AND semantics: every token must hit somewhere
      total += best;
    }

    if (phrase) {
      if (entry.title.includes(phrase)) total += 50;
      if (entry.summary.includes(phrase)) total += 20;
    }

    scored.push({ item, score: total, order });
  });

  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  return scored.map((s) => s.item);
}
