import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildStoryLocalizationPrompt,
  splitStoryIntoTranslationChunks,
} from "../../src/modules/ai/prompts/story-localization.prompt.js";
import { detectCompetitorOutliers } from "../../src/modules/discovery/apify/apify-normalizer.util.js";
import { DiscoveryExternalIngestService } from "../../src/modules/discovery/discovery-external-ingest.service.js";
import {
  parseYoutubeVideoId,
  YoutubeCommentsCollector,
  YoutubeTranscriptCollector,
} from "../../src/modules/discovery/engine/index.js";
import {
  assertLocalizationAllowed,
  resolveCandidateLocalizationState,
} from "../../src/modules/discovery/localization-state.util.js";

describe("Discovery Expansion, Competitor Outlier Radar & Controlled Story Translation", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("parses YouTube video IDs across watch, youtu.be, shorts, and raw IDs", () => {
    expect(
      parseYoutubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s"),
    ).toBe("dQw4w9WgXcQ");
    expect(parseYoutubeVideoId("https://youtu.be/AbCdEf12345?si=test")).toBe(
      "AbCdEf12345",
    );
    expect(
      parseYoutubeVideoId("https://www.youtube.com/shorts/ZyXwVu98765"),
    ).toBe("ZyXwVu98765");
    expect(parseYoutubeVideoId("ZyXwVu98765")).toBe("ZyXwVu98765");
    expect(parseYoutubeVideoId("https://example.com/not-youtube")).toBeNull();
  });

  it("collects high-engagement sad-song YouTube comments and filters short/low-like/spam entries", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/youtube/v3/videos")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                snippet: {
                  title: "Lạ Lùng - Vũ. (Official MV)",
                  channelTitle: "Vũ. Official",
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          items: [
            {
              id: "c_valid",
              snippet: {
                topLevelComment: {
                  id: "c_valid",
                  snippet: {
                    textOriginal:
                      "5 năm trước mình và cô ấy từng ngồi dưới hiên mưa nghe đi nghe lại bài hát này bằng một chiếc tai nghe dây cũ. Giờ cô ấy đã làm cô dâu của người khác, chỉ còn mình ở lại với lời hứa chưa kịp thực hiện.",
                    authorDisplayName: "@minhkhoi",
                    likeCount: 185,
                    publishedAt: "2026-10-01T12:00:00Z",
                  },
                },
              },
            },
            {
              id: "c_short",
              snippet: {
                topLevelComment: {
                  id: "c_short",
                  snippet: {
                    textOriginal: "Bài hát hay quá!",
                    likeCount: 500,
                  },
                },
              },
            },
            {
              id: "c_spam",
              snippet: {
                topLevelComment: {
                  id: "c_spam",
                  snippet: {
                    textOriginal:
                      "Ai đang buồn vào kênh mình nghe nhạc lofi chữa lành và sub chéo ủng hộ nhau nhé https://spam.example.com/abc",
                    likeCount: 90,
                  },
                },
              },
            },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const collector = new YoutubeCommentsCollector(mockFetch);
    const items = await collector.collect({
      videoUrlOrId: "https://youtu.be/AbCdEf12345",
      apiKey: "test-yt-key",
      minLikes: 20,
      minLength: 100,
    });

    expect(items).toHaveLength(1);
    expect(items[0].sourceType).toBe("YOUTUBE_COMMENTS");
    expect(items[0].engagementScore).toBe(185);
    expect(items[0].cleanUrl).toContain("lc=c_valid");
    expect(items[0].title).toContain("Lạ Lùng");
  });

  it("extracts YouTube Radio / Podcast captions via pure-fetch YoutubeTranscriptCollector", async () => {
    const playerJson = JSON.stringify({
      videoDetails: {
        title: "Blog Radio: Chuyến Tàu Cuối Cùng Mùa Đông",
        author: "Radio Đêm Khuya",
        viewCount: "54200",
      },
      captions: {
        playerCaptionsTracklistRenderer: {
          captionTracks: [
            {
              baseUrl: "https://www.youtube.com/api/timedtext?v=AbCdEf12345&lang=vi",
              languageCode: "vi",
            },
          ],
        },
      },
    });

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("youtube.com/watch")) {
        return new Response(
          `<html><script>var ytInitialPlayerResponse = ${playerJson};</script></html>`,
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          events: [
            { segs: [{ utf8: "[Âm nhạc] Đêm cuối đông năm ấy, ga tàu vắng lặng chỉ còn ánh đèn vàng." }] },
            { segs: [{ utf8: "Em cầm chiếc khăn len đỏ đứng đợi chuyến tàu cuối cùng rời thành phố, lòng vẫn hy vọng anh sẽ chạy đến giữ em lại." }] },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const collector = new YoutubeTranscriptCollector(mockFetch);
    const items = await collector.collect({
      videoUrlOrId: "AbCdEf12345",
    });

    expect(items).toHaveLength(1);
    expect(items[0].sourceType).toBe("YOUTUBE_TRANSCRIPT");
    expect(items[0].title).toContain("Chuyến Tàu Cuối Cùng");
    expect(items[0].originalText).not.toContain("[Âm nhạc]");
    expect(items[0].originalText).toContain("chiếc khăn len đỏ");
  });

  it("validates x-api-key on webhook ingest and blocks unauthorized Telegram chat IDs", async () => {
    process.env.DISCOVERY_INGEST_API_KEY = "pengu_secret_ingest_key";
    process.env.TELEGRAM_BOT_TOKEN = "12345:test_bot";
    process.env.TELEGRAM_ALLOWED_CHAT_IDS = "999888";

    const ingestMock = {
      ingestCollectedItems: vi.fn(async (items: unknown[]) => ({
        collectedCount: items.length,
        skippedDuplicates: 0,
        filteredOutCount: 0,
        items,
      })),
    };

    const service = new DiscoveryExternalIngestService(ingestMock as any);
    const telegramReplies: string[] = [];
    service.setFetchImpl(
      (async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.body) {
          const parsed = JSON.parse(String(init.body)) as { text?: string };
          if (parsed.text) telegramReplies.push(parsed.text);
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as typeof fetch,
    );

    await expect(
      service.ingestWithApiKey("wrong_key", {
        originalText: "Một câu chuyện tâm sự dài hơn hai mươi ký tự để kiểm tra.",
      }),
    ).rejects.toThrow();

    const okRes = await service.ingestWithApiKey("pengu_secret_ingest_key", {
      sourceName: "Threads",
      items: [
        {
          title: "Tin nhắn lúc 2 giờ sáng",
          originalText:
            "Chúng tôi chia tay không một lời cãi vã, chỉ còn chiếc chìa khóa cũ đặt trên bàn gỗ.",
        },
      ],
    });
    expect(okRes.collectedCount).toBe(1);
    expect(ingestMock.ingestCollectedItems).toHaveBeenCalledTimes(1);

    // Unauthorized Telegram chat is blocked
    const blocked = await service.handleTelegramWebhook(undefined, {
      message: {
        chat: { id: 111222 },
        text: "Câu chuyện từ người lạ không nằm trong danh sách cho phép.",
      },
    });
    expect(blocked.ignored).toBe("unauthorized_chat");
    expect(ingestMock.ingestCollectedItems).toHaveBeenCalledTimes(1);

    // Authorized Telegram chat saves story & sends confirmation reply
    const allowed = await service.handleTelegramWebhook(undefined, {
      message: {
        chat: { id: 999888 },
        text: "Chiếc ô dưới hiên mưa\nChiều hôm đó mưa tầm tã, anh vẫn đứng đợi trước cổng trường dù biết em đã nhận lời đi du học.",
      },
    });
    expect(allowed.ok).toBe(true);
    expect(ingestMock.ingestCollectedItems).toHaveBeenCalledTimes(2);
    expect(telegramReplies.some((msg) => msg.includes("Pengu Inbox"))).toBe(true);
  });

  it("detects Competitor Outliers (>= 2.5x channel median views) per creator", () => {
    const rawDataset = [
      { id: "1", authorUsername: "rival_comic", text: "Bài thường 1", playCount: 18000, diggCount: 900 },
      { id: "2", authorUsername: "rival_comic", text: "Bài thường 2", playCount: 20000, diggCount: 1100 },
      { id: "3", authorUsername: "rival_comic", text: "Bài thường 3", playCount: 22000, diggCount: 1200 },
      { id: "4", authorUsername: "rival_comic", text: "Bài thường 4", playCount: 19000, diggCount: 950 },
      {
        id: "5",
        authorUsername: "rival_comic",
        text: "Bài nổ view đột biến: Ông nội giao nhiệm vụ mùa đông",
        playCount: 120000,
        diggCount: 9800,
        shareCount: 2400,
      },
    ];

    const { outliers, medianViews } = detectCompetitorOutliers(
      rawDataset,
      "TIKTOK",
      { minMultiplier: 2.5 },
    );

    expect(medianViews).toBe(20000);
    expect(outliers).toHaveLength(1);
    expect(outliers[0].externalId).toBe("5");
    expect(outliers[0].outlierRatio).toBe(6);
  });

  it("chunks long English stories without truncation and preserves legacy rawOriginalText compatibility + rights guard", () => {
    const paraA = `Paragraph A start. ${"She waited by the winter train station holding a faded letter. ".repeat(60)}Paragraph A end.`;
    const paraB = `Paragraph B start. ${"Years later, he finally found the wooden music box in the attic. ".repeat(60)}Paragraph B end.`;
    const longStory = `${paraA}\n\n${paraB}`;

    const chunks = splitStoryIntoTranslationChunks(longStory, 4500);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0]).toContain("Paragraph A start.");
    expect(chunks[chunks.length - 1]).toContain("Paragraph B end.");

    const prompt = buildStoryLocalizationPrompt({
      title: "The Winter Train",
      originalText: chunks[0],
      chunkIndex: 0,
      totalChunks: chunks.length,
    });
    expect(prompt.systemInstruction).toContain("KHÔNG TÓM LƯỢC");
    expect(prompt.systemInstruction).toContain(`PHẦN 1/${chunks.length}`);

    const legacyState = resolveCandidateLocalizationState({
      title: "Chuyến tàu mùa đông",
      originalText: "Bản tiếng Việt đã dịch từ trước.",
      language: "vi",
      metadata: {
        discovery: {
          rawOriginalTitle: "The Winter Train",
          rawOriginalText: "Original English text preserved intact.",
          localizationStatus: "COMPLETED",
        },
      },
    });
    expect(legacyState.source.title).toBe("The Winter Train");
    expect(legacyState.translation?.title).toBe("Chuyến tàu mùa đông");
    expect(legacyState.activeVersion).toBe("translation");

    const unconfirmedState = resolveCandidateLocalizationState({
      title: "New Reddit Post",
      originalText: "Untranslated English confession.",
      language: "en",
      metadata: { discovery: {} },
    });
    expect(unconfirmedState.rightsStatus).toBe("UNKNOWN");
    expect(() => assertLocalizationAllowed(unconfirmedState, false)).toThrow();
    expect(assertLocalizationAllowed(unconfirmedState, true)).toBe("AUTHORIZED");
  });
});
