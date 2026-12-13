import { describe, expect, it } from "vitest";
import {
  normalizeAndFilterViralPosts,
  normalizeApifyDatasetItem,
} from "../../src/modules/discovery/apify/apify-normalizer.util.js";

describe("ApifyDatasetNormalizer", () => {
  it("normalizes Facebook Confession posts and computes engagementScore", () => {
    const raw = {
      postId: "fb_123",
      url: "https://www.facebook.com/confession/posts/123",
      pageName: "NEU Confessions",
      text: "Năm năm bên nhau, anh hứa khi sự nghiệp vững vàng sẽ cưới em. Nhưng đúng sinh nhật tuổi 25 của em, anh lại gửi một tin nhắn dài nói rằng chúng ta không còn hợp nữa. ".repeat(
        2,
      ),
      likes: 850,
      comments: 120,
      shares: 95,
      time: "2026-12-12T10:00:00.000Z",
    };

    const post = normalizeApifyDatasetItem(raw, "FACEBOOK");
    expect(post).not.toBeNull();
    expect(post?.platform).toBe("FACEBOOK");
    expect(post?.author).toBe("NEU Confessions");
    expect(post?.metrics.shares).toBe(95);
    expect(post?.engagementScore).toBe(850 + 120 * 2 + 95 * 4);
  });

  it("normalizes TikTok scraper items and filters by viral thresholds", () => {
    const rawItems = [
      {
        id: "tt_low",
        webVideoUrl: "https://www.tiktok.com/@a/video/1",
        text: "Video ít người xem #tamsu",
        playCount: 300,
        diggCount: 10,
        commentCount: 0,
        shareCount: 0,
      },
      {
        id: "tt_viral",
        webVideoUrl: "https://www.tiktok.com/@b/video/2",
        authorMeta: { name: "timlaichinhminh" },
        text: "Mùa đông năm đó ông nội giao cho tôi một nhiệm vụ tàn nhẫn #chuyentinhbuon #truyentranh",
        playCount: 250000,
        diggCount: 18500,
        commentCount: 420,
        shareCount: 3100,
        hashtags: [{ name: "chuyentinhbuon" }, { name: "truyentranh" }],
      },
    ];

    const viral = normalizeAndFilterViralPosts(rawItems, "TIKTOK", {
      minViews: 10000,
    });

    expect(viral).toHaveLength(1);
    expect(viral[0].externalId).toBe("tt_viral");
    expect(viral[0].hashtags).toContain("chuyentinhbuon");
    expect(viral[0].metrics.views).toBe(250000);
  });

  it("normalizes Instagram scraper items including latestComments", () => {
    const raw = {
      shortCode: "ABC123",
      ownerUsername: "truyentranh.buon",
      caption: "Có những người chỉ đi cùng ta một đoạn thanh xuân #healing",
      likesCount: 4200,
      commentsCount: 88,
      latestComments: [
        { text: "Đọc tới câu cuối mà rơi nước mắt luôn, giống hệt chuyện của mình năm ngoái." },
        { text: "Quá hay" },
      ],
    };

    const post = normalizeApifyDatasetItem(raw, "INSTAGRAM");
    expect(post).not.toBeNull();
    expect(post?.url).toBe("https://www.instagram.com/p/ABC123/");
    expect(post?.topComments).toHaveLength(1);
    expect(post?.metrics.likes).toBe(4200);
  });

  it("normalizes cheap TikTok Search Scraper (a8lETyMNCF1YNLmWZ) items", () => {
    const raw = {
      id: "7593952072433683719",
      url: "https://www.tiktok.com/@qanhcamon.2/video/7593952072433683719",
      description: "Câu chuyện gia đình đêm giao thừa #tamsu",
      createdAt: "2026-01-11T04:12:34.000Z",
      playCount: 8000000,
      likeCount: 689500,
      commentCount: 2799,
      shareCount: 29700,
      authorUsername: "qanhcamon.2",
      hashtags: ["tamsu"],
    };

    const post = normalizeApifyDatasetItem(raw, "TIKTOK");
    expect(post).not.toBeNull();
    expect(post?.author).toBe("qanhcamon.2");
    expect(post?.metrics.likes).toBe(689500);
    expect(post?.metrics.views).toBe(8000000);
    expect(post?.publishedAt).toBe("2026-01-11T04:12:34.000Z");
  });
});
