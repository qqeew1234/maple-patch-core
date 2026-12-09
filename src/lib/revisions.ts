import type { DiffEntry, PatchItem, PatchSummary, RevisionKind } from "./schema";

export type { RevisionKind };

export interface ResolvedDiffMeta {
  kind: RevisionKind;
  dateIso: string | null;
  dateShort: string | null;
}

export interface ResolvedItemRevision {
  kind: RevisionKind;
  dateIso: string | null;
  dateShort: string | null;
  text: string;
}

const KR_DATE_RE = /(20\d{2})년\s*(\d{1,2})월\s*(\d{1,2})일/g;
const ISO_DATE_RE = /(20\d{2})-(\d{1,2})-(\d{1,2})/g;
const SHORT_SLASH_DATE_RE = /(?:^|[^\d])(\d{1,2})\/(\d{1,2})(?:\([월화수목금토일]\))?(?=[^\d]|$)/g;

const MODIFIED_SIGNAL_RE = /수정|변경|축소|삭제|하향|상향|철회|보정/;

const DIFF_MATCH_STOPWORDS = new Set([
  "이벤트",
  "내용",
  "추가",
  "추가됨",
  "수정",
  "수정됨",
  "변경",
  "변경됨",
  "안내",
  "보상",
  "아이템",
  "오전",
  "오후",
  "월드",
  "그룹",
  "범위",
  "전체",
  "동일",
  "메이플",
  "메이플스토리",
  "옥션",
  "스킬",
  "패치",
  "업데이트",
  "판매",
  "종료",
  "제한",
  "관련",
  "문구",
  "삭제",
  "사항",
  "기능",
  "적용",
  "개선",
  "오류",
  "기간",
  "대상",
  "지급",
  "가능",
  "불가",
]);

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toValidIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function extractAllRevisionDates(
  text: string,
  fallbackYear?: string,
): string[] {
  const found = new Set<string>();

  for (const m of text.matchAll(KR_DATE_RE)) {
    const iso = toValidIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (iso) found.add(iso);
  }
  for (const m of text.matchAll(ISO_DATE_RE)) {
    const iso = toValidIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (iso) found.add(iso);
  }

  if (found.size === 0 && fallbackYear && /^20\d{2}$/.test(fallbackYear)) {
    const yearNum = Number(fallbackYear);
    for (const m of text.matchAll(SHORT_SLASH_DATE_RE)) {
      const iso = toValidIsoDate(yearNum, Number(m[1]), Number(m[2]));
      if (iso) found.add(iso);
    }
  }

  return [...found].sort();
}

export function extractRevisionDateIso(
  text: string,
  fallbackYear?: string,
): string | null {
  const dates = extractAllRevisionDates(text, fallbackYear);
  return dates.length > 0 ? dates[dates.length - 1] : null;
}

export function extractLatestRevisionDate(
  texts: string[],
  fallbackYear?: string,
): string | null {
  const all = new Set<string>();
  for (const text of texts) {
    for (const d of extractAllRevisionDates(text, fallbackYear)) {
      all.add(d);
    }
  }
  if (all.size === 0) return null;
  return [...all].sort().at(-1) ?? null;
}

