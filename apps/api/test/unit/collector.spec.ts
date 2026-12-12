import { describe, expect, it } from "vitest";
import {
  RedditCollector,
  RssCollector,
  applyPreFilter,
  buildSeedKey,
  cleanUrl,
  computeTitleSimilarity,
  deduplicateItems,
  extractArticleFromHtml,
  getSeedMatrixCatalog,
  parseRssOrAtomXml,
  pickSeedCombinations,
  type CollectedItem,
} from "../../src/modules/discovery/engine/index.js";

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

  it("collects self-posts from Reddit JSON and filters out low-upvote or removed posts", async () => {
    const validBody =
      "I still keep the broken umbrella from the last rainy night we walked home together. You never knew I stayed at the bus station for two hours hoping you would turn back. Even after five years, every thunderstorm brings back the sound of your laugh and the promise we left unfinished.";
    const mockJson = {
      data: {
        children: [
          {
            data: {
              id: "p1",
              title: "To the girl who gave me her umbrella",
              selftext: validBody,
              is_self: true,
              stickied: false,
              over_18: false,
              ups: 420,
              num_comments: 35,
              author: "rainy_days",
              permalink: "/r/unsentletters/comments/p1/umbrella/",
              created_utc: 1700000000,
            },
          },
          {
            data: {
              id: "p2",
              title: "Low upvote post",
              selftext: validBody,
              is_self: true,
              ups: 15,
              permalink: "/r/unsentletters/comments/p2/low/",
            },
          },
          {
            data: {
              id: "p3",
              title: "Removed post",
              selftext: "[removed]",
              is_self: true,
              ups: 900,
              permalink: "/r/unsentletters/comments/p3/removed/",
            },
          },
        ],
      },
    };

    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify(mockJson), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });

    const collector = new RedditCollector(mockFetch);
    const items = await collector.collect({
      subreddit: "r/unsentletters",
      minUpvotes: 100,
      minLength: 100,
      localizeToVi: true,
    });

    expect(items).toHaveLength(1);
    expect(items[0].sourceType).toBe("REDDIT");
    expect(items[0].engagementScore).toBe(420);
    expect(items[0].metadata?.localizeToVi).toBe(true);
    expect(items[0].metadata?.subreddit).toBe("unsentletters");
  });

  it("falls back to Arctic Shift when reddit.com returns 403/404", async () => {
    const validBody =
      "We spent three winters sharing the same scarf at the bus stop until the morning you moved away without saying goodbye. ".repeat(
        3,
      );

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("arctic-shift.photon-reddit.com")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "a1",
                title: "[ Removed by moderator ]",
                selftext: "[removed]",
                is_self: true,
                score: 1,
                permalink: "/r/heartbreak/comments/a1/removed/",
              },
              {
                id: "a2",
                title: "The scarf we shared",
                selftext: validBody,
                is_self: true,
                score: 1,
                author: "winter_train",
                permalink: "/r/heartbreak/comments/a2/scarf/",
                created_utc: 1700000100,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("reddit.com")) {
        return new Response("Blocked", { status: 403 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const collector = new RedditCollector(mockFetch);
    const items = await collector.collect({
      subreddit: "heartbreak",
      minUpvotes: 100,
      minLength: 100,
      limit: 5,
    });

    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("The scarf we shared");
    expect(items[0].metadata?.extractor).toBe("reddit-arctic-shift");
  });

  it("picks unique Story Seed Matrix combinations avoiding previously used keys", () => {
    const catalog = getSeedMatrixCatalog();
    expect(catalog.characterPairs.length).toBeGreaterThanOrEqual(6);
    expect(catalog.adversities.length).toBeGreaterThanOrEqual(6);
    expect(catalog.visualAnchors.length).toBeGreaterThanOrEqual(6);
    expect(catalog.endingTones.length).toBeGreaterThanOrEqual(4);

    const usedKey = buildSeedKey(
      catalog.characterPairs[0].id,
      catalog.adversities[0].id,
      catalog.visualAnchors[0].id,
      catalog.endingTones[0].id,
    );

    const picked = pickSeedCombinations(
      3,
      {
        characterPairId: catalog.characterPairs[0].id,
        endingToneId: catalog.endingTones[0].id,
      },
      [usedKey],
    );

    expect(picked).toHaveLength(3);
    expect(new Set(picked.map((p) => p.seedKey)).size).toBe(3);
    for (const seed of picked) {
      expect(seed.seedKey).not.toBe(usedKey);
      expect(seed.characterPair.id).toBe(catalog.characterPairs[0].id);
      expect(seed.endingTone.id).toBe(catalog.endingTones[0].id);
    }
  });
});
