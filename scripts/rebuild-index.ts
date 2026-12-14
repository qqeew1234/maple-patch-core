import path from "node:path";
import { fileURLToPath } from "node:url";
import { rebuildPatchIndexFile } from "@/lib/patchIndex";

export function parseRebuildIndexArgs(argv: string[]): { dir: string } {
  let dir = "data/patches";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dir" && argv[i + 1] && !argv[i + 1].startsWith("--")) {
      dir = argv[i + 1];
      i++;
    }
  }
  return { dir };
}

async function main(): Promise<void> {
  const { dir } = parseRebuildIndexArgs(process.argv.slice(2));
  const patchesDir = path.resolve(process.cwd(), dir);
  const entries = await rebuildPatchIndexFile(patchesDir);
  console.log(
    `[rebuild-index] 인덱스 재생성 완료: ${entries.length}개 패치 (${entries.map((e) => e.id).join(", ")})`,
  );
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main().catch((err) => {
    console.error("[rebuild-index] 오류:", err);
    process.exit(1);
  });
}