export function formatShortMonthDay(dateIso: string | null): string | null {
  if (!dateIso) return null;
  const m = dateIso.match(/^20\d{2}-(\d{2})-(\d{2})$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

export function inferRevisionKind(
  text: string,
  explicit?: RevisionKind,
): RevisionKind {
  if (explicit) return explicit;
  if (text.includes("추가") && !MODIFIED_SIGNAL_RE.test(text)) {
    return "added";
  }
  return "modified";
}

export function resolveDiffMeta(
  diff: DiffEntry,
  fallbackYear?: string,
): ResolvedDiffMeta {
  const combined = `${diff.summary} ${diff.detail}`;
  const kind = inferRevisionKind(combined, diff.changeType);
  const explicitDate =
    diff.updatedAt && /^20\d{2}-\d{2}-\d{2}$/.test(diff.updatedAt)
      ? diff.updatedAt
      : null;
  const dateIso =
    explicitDate ?? extractRevisionDateIso(combined, fallbackYear);

  return {
    kind,
    dateIso,
    dateShort: formatShortMonthDay(dateIso),
  };
}

function extractSubjectTokens(summary: string): string[] {
  const cleaned = summary
    .replace(/20\d{2}년\s*\d{1,2}월\s*\d{1,2}일(?:\([월화수목금토일]\))?/g, " ")
    .replace(/20\d{2}-\d{1,2}-\d{1,2}/g, " ")
    .replace(/\d{1,2}\/\d{1,2}(?:\([월화수목금토일]\))?/g, " ")
    .replace(/\d+시(?:\s*\d+분)?/g, " ")
    .replace(/[^가-힣a-zA-Z0-9\s]/g, " ");

  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const raw of cleaned.split(/\s+/)) {
    const token = raw.trim();
    if (token.length < 2) continue;
    if (/^\d+$/.test(token)) continue;
    if (DIFF_MATCH_STOPWORDS.has(token)) continue;
    if (!seen.has(token)) {
      seen.add(token);
      tokens.push(token);
    }
  }
  return tokens;
}

export function doesDiffMatchItemTitle(
  diffSummary: string,
  itemTitle: string,
): boolean {
  const tokens = extractSubjectTokens(diffSummary);
  if (tokens.length === 0) return false;

  const compactTitle = itemTitle.replace(/\s+/g, "").toLowerCase();
  let matchedCount = 0;
  let matchedLongCompound = false;

  for (const token of tokens) {
    const compactToken = token.replace(/\s+/g, "").toLowerCase();
    if (!compactTitle.includes(compactToken)) continue;
    matchedCount++;
    if (compactToken.length >= 4) {
      matchedLongCompound = true;
    }
  }

  return matchedLongCompound || matchedCount >= 2;
}

export function findMatchingDiffForItem(
  item: Pick<PatchItem, "title">,
  rootDiffs: DiffEntry[],
): DiffEntry | null {
  for (const diff of rootDiffs) {
    if (doesDiffMatchItemTitle(diff.summary, item.title)) {
      return diff;
    }
  }
  return null;
}

export function resolveItemRevisionMap(
  patch: PatchSummary,
): Map<string, ResolvedItemRevision> {
  const fallbackYear = patch.publishedAt.slice(0, 4);
  const map = new Map<string, ResolvedItemRevision>();

  for (const item of patch.items) {
    const explicitDiffText = item.diff_from_prev?.trim();
    if (explicitDiffText) {
      const dateIso = extractRevisionDateIso(explicitDiffText, fallbackYear);
      map.set(item.id, {
        kind: inferRevisionKind(explicitDiffText, item.changeType),
        dateIso,
        dateShort: formatShortMonthDay(dateIso),
        text: explicitDiffText,
      });
      continue;
    }

    const matched = findMatchingDiffForItem(item, patch.diff_from_prev);
    if (matched) {
      const meta = resolveDiffMeta(matched, fallbackYear);
      map.set(item.id, {
        kind: item.changeType ?? meta.kind,
        dateIso: meta.dateIso,
        dateShort: meta.dateShort,
        text: matched.summary,
      });
    }
  }

  return map;
}

export function resolvePatchUpdatedAt(patch: PatchSummary): string {
  const fallbackYear = patch.publishedAt.slice(0, 4);
  const diffDates = patch.diff_from_prev
    .map((d) => resolveDiffMeta(d, fallbackYear).dateIso)
    .filter((d): d is string => Boolean(d))
    .sort();

  if (diffDates.length > 0) {
    return diffDates[diffDates.length - 1];
  }
  return patch.updatedAt;
}

export function revisionKindLabel(kind: RevisionKind): string {
  return kind === "added" ? "추가" : "수정";
}

/** 추가(emerald)/수정(amber) 배지 톤 클래스 단일 출처. */
export function revisionToneClass(kind: RevisionKind): string {
  return kind === "added"
    ? "text-emerald-700 dark:text-emerald-300"
    : "text-amber-700 dark:text-amber-300";
}
