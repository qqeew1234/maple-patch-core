import { describe, expect, it, vi } from "vitest";
import {
  extractRevisionNotes,
  fetchLivePatchNoticeWithFallback,
  parsePatchHtml,
} from "@/pipeline/fetcher";

const SAMPLE_HTML = `
<!doctype html>
<html>
  <head><title>클라이언트 1.2.421 업데이트 안내</title></head>
  <body>
    <div class="new_board_con">
      <h1>클라이언트 1.2.421 업데이트 안내</h1>
      <p>[수정] 11월 24일 코스모 확성기 발송 대상이 옥션 동일 그룹 월드로 변경되었습니다.</p>
      <table>
        <tr><th>스킬</th><th>변경 전</th><th>변경 후</th></tr>
        <tr><td>볼텍스 스피어</td><td>868% x 11회</td><td>1,194% x 8회</td></tr>
      </table>
      <p>특별 보급 패스 (메이플포인트 사용 불가, 명의당 1회)</p>
      <img src="/images/codi-kikyo.png" alt="키쿄" />
    </div>
  </body>
</html>
`;

describe("parsePatchHtml", () => {
  it("preserves markdown tables, parentheticals, revision notes, images, and deterministic sha256", () => {
    const res1 = parsePatchHtml(SAMPLE_HTML, "https://maplestory.nexon.com/news/update/816");
    const res2 = parsePatchHtml(SAMPLE_HTML, "https://maplestory.nexon.com/news/update/816");

    expect(res1.title).toContain("1.2.421");
    expect(res1.bodyText).toContain("| 볼텍스 스피어 | 868% x 11회 | 1,194% x 8회 |");
    expect(res1.bodyText).toContain("메이플포인트 사용 불가");
    expect(res1.revisionNotes.length).toBeGreaterThanOrEqual(1);
    expect(res1.imageUrls).toEqual(["https://maplestory.nexon.com/images/codi-kikyo.png"]);
    expect(res1.sha256).toBe(res2.sha256);
    expect(res1.sha256).toHaveLength(64);
  });

  it("preserves titleOverride and publishedAt for Nexon API se-contents fragments", () => {
    const fragment = `
      <div class="se-contents">
        <p>[수정] 11월 24일 안내 문구가 변경되었습니다.</p>
        <table>
          <tr><th>항목</th><th>내용</th></tr>
          <tr><td>보상</td><td>1,000 메포</td></tr>
        </table>
      </div>
    `;
    const res = parsePatchHtml(
      fragment,
      "https://maplestory.nexon.com/news/update/816",
      {
        titleOverride: "클라이언트 1.2.421 업데이트 안내",
        publishedAt: "2026-11-19",
        noticeId: 816,
        source: "nexon-api",
      },
    );

    expect(res.title).toBe("클라이언트 1.2.421 업데이트 안내");
    expect(res.publishedAt).toBe("2026-11-19");
    expect(res.noticeId).toBe(816);
    expect(res.source).toBe("nexon-api");
    expect(res.bodyText).toContain("| 보상 | 1,000 메포 |");
    expect(res.revisionNotes.length).toBeGreaterThanOrEqual(1);
  });

  it("extracts multiple dated revision notes concatenated inside a markdown table cell", () => {
    const tableRevision =
      "| 12/3(목) 손자국메달 이벤트 내용이 추가되었습니다.(2026년 12월 3일(목) 오전 10시 수정)11/19(목) ver1.2.421 마이너버전(2) 패치를 통한 코스모 확성기 변경 사항입니다.(2026년 11월 24일(화) 오후 12시 45분 수정) |\n| --- |";
    const notes = extractRevisionNotes(tableRevision);

    expect(notes).toHaveLength(2);
    expect(notes[0]).toContain("손자국메달");
    expect(notes[0]).toContain("2026년 12월 3일");
    expect(notes[1]).toContain("코스모 확성기");
    expect(notes[1]).toContain("2026년 11월 24일");

    const parsed = parsePatchHtml(
      `<div class="se-contents"><table><tr><td>12/3(목) 손자국메달 이벤트 내용이 추가되었습니다.(2026년 12월 3일(목) 오전 10시 수정)</td></tr></table></div>`,
      "https://maplestory.nexon.com/news/update/816",
      { publishedAt: "2026-11-19", source: "nexon-api" },
    );
    expect(parsed.latestRevisionDate).toBe("2026-12-03");
  });
});

describe("fetchLivePatchNoticeWithFallback", () => {
  it("uses Nexon Open API when available", async () => {
    const mockFetch = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          title: "클라이언트 1.2.421 업데이트 안내",
          url: "https://maplestory.nexon.com/news/update/816",
          contents: '<div class="se-contents"><p>API 본문</p></div>',
          date: "2026-11-19T10:00+09:00",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const res = await fetchLivePatchNoticeWithFallback({
      url: "https://maplestory.nexon.com/news/update/816",
      apiKey: "valid_key",
      fetchImpl: mockFetch,
    });

    expect(res.source).toBe("nexon-api");
    expect(res.noticeId).toBe(816);
    expect(res.bodyText).toContain("API 본문");
  });

  it("falls back to HTML crawling when Nexon Open API fails", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const mockFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("open.api.nexon.com")) {
        return new Response("Too Many Requests", { status: 429 });
      }
      return new Response(SAMPLE_HTML, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    });

    try {
      const res = await fetchLivePatchNoticeWithFallback({
        url: "https://maplestory.nexon.com/news/update/816",
        apiKey: "rate_limited_key",
        fetchImpl: mockFetch,
      });

      expect(res.source).toBe("html-crawl");
      expect(res.title).toContain("1.2.421");
      expect(res.bodyText).toContain("볼텍스 스피어");
      expect(warnSpy).toHaveBeenCalledTimes(1);
    } finally {
      warnSpy.mockRestore();
    }
  });
});
