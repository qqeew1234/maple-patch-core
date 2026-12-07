export const DEFAULT_CHUNK_THRESHOLD_CHARS = 24_000;
export const DEFAULT_TARGET_CHUNK_CHARS = 18_000;
export const DEFAULT_MAX_CHUNKS = 5;

export interface NoticeChunk {
  index: number;
  total: number;
  heading: string;
  text: string;
}

export interface SplitNoticeOptions {
  thresholdChars?: number;
  targetChunkChars?: number;
  maxChunks?: number;
}

const IGNORED_HEADING_PREFIX_RE = /^(?:[-·※|*•>]|\d+[.)]?\s*$)/;
const SYMBOL_HEADING_RE = /^(?:■|▶|◆|【)\s*\S/;

function isDuplicatedHeadingLine(line: string, nextLine: string | undefined): boolean {
  if (nextLine === undefined) return false;
  const trimmed = line.trim();
  if (trimmed.length < 2 || trimmed.length > 60) return false;
  if (IGNORED_HEADING_PREFIX_RE.test(trimmed)) return false;
  return trimmed === nextLine.trim();
}

function splitByLineIndices(lines: string[], splitIndices: number[]): string[] {
  const uniqueSorted = [...new Set(splitIndices.filter((i) => i > 0 && i < lines.length))].sort(
    (a, b) => a - b,
  );
  if (uniqueSorted.length === 0) {
    return [lines.join("\n")];
  }

  const sections: string[] = [];
  let start = 0;
  for (const idx of uniqueSorted) {
    const piece = lines.slice(start, idx).join("\n").trim();
    if (piece) sections.push(piece);
    start = idx;
  }
  const tail = lines.slice(start).join("\n").trim();
  if (tail) sections.push(tail);
  return sections;
}

function extractSections(rawText: string): string[] {
  const lines = rawText.split(/\r?\n/);

  // Priority 1: Nexon patch notice top-level duplicated heading lines
  const dupIndices: number[] = [];
  for (let i = 0; i < lines.length - 1; i++) {
    if (isDuplicatedHeadingLine(lines[i], lines[i + 1])) {
      dupIndices.push(i);
      i++; // skip the paired duplicate line
    }
  }
  if (dupIndices.length >= 2) {
    return splitByLineIndices(lines, dupIndices);
  }

  // Priority 2: Symbol heading markers (■, ▶, ◆, 【)
  const symbolIndices: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.length <= 80 && SYMBOL_HEADING_RE.test(trimmed)) {
      symbolIndices.push(i);
    }
  }
  if (symbolIndices.length >= 2) {
    return splitByLineIndices(lines, symbolIndices);
  }

  // Priority 3: Blank-line paragraph boundaries
  const paragraphs = rawText
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return paragraphs.length > 0 ? paragraphs : [rawText.trim()];
}

function subSplitOversizedSection(section: string, maxSectionChars: number): string[] {
  if (section.length <= maxSectionChars) {
    return [section];
  }

  const paragraphs = section
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const units =
    paragraphs.length > 1
      ? paragraphs
      : section
          .split(/\r?\n/)
          .map((l) => l.trimEnd())
          .filter((l) => l.trim().length > 0);

  if (units.length <= 1) {
    // Hard character fallback for single unbroken mega-line
    const pieces: string[] = [];
    for (let i = 0; i < section.length; i += maxSectionChars) {
      pieces.push(section.slice(i, i + maxSectionChars));
    }
    return pieces;
  }

  const result: string[] = [];
  let current = "";
  const sep = paragraphs.length > 1 ? "\n\n" : "\n";

  for (const unit of units) {
    if (!current) {
      current = unit;
      continue;
    }
    if (current.length + sep.length + unit.length <= maxSectionChars) {
      current = `${current}${sep}${unit}`;
    } else {
      result.push(current);
      current = unit;
    }
  }
  if (current) {
    result.push(current);
  }
  return result;
}

function extractChunkHeading(chunkText: string, index: number): string {
  const lines = chunkText.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("|")) continue;
    const cleaned = trimmed.replace(/^[■▶◆●]\s*/, "").trim();
    if (cleaned.length >= 2 && cleaned.length <= 60) {
      return cleaned;
    }
    return cleaned.slice(0, 50);
  }
  return `섹션 ${index + 1}`;
}

