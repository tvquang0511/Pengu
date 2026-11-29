import { describe, expect, it } from "vitest";
import {
  RssCollector,
  applyPreFilter,
  cleanUrl,
  computeTitleSimilarity,
  deduplicateItems,
  extractArticleFromHtml,
  parseRssOrAtomXml,
  type CollectedItem,
} from "./index.js";

describe("@storycanvas/content-collector", () => {
  it("strips tracking query parameters and normalizes URLs", () => {
    const raw =
      "https://vnexpress.net/tam-su-chuyen-tinh-4800000.html/?utm_source=facebook&fbclid=abc123&page=2#comments";
    expect(cleanUrl(raw)).toBe(
      "https://vnexpress.net/tam-su-chuyen-tinh-4800000.html?page=2",
    );
  });

  it("filters out overly short items and blacklisted keywords", () => {
    const validText =
      "Anh và em quen nhau từ những ngày còn là sinh viên nghèo ở khu trọ cũ. Mỗi chiều mưa anh đều đạp xe đón em về rồi hai đứa chia nhau hộp cơm nóng hổi dưới mái hiên.";
    const items: CollectedItem[] = [
      {
        title: "Bài quá ngắn",
        originalText: "Ngắn quá.",
        sourceUrl: null,
        cleanUrl: null,
        sourceName: "Test",
        sourceType: "RSS",
        language: "vi",
      },
      {
        title: "Tuyển dụng nhân viên kinh doanh lương cao",
        originalText: validText,
        sourceUrl: null,
        cleanUrl: null,
        sourceName: "Test",
        sourceType: "RSS",
        language: "vi",
      },
      {
        title: "Hộp cơm nguội dưới cơn mưa chiều",
        originalText: validText,
        sourceUrl: "https://example.com/story-1",
        cleanUrl: "https://example.com/story-1",
        sourceName: "Test",
        sourceType: "RSS",
        language: "vi",
      },
    ];

    const result = applyPreFilter(items, { minContentLength: 80 });
    expect(result.accepted).toHaveLength(1);
    expect(result.accepted[0].title).toBe("Hộp cơm nguội dưới cơn mưa chiều");
    expect(result.rejected).toHaveLength(2);
    expect(result.rejected[0].reason).toContain("too_short");
    expect(result.rejected[1].reason).toContain("blacklist_keyword");
  });

  it("deduplicates by clean URL, SHA-256 content hash, and near-duplicate title", () => {
    const baseText =
      "Năm năm yêu nhau, anh chưa từng để em phải đội mưa một mình lần nào cho đến ngày nhận tờ giấy khám bệnh.";
    const items: CollectedItem[] = [
      {
        title: "Chàng trai giấu tờ giấy khám bệnh để người yêu rời đi",
        originalText: baseText,
        sourceUrl: "https://vnexpress.net/bai-1.html?utm_source=zalo",
        cleanUrl: cleanUrl("https://vnexpress.net/bai-1.html?utm_source=zalo"),
        sourceName: "VnExpress",
        sourceType: "RSS",
        language: "vi",
      },
      {
        title: "Chàng trai giấu tờ giấy khám bệnh để người yêu rời đi!",
        originalText: `${baseText} Thêm một câu kết ngắn.`,
        sourceUrl: "https://other-site.vn/copy-bai-1.html",
        cleanUrl: "https://other-site.vn/copy-bai-1.html",
        sourceName: "Other",
        sourceType: "RSS",
        language: "vi",
      },
      {
        title: "Bức thư chưa gửi ngày cô ấy lên xe hoa",
        originalText:
          "Trời hôm ấy đổ mưa rất to, tôi đứng bên kia đường nhìn tấm thiệp cưới đỏ rực trên tay mà không dám bước qua.",
        sourceUrl: "https://vnexpress.net/bai-2.html",
        cleanUrl: "https://vnexpress.net/bai-2.html",
        sourceName: "VnExpress",
        sourceType: "RSS",
        language: "vi",
      },
    ];

    expect(
      computeTitleSimilarity(items[0].title, items[1].title),
    ).toBeGreaterThanOrEqual(0.9);

    const dedup = deduplicateItems(items, [
      {
        cleanUrl: "https://vnexpress.net/bai-1.html",
        contentHash: "existing-hash",
        title: "Một tiêu đề hoàn toàn khác",
      },
    ]);

    expect(dedup.duplicates).toHaveLength(1);
    expect(dedup.duplicates[0].reason).toBe("url");
    expect(dedup.unique).toHaveLength(2);
  });

  it("extracts full article cleanly with Readability and upgrades short RSS snippets", async () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel><title>Tâm sự</title>
        <item>
          <title><![CDATA[Mười năm giữ chiếc ô rách của người cũ]]></title>
          <link>https://vnexpress.net/muoi-nam-giu-chiec-o-rach-4900001.html</link>
          <description><![CDATA[Đoạn mở đầu ngắn trên RSS.]]></description>
        </item>
      </channel></rss>`;

    const fullHtml = `<!DOCTYPE html><html lang="vi"><head><title>Mười năm giữ chiếc ô rách của người cũ</title></head>
      <body>
        <header><nav>Trang chủ | Thời sự | Quảng cáo</nav></header>
        <article>
          <h1>Mười năm giữ chiếc ô rách của người cũ</h1>
          <p>Tôi gặp anh vào một buổi chiều mưa tầm tã năm hai đại học, khi chiếc xe đạp của tôi bị đứt xích ngay trước cổng trường. Anh không nói nhiều, chỉ lặng lẽ đưa cho tôi chiếc ô màu xanh đã sờn viền rồi dắt xe đi bộ suốt ba cây số.</p>
          <p>Suốt bốn năm bên nhau, chúng tôi sống trong căn phòng trọ chật hẹp cuối ngõ, chia nhau từng gói mì lúc cuối tháng nhưng chưa bao giờ thấy khổ. Cho đến ngày mẹ anh đổ bệnh nặng, anh quyết định nghỉ học đi làm xa và nói lời chia tay để tôi không phải chờ đợi.</p>
          <p>Mười năm sau gặp lại ở bệnh viện, tôi mới biết anh vẫn giữ thói quen mua đúng loại bánh tôi thích mỗi khi trời đổ mưa.</p>
        </article>
        <footer>Bản quyền thuộc về báo điện tử</footer>
      </body></html>`;

    expect(parseRssOrAtomXml(sampleXml, 5)).toHaveLength(1);
    const extracted = extractArticleFromHtml(
      fullHtml,
      "https://vnexpress.net/muoi-nam-giu-chiec-o-rach-4900001.html",
    );
    expect(extracted.extractor).toBe("readability");
    expect(extracted.content).toContain("chiếc ô màu xanh đã sờn viền");

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith(".rss")) {
        return new Response(sampleXml, { status: 200 });
      }
      return new Response(fullHtml, { status: 200 });
    };

    const collector = new RssCollector(mockFetch);
    const collected = await collector.collect({
      feedUrl: "https://vnexpress.net/rss/tam-su.rss",
      sourceName: "VnExpress Tâm sự",
      fetchFullArticle: true,
    });

    expect(collected).toHaveLength(1);
    expect(collected[0].originalText.length).toBeGreaterThan(350);
    expect(collected[0].metadata?.extractor).toBe("readability");
  });
});
