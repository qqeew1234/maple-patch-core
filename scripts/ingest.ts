import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fetchPatchNotice, loadRawNotice } from "@/pipeline/fetcher";
import { analyzePatchWithGemini } from "@/pipeline/analyzer";
import { PatchIndexSchema, type PatchIndexEntry } from "@/lib/schema";

interface CliArgs {
  url?: string;
  file?: string;
  version: string;
  server: "live" | "test";
  prev?: string;
  publishedAt: string;
  force: boolean;
  dryRun: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const map = new Map<string, string | boolean>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      map.set(key, true);
    } else {
      map.set(key, next);
      i++;
    }
  }

  const version = String(map.get("version") ?? "");
  const server = (map.get("server") === "test" ? "test" : "live") as
    | "live"
    | "test";
  if (!version) {
    throw new Error(
      "사용법: npm run ingest -- --url <URL>|--file <PATH> --version <1.2.421> [--server live|test] [--prev <id>] [--force] [--dry-run]",
    );
  }

  return {
    url: typeof map.get("url") === "string" ? String(map.get("url")) : undefined,
    file: typeof map.get("file") === "string" ? String(map.get("file")) : undefined,
    version,
    server,
    prev: typeof map.get("prev") === "string" ? String(map.get("prev")) : undefined,
    publishedAt:
      typeof map.get("date") === "string"
        ? String(map.get("date"))
        : new Date().toISOString().slice(0, 10),
    force: Boolean(map.get("force")),
    dryRun: Boolean(map.get("dry-run")),
  };
}

async function readIfExists(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, "utf-8");
  } catch {
    return null;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.url && !args.file) {
    throw new Error("--url 또는 --file 중 하나는 반드시 지정해야 합니다.");
  }

  const patchId = `${args.version}-${args.server}`;
  const rawDir = path.resolve(process.cwd(), "data/raw");
  const patchesDir = path.resolve(process.cwd(), "data/patches");
  await mkdir(rawDir, { recursive: true });
  await mkdir(patchesDir, { recursive: true });

  console.log(`[ingest] 패치 원문 수집 시작: ${patchId}`);
  const fetched = args.url
    ? await fetchPatchNotice(args.url)
    : await loadRawNotice(args.file!, args.url);

  const metaPath = path.join(rawDir, `${patchId}.meta.json`);
  const rawPath = path.join(rawDir, `${patchId}.txt`);
  const existingMetaRaw = await readIfExists(metaPath);

  if (existingMetaRaw && !args.force) {
    const existingMeta = JSON.parse(existingMetaRaw) as { sha256?: string };
    if (existingMeta.sha256 === fetched.sha256) {
      console.log(
        `[ingest] 원문 해시 동일 (${fetched.sha256.slice(0, 10)}). 변경 없음 — 분석 생략 (--force로 강제 재실행 가능).`,
      );
      return;
    }
    console.log(`[ingest] 사후 수정 공지 감지! 기존 해시와 달라 재분석을 진행합니다.`);
  }

  let prevRawText: string | null = null;
  if (args.prev) {
    prevRawText = await readIfExists(path.join(rawDir, `${args.prev}.txt`));
  } else if (existingMetaRaw) {
    // Same patch revised after publication: diff against its own prior raw snapshot
    prevRawText = await readIfExists(rawPath);
  }

  await writeFile(rawPath, fetched.bodyText, "utf-8");
  await writeFile(
    metaPath,
    JSON.stringify(
      {
        patchId,
        sourceUrl: fetched.sourceUrl,
        title: fetched.title,
        sha256: fetched.sha256,
        fetchedAt: fetched.fetchedAt,
        revisionNotes: fetched.revisionNotes,
        imageCount: fetched.imageUrls.length,
      },
      null,
      2,
    ),
    "utf-8",
  );

  if (args.dryRun) {
    console.log(`[ingest] --dry-run 완료. 원문 스냅샷 저장됨: ${rawPath}`);
    return;
  }

  console.log(`[ingest] Gemini Structured Outputs 분석 요청 중...`);
  const { patch, notes } = await analyzePatchWithGemini({
    rawText: fetched.bodyText,
    version: args.version,
    server: args.server,
    sourceUrl: fetched.sourceUrl,
    patchId,
    publishedAt: args.publishedAt,
    prevRawText,
    previousVersionId: args.prev ?? null,
  });

  for (const note of notes) {
    console.log(`  ${note}`);
  }

  const outPath = path.join(patchesDir, `${patchId}.json`);
  await writeFile(outPath, JSON.stringify(patch, null, 2), "utf-8");

  const indexPath = path.join(patchesDir, "index.json");
  const indexRaw = await readIfExists(indexPath);
  const existingIndex: PatchIndexEntry[] = indexRaw
    ? PatchIndexSchema.parse(JSON.parse(indexRaw))
    : [];

  const nextEntry: PatchIndexEntry = {
    id: patch.id,
    version: patch.version,
    server: patch.server,
    title: patch.title,
    publishedAt: patch.publishedAt,
    updatedAt: patch.updatedAt,
    tier0Count: patch.items.filter((i) => i.tier === 0).length,
    totalItems: patch.items.length,
  };

  const merged = [
    nextEntry,
    ...existingIndex.filter((entry) => entry.id !== patch.id),
  ].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  await writeFile(indexPath, JSON.stringify(merged, null, 2), "utf-8");
  console.log(`[ingest] 완료! 저장됨: ${outPath} (총 ${patch.items.length}개 항목)`);
}

main().catch((err) => {
  console.error("[ingest] 오류:", err);
  process.exit(1);
});
