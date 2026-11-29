-- CreateEnum
CREATE TYPE "DiscoverySourceType" AS ENUM ('RSS', 'URLS', 'REDDIT', 'YOUTUBE_COMMENTS', 'YOUTUBE_TRANSCRIPT', 'SEED_MATRIX');

-- CreateTable
CREATE TABLE "discovery_sources" (
    "id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "type" "DiscoverySourceType" NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "category" VARCHAR(80) NOT NULL DEFAULT 'tinh-yeu',
    "language" VARCHAR(10) NOT NULL DEFAULT 'vi',
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "autoScore" BOOLEAN NOT NULL DEFAULT true,
    "fetchFullArticle" BOOLEAN NOT NULL DEFAULT true,
    "lastFetchedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "totalCollected" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "discovery_sources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "discovery_sources_isEnabled_type_idx" ON "discovery_sources"("isEnabled", "type");
