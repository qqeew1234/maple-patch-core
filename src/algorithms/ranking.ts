import type { PatchItem } from "../lib/schema";

/**
 * 패치 항목을 순수 기본 중요도(baseScore) 내림차순으로 정렬합니다.
 * 동률이면 원래 입력 순서를 보존하며, 입력 배열을 변조하지 않습니다.
 */
export function rankPatchItems(items: PatchItem[]): PatchItem[] {
  return items
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => b.item.baseScore - a.item.baseScore || a.idx - b.idx)
    .map(({ item }) => item);
}
