import { readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { comparePatchRecency } from "./patchCycle";
import {
  PatchIndexSchema,
  PatchSummarySchema,
  type PatchIndexEntry,
  type PatchSummary,
} from "./schema";

export function toPatchIndexEntry(patch: PatchSummary): PatchIndexEntry {
  return {
    id: patch.id,
    version: patch.version,
    server: patch.server,
    title: patch.title,
    publishedAt: patch.publishedAt,
    updatedAt: patch.updatedAt,
    ...(patch.periodEnd ? { periodEnd: patch.periodEnd } : {}),
    totalItems: patch.items.length,
  };
}

/**
 * 발행일 내림차순이 기본 규칙이고, 동률이면 ID 오름차순으로 결정적으로 정렬합니다.
 * (기존 ingest 병합 규칙은 발행일만 비교했고 동률은 기존 순서를 유지했습니다.)
 */
export function sortPatchIndexEntries(
  entries: PatchIndexEntry[],
): PatchIndexEntry[] {
  return [...entries].sort(comparePatchRecency);
}

export function buildPatchIndexEntries(
  patches: PatchSummary[],
): PatchIndexEntry[] {
  return sortPatchIndexEntries(patches.map(toPatchIndexEntry));
}

/**
 * data/patches 디렉터리의 개별 패치 JSON(index.json 제외)을 모두 읽어
 * PatchSummary로 검증합니다. 파일명과 패치 ID가 어긋나면 조용히 잘못된
 * 인덱스를 만들지 않고 실패시킵니다.
 */
export async function readPatchSummaries(
  patchesDir: string,
): Promise<PatchSummary[]> {
  const files = (await readdir(patchesDir))
    .filter((file) => file.endsWith(".json") && file !== "index.json")
    .sort();
  const patches: PatchSummary[] = [];
  for (const file of files) {
    const raw = await readFile(path.join(patchesDir, file), "utf-8");
    const patch = PatchSummarySchema.parse(JSON.parse(raw) as unknown);
    if (file !== `${patch.id}.json`) {
      throw new Error(
        `패치 파일명과 ID가 일치하지 않습니다: ${file} != ${patch.id}.json`,
      );
    }
    patches.push(patch);
  }
  return patches;
}

/**
 * 개별 패치 JSON 전체를 스캔해 index.json을 결정적으로 재생성합니다.
 * 병렬로 도는 수집 워크플로끼리 인덱스를 덮어쓰지 않도록, 커밋/푸시
 * 재시도 단계에서도 이 함수로 최신 트리 기준으로 다시 만듭니다.
 */
export async function rebuildPatchIndexFile(
  patchesDir: string,
): Promise<PatchIndexEntry[]> {
  const entries = buildPatchIndexEntries(
    await readPatchSummaries(patchesDir),
  );
  PatchIndexSchema.parse(entries);
  const indexPath = path.join(patchesDir, "index.json");
  const tmpPath = `${indexPath}.tmp-${process.pid}`;
  await writeFile(tmpPath, JSON.stringify(entries, null, 2), "utf-8");
  await rename(tmpPath, indexPath);
  return entries;
}
