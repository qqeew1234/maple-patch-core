import { appendFile, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { comparePatchRecency } from "@/lib/patchCycle";
import { rebuildPatchIndexFile } from "@/lib/patchIndex";
import { isSafeId } from "@/lib/safeId";
import { PatchIndexSchema, PatchSummarySchema } from "@/lib/schema";
import { rescorePatchWithGemini } from "@/pipeline/analyzer";

interface RescoreArgs {
  patchId?: string;
  model?: string;
}

function parseRescoreArgs(argv: string[]): RescoreArgs {
  const args: RescoreArgs = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--patch-id" && next && !next.startsWith("--")) {
      const trimmed = next.trim();
      if (!isSafeId(trimmed)) {
        throw new Error(`--patch-id 형식이 올바르지 않습니다: ${JSON.stringify(trimmed)}`);
      }
      args.patchId = trimmed;
      i++;
    } else if (arg === "--model" && next && !next.startsWith("--")) {
      args.model = next.trim() || undefined;
      i++;
    }
  }
  return args;
}

async function writeFileAtomic(targetPath: string, content: string): Promise<void> {
  const tmpPath = `${targetPath}.tmp-${process.pid}`;
  await writeFile(tmpPath, content, "utf-8");
  await rename(tmpPath, targetPath);
}

async function appendStepSummary(markdown: string): Promise<void> {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY?.trim();
  if (!summaryPath) return;
  try {
    await appendFile(summaryPath, `${markdown.trim()}\n\n`, "utf-8");
  } catch {
    // Non-fatal
  }
}

async function main() {
  try {
    process.loadEnvFile?.(".env");
  } catch {
    // .env not present
  }

  const args = parseRescoreArgs(process.argv.slice(2));
  const patchesDir = path.resolve(process.cwd(), "data/patches");

  let targetPatchId = args.patchId;
  if (!targetPatchId) {
    const indexRaw = await readFile(path.join(patchesDir, "index.json"), "utf-8");
    const entries = PatchIndexSchema.parse(JSON.parse(indexRaw)).sort(
      comparePatchRecency,
    );
    if (entries.length === 0) {
      throw new Error("data/patches/index.json에 등록된 패치가 없습니다.");
    }
    targetPatchId = entries[0].id;
  }

  const patchPath = path.join(patchesDir, `${targetPatchId}.json`);
  const patchRaw = await readFile(patchPath, "utf-8");
  const currentPatch = PatchSummarySchema.parse(JSON.parse(patchRaw));

  console.log(
    `[rescore] 대상 패치: ${targetPatchId} (항목 ${currentPatch.items.length}개, Pass 2 분류·채점만 재실행)`,
  );

  const { patch, notes, meta } = await rescorePatchWithGemini(currentPatch, {
    model: args.model,
  });

  for (const note of notes) {
    console.log(`  ${note}`);
  }

  await writeFileAtomic(patchPath, JSON.stringify(patch, null, 2));
  await rebuildPatchIndexFile(patchesDir);

  console.log(
    `[rescore] 완료! ${patchPath} (model=${meta.modelVersion ?? meta.requestedModel}, refined=${meta.refinedItemCount}/${patch.items.length}, tokens=${meta.usage.totalTokenCount ?? "?"})`,
  );

  await appendStepSummary(
    [
      "### 🍁 패치 분류·채점 재갱신 완료 (Pass 2)",
      "",
      "| 항목 | 내용 |",
      "|---|---|",
      `| **대상 패치** | \`${targetPatchId}\` |`,
      `| **사용 모델** | \`${meta.requestedModel}\` (응답: \`${meta.modelVersion ?? "unknown"}\`) |`,
      `| **보정 항목** | ${meta.refinedItemCount} / ${patch.items.length}개 |`,
      `| **토큰 사용량** | \`${meta.usage.totalTokenCount?.toLocaleString("en-US") ?? "?"}\` |`,
    ].join("\n"),
  );
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main().catch((err) => {
    console.error("[rescore] 오류:", err);
    process.exit(1);
  });
}
