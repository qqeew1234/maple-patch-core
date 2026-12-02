import { describe, expect, it } from "vitest";
import { parsePatchHtml } from "@/pipeline/fetcher";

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
});
