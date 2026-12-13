import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PatchIndexSchema } from "@/lib/schema";
import { evaluateLiveVerification } from "@/lib/verifyLive";

interface VerifyArgs {
  baseUrl: string;
  expectedSha: string;
  indexPath: string;
}

export function parseVerifyArgs(argv: string[]): VerifyArgs {
  const map = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      map.set(arg.slice(2), next);
      i++;
    }
  }
  return {
    baseUrl: (map.get("base-url") ?? "https://maplepatch.yunyun.page").replace(/\/$/, ""),
    expectedSha: map.get("sha") ?? process.env.EXPECTED_SHA ?? "",
    indexPath: map.get("index") ?? "data/patches/index.json",
  };
}

async function fetchText(url: string): Promise<{ status: number; text: string }> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  return { status: res.status, text: await res.text() };
}

async function main(): Promise<void> {
  const args = parseVerifyArgs(process.argv.slice(2));
  if (!args.expectedSha) {
    throw new Error("배포 커밋 SHA가 필요합니다: --sha <SHA> 또는 EXPECTED_SHA 환경변수");
  }

  const indexPath = path.resolve(process.cwd(), args.indexPath);
  const index = PatchIndexSchema.parse(
    JSON.parse(await readFile(indexPath, "utf-8")),
  ).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const latest = index[0];
  if (!latest) {
    throw new Error(`패치 인덱스가 비어 있습니다: ${indexPath}`);
  }

  console.log(
    `[verify-live] base=${args.baseUrl} expectedSha=${args.expectedSha.slice(0, 12)} latest=${latest.id}`,
  );

  const versionRes = await fetchText(`${args.baseUrl}/version.json`);
  let buildId: string | null = null;
  try {
    buildId = (JSON.parse(versionRes.text) as { buildId?: string }).buildId ?? null;
  } catch {
    buildId = null;
  }

  const mainRes = await fetchText(`${args.baseUrl}/`);
  const patchRes = await fetchText(
    `${args.baseUrl}/patches/${encodeURIComponent(latest.id)}/`,
  );

  const errors = evaluateLiveVerification({
    expectedSha: args.expectedSha,
    buildId,
    latestPatchId: latest.id,
    latestVersion: latest.version,
    mainHtml: mainRes.text,
    patchPageStatus: patchRes.status,
  });

  if (errors.length > 0) {
    for (const error of errors) {
      console.error(`[verify-live] 불일치: ${error}`);
    }
    process.exit(1);
  }

  console.log(
    `[verify-live] 통과: buildId=${buildId?.slice(0, 12)} latest=${latest.id} (v${latest.version})`,
  );
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main().catch((err) => {
    console.error("[verify-live] 오류:", err);
    process.exit(1);
  });
}
