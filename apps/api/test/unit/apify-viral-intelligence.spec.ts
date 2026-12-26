import { describe, expect, it } from "vitest";
import {
  classifyHookArchetype,
  computeCompositeViralScore,
  computeEmotionalResonanceIndex,
  computeVelocityScore,
  detectMadOutliers,
  matchCrossPlatformCluster,
} from "../../src/modules/discovery/apify/analytics/viral-intelligence.util.js";

describe("Apify v2 Viral Intelligence Engine", () => {
  it("gives higher velocityScore to a fresh 3-hour post than a stale 90-day post", () => {
    const now = Date.parse("2026-12-26T12:00:00Z");
    const fresh = computeVelocityScore(
      50_000,
      new Date(now - 3 * 3_600_000).toISOString(),
      now,
    );
    const stale = computeVelocityScore(
      200_000,
      new Date(now - 90 * 24 * 3_600_000).toISOString(),
      now,
    );

    expect(fresh.velocityScore).toBeGreaterThan(stale.velocityScore);
    expect(fresh.velocityTier).toBe("EMERGING");
    expect(stale.velocityTier).toBe("EVERGREEN");
  });

  it("rewards high saves and shares in Emotional Resonance Index (ERI)", () => {
    const emotional = computeEmotionalResonanceIndex({
      views: 100_000,
      likes: 8_000,
      comments: 600,
      shares: 1_500,
      saves: 2_000,
    });
    const shallowClickbait = computeEmotionalResonanceIndex({
      views: 100_000,
      likes: 1_200,
      comments: 15,
      shares: 10,
      saves: 5,
    });

    expect(emotional).toBeGreaterThan(shallowClickbait * 10);
  });

  it("detects Tier S/A competitor outliers via Log-MAD robustly", () => {
    const samplePosts = [
      { id: "1", metrics: { views: 10_000 } },
      { id: "2", metrics: { views: 12_000 } },
      { id: "3", metrics: { views: 11_000 } },
      { id: "4", metrics: { views: 9_500 } },
      { id: "5", metrics: { views: 13_000 } },
      { id: "6", metrics: { views: 180_000 } },
    ];

    const res = detectMadOutliers(samplePosts, 2.5);
    expect(res.baselineMedianViews).toBeGreaterThan(10_000);
    expect(res.outliers.length).toBeGreaterThanOrEqual(1);
    expect(res.outliers[0].item.id).toBe("6");
    expect(res.outliers[0].tier).toBe("S");
  });

  it("clusters matching topics across TikTok and Threads with crossPlatformMultiplier", () => {
    const cluster = matchCrossPlatformCluster(
      "Áp lực tuổi 25 cô đơn nơi thành phố",
      ["tuoi25", "codon", "chualanh"],
      "THREADS",
      [
        {
          platform: "TIKTOK",
          topicTitle: "Áp lực tuổi 25 và nỗi cô đơn thành phố",
          hashtags: ["tuoi25", "chualanh"],
          viralMetrics: { clusterKey: "ap-luc-tuoi-25" },
        },
      ],
    );

    expect(cluster.clusterKey).toBe("ap-luc-tuoi-25");
    expect(cluster.crossPlatforms).toContain("TIKTOK");
    expect(cluster.crossPlatforms).toContain("THREADS");
    expect(cluster.crossPlatformMultiplier).toBe(1.35);
  });

  it("classifies hook archetypes into Pengu Story Directions and computes composite score", () => {
    const unsent = classifyHookArchetype(
      "Dòng tin nhắn cuối cùng anh đã xem nhưng không trả lời",
    );
    expect(unsent.hookArchetype).toBe("UNSENT_LETTER");
    expect(unsent.recommendedDirection).toBe("TEXT_MESSAGE_DIARY");

    const score = computeCompositeViralScore({
      velocityScore: 85,
      resonanceIndex: 160,
      outlierTier: "S",
      crossPlatformMultiplier: 1.35,
    });
    expect(score).toBe(100);
  });
});
