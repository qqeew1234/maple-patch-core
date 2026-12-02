import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import * as cheerio from "cheerio";

export interface FetchedPatchNotice {
  sourceUrl: string;
  title: string;
  bodyText: string;
  revisionNotes: string[];
  imageUrls: string[];
  sha256: string;
  fetchedAt: string;
}

function tableToMarkdown($: cheerio.CheerioAPI, tableEl: Parameters<typeof $>[0]): string {
  const rows: string[][] = [];
  $(tableEl)
    .find("tr")
    .each((_, tr) => {
      const cells: string[] = [];
      $(tr)
        .find("th, td")
        .each((__, cell) => {
          const text = $(cell).text().replace(/\s+/g, " ").trim();
          cells.push(text.replace(/\|/g, "\\|"));
        });
      if (cells.length > 0) {
        rows.push(cells);
      }
    });

  if (rows.length === 0) return "";
  const colCount = Math.max(...rows.map((r) => r.length));
  const padded = rows.map((r) => [
    ...r,
    ...Array(Math.max(0, colCount - r.length)).fill(""),
  ]);
  const header = `| ${padded[0].join(" | ")} |`;
  const sep = `| ${Array(colCount).fill("---").join(" | ")} |`;
  const body = padded.slice(1).map((r) => `| ${r.join(" | ")} |`);
  return ["", header, sep, ...body, ""].join("\n");
}

function resolveUrl(src: string, baseUrl: string): string {
  try {
    return new URL(src, baseUrl).toString();
  } catch {
    return src;
  }
}

export function computeSha256(text: string): string {
  return createHash("sha256").update(text, "utf-8").digest("hex");
}

export function parsePatchHtml(html: string, sourceUrl: string): FetchedPatchNotice {
  const $ = cheerio.load(html);
  $("script, style, noscript, iframe").remove();

  const title =
    $(".qs_title, .notice_title, .board_title, h1, title")
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim() || "메이플스토리 업데이트 공지";

  const root =
    $(".new_board_con, .board_view_con, .contents_wrap, article, main").first()
      .length > 0
      ? $(".new_board_con, .board_view_con, .contents_wrap, article, main").first()
      : $("body");

  const imageUrls: string[] = [];
  const seenImages = new Set<string>();
  root.find("img").each((_, img) => {
    const src = $(img).attr("src") || $(img).attr("data-src");
    if (!src) return;
    const resolved = resolveUrl(src.trim(), sourceUrl);
    if (!seenImages.has(resolved)) {
      seenImages.add(resolved);
      imageUrls.push(resolved);
    }
  });

  // Preserve tables as markdown before extracting text
  root.find("table").each((_, table) => {
    const md = tableToMarkdown($, table);
    $(table).replaceWith(`\n${md}\n`);
  });

  root.find("br").replaceWith("\n");
  root.find("p, div, li, h1, h2, h3, h4, h5, h6").each((_, el) => {
    $(el).append("\n");
  });

  const rawText = root
    .text()
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const revisionNotes = rawText
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^\[?(수정|추가|변경|안내)/.test(line) && line.length > 6);

  return {
    sourceUrl,
    title,
    bodyText: rawText,
    revisionNotes,
    imageUrls,
    sha256: computeSha256(rawText),
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchPatchNotice(url: string): Promise<FetchedPatchNotice> {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "ko-KR,ko;q=0.9",
    },
  });

  if (!res.ok) {
    throw new Error(`공지 페이지 요청 실패 (${res.status}): ${url}`);
  }

  const html = await res.text();
  return parsePatchHtml(html, url);
}

export async function loadRawNotice(
  filePath: string,
  sourceUrl = "local://patch-notice",
): Promise<FetchedPatchNotice> {
  const content = await readFile(filePath, "utf-8");
  if (filePath.endsWith(".html") || content.trimStart().startsWith("<")) {
    return parsePatchHtml(content, sourceUrl);
  }
  const normalized = content.replace(/\r\n/g, "\n").trim();
  const lines = normalized.split("\n");
  const title = lines[0]?.trim() || "메이플스토리 업데이트 공지";
  const revisionNotes = lines
    .map((l) => l.trim())
    .filter((l) => /^\[?(수정|추가|변경)/.test(l) && l.length > 6);

  return {
    sourceUrl,
    title,
    bodyText: normalized,
    revisionNotes,
    imageUrls: [],
    sha256: computeSha256(normalized),
    fetchedAt: new Date().toISOString(),
  };
}
