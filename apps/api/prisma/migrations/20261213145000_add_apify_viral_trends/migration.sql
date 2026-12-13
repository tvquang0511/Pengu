-- AlterEnum
ALTER TYPE "DiscoverySourceType" ADD VALUE IF NOT EXISTS 'APIFY_FB_CONFESSION';
ALTER TYPE "DiscoverySourceType" ADD VALUE IF NOT EXISTS 'APIFY_TREND_RADAR';
ALTER TYPE "DiscoverySourceType" ADD VALUE IF NOT EXISTS 'APIFY_COMPETITOR';

-- CreateTable
CREATE TABLE IF NOT EXISTS "viral_trend_briefs" (
    "id" UUID NOT NULL,
    "sourceId" UUID,
    "apifyRunId" VARCHAR(100),
    "platform" VARCHAR(30) NOT NULL,
    "topicTitle" VARCHAR(300) NOT NULL,
    "emotionalCore" TEXT NOT NULL,
    "hookTemplates" JSONB NOT NULL DEFAULT '[]',
    "visualMotifs" JSONB NOT NULL DEFAULT '[]',
    "recommendedVisualMode" VARCHAR(40) NOT NULL DEFAULT 'CHARACTER_COMIC',
    "hashtags" JSONB NOT NULL DEFAULT '[]',
    "viralMetrics" JSONB NOT NULL DEFAULT '{}',
    "status" VARCHAR(20) NOT NULL DEFAULT 'NEW',
    "generatedCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "viral_trend_briefs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "viral_trend_briefs_status_createdAt_idx" ON "viral_trend_briefs"("status", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "viral_trend_briefs_apifyRunId_idx" ON "viral_trend_briefs"("apifyRunId");
