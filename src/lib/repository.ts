import { readFile } from "node:fs/promises";
import path from "node:path";
import { comparePatchRecency } from "./patchCycle";
import { isSafeId } from "./safeId";
import {
  PatchIndexSchema,
  PatchSummarySchema,
  type PatchIndexEntry,
  type PatchSummary,
} from "./schema";

export interface PatchRepository {
  listPatches(): Promise<PatchIndexEntry[]>;
  getPatchById(id: string): Promise<PatchSummary | null>;
  getLatestPatch(): Promise<PatchSummary | null>;
}

function isEnoent(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: unknown }).code === "ENOENT"
  );
}

export class FilePatchRepository implements PatchRepository {
  private readonly baseDir: string;
  private listCache: Promise<PatchIndexEntry[]> | null = null;
  private readonly patchCache = new Map<string, Promise<PatchSummary | null>>();

  constructor(baseDir = path.resolve(process.cwd(), "data/patches")) {
    this.baseDir = baseDir;
  }

  async listPatches(): Promise<PatchIndexEntry[]> {
    // 빌드 시 페이지마다 반복 읽지 않도록 프로세스 내 1회만 로드합니다.
    if (!this.listCache) {
      this.listCache = (async () => {
        const indexPath = path.join(this.baseDir, "index.json");
        const raw = await readFile(indexPath, "utf-8");
        const parsed = PatchIndexSchema.parse(JSON.parse(raw));
        return parsed.sort(comparePatchRecency);
      })();
    }
    // 호출자 변조로부터 캐시를 보호하기 위해 배열 복사본을 반환합니다.
    return [...(await this.listCache)];
  }

  async getPatchById(id: string): Promise<PatchSummary | null> {
    if (!isSafeId(id)) {
      return null;
    }
    const cached = this.patchCache.get(id);
    if (cached) return cached;

    const promise = (async (): Promise<PatchSummary | null> => {
      const baseResolved = path.resolve(this.baseDir);
      const filePath = path.resolve(baseResolved, `${id}.json`);
      if (!filePath.startsWith(baseResolved + path.sep)) {
        return null;
      }
      let raw: string;
      try {
        raw = await readFile(filePath, "utf-8");
      } catch (err) {
        // 없는 패치는 null(404), 깨진 데이터는 숨기지 않고 빌드를 실패시킵니다.
        if (isEnoent(err)) return null;
        throw err;
      }
      return PatchSummarySchema.parse(JSON.parse(raw));
    })();
    this.patchCache.set(id, promise);
    return promise;
  }

  async getLatestPatch(): Promise<PatchSummary | null> {
    const list = await this.listPatches();
    if (list.length === 0) return null;
    return this.getPatchById(list[0].id);
  }
}

export const patchRepository: PatchRepository = new FilePatchRepository();
