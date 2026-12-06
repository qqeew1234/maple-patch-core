import { readFile } from "node:fs/promises";
import path from "node:path";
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

export class FilePatchRepository implements PatchRepository {
  private readonly baseDir: string;

  constructor(baseDir = path.resolve(process.cwd(), "data/patches")) {
    this.baseDir = baseDir;
  }

  async listPatches(): Promise<PatchIndexEntry[]> {
    const indexPath = path.join(this.baseDir, "index.json");
    const raw = await readFile(indexPath, "utf-8");
    const parsed = PatchIndexSchema.parse(JSON.parse(raw));
    return parsed.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }

  async getPatchById(id: string): Promise<PatchSummary | null> {
    if (!/^[a-zA-Z0-9._-]{1,64}$/.test(id) || id.includes("..")) {
      return null;
    }
    const baseResolved = path.resolve(this.baseDir);
    const filePath = path.resolve(baseResolved, `${id}.json`);
    if (!filePath.startsWith(baseResolved + path.sep)) {
      return null;
    }
    try {
      const raw = await readFile(filePath, "utf-8");
      return PatchSummarySchema.parse(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  async getLatestPatch(): Promise<PatchSummary | null> {
    const list = await this.listPatches();
    if (list.length === 0) return null;
    return this.getPatchById(list[0].id);
  }
}

export const patchRepository: PatchRepository = new FilePatchRepository();