/**
 * 대형 패치노트 원문을 대제목·문단 경계 기준으로 균형 분할합니다.
 * - `thresholdChars` 이하인 원문은 분할하지 않고 단일 청크로 반환합니다.
 * - `maxChunks` 상한을 보장해 OpenRouter 무료 티어 20 RPM 한도 내에서 안전하게 동작합니다.
 */
export function splitNoticeIntoChunks(
  rawText: string,
  options: SplitNoticeOptions = {},
): NoticeChunk[] {
  const thresholdChars = Math.max(
    1,
    Math.floor(options.thresholdChars ?? DEFAULT_CHUNK_THRESHOLD_CHARS),
  );
  const targetChunkChars = Math.max(
    1_000,
    Math.floor(options.targetChunkChars ?? DEFAULT_TARGET_CHUNK_CHARS),
  );
  const maxChunks = Math.max(
    1,
    Math.floor(options.maxChunks ?? DEFAULT_MAX_CHUNKS),
  );

  const trimmed = rawText.trim();
  if (trimmed.length <= thresholdChars || maxChunks === 1) {
    return [
      {
        index: 0,
        total: 1,
        heading: "전체 공지",
        text: rawText,
      },
    ];
  }

  const effectiveTarget = Math.max(
    targetChunkChars,
    Math.ceil(trimmed.length / maxChunks),
  );
  const maxSingleSection = Math.floor(effectiveTarget * 1.5);

  const rawSections = extractSections(trimmed);
  const sections: string[] = [];
  for (const sec of rawSections) {
    sections.push(...subSplitOversizedSection(sec, maxSingleSection));
  }

  // Greedily pack adjacent sections into balanced chunks
  const packed: string[] = [];
  let current = "";
  for (const sec of sections) {
    if (!current) {
      current = sec;
      continue;
    }
    if (current.length + 2 + sec.length <= effectiveTarget) {
      current = `${current}\n\n${sec}`;
    } else {
      packed.push(current);
      current = sec;
    }
  }
  if (current) {
    packed.push(current);
  }

  // Merge any tiny chunk (leading, interior, or trailing) into its smaller neighbor if reasonable
  const tinyThreshold = effectiveTarget * 0.35;
  const maxMergedLength = effectiveTarget * 1.6;
  while (packed.length >= 2) {
    let minIdx = 0;
    for (let i = 1; i < packed.length; i++) {
      if (packed[i].length < packed[minIdx].length) {
        minIdx = i;
      }
    }
    if (packed[minIdx].length >= tinyThreshold) {
      break;
    }

    const leftCombined =
      minIdx > 0
        ? packed[minIdx - 1].length + 2 + packed[minIdx].length
        : Number.POSITIVE_INFINITY;
    const rightCombined =
      minIdx < packed.length - 1
        ? packed[minIdx].length + 2 + packed[minIdx + 1].length
        : Number.POSITIVE_INFINITY;

    if (Math.min(leftCombined, rightCombined) > maxMergedLength) {
      break;
    }

    if (leftCombined <= rightCombined) {
      packed.splice(minIdx - 1, 2, `${packed[minIdx - 1]}\n\n${packed[minIdx]}`);
    } else {
      packed.splice(minIdx, 2, `${packed[minIdx]}\n\n${packed[minIdx + 1]}`);
    }
  }

  // Enforce strict maxChunks ceiling by merging smallest adjacent pair
  while (packed.length > maxChunks) {
    let bestIdx = 0;
    let bestCombined = Number.POSITIVE_INFINITY;
    for (let i = 0; i < packed.length - 1; i++) {
      const combined = packed[i].length + packed[i + 1].length;
      if (combined < bestCombined) {
        bestCombined = combined;
        bestIdx = i;
      }
    }
    packed.splice(bestIdx, 2, `${packed[bestIdx]}\n\n${packed[bestIdx + 1]}`);
  }

  const total = packed.length;
  return packed.map((text, index) => ({
    index,
    total,
    heading: extractChunkHeading(text, index),
    text,
  }));
}
