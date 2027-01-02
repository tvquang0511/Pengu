-- AlterEnum: SocialPlatform
ALTER TYPE "SocialPlatform" ADD VALUE IF NOT EXISTS 'TELEGRAM';
ALTER TYPE "SocialPlatform" ADD VALUE IF NOT EXISTS 'WEBHOOK';

-- AlterEnum: PublishJobStatus
ALTER TYPE "PublishJobStatus" ADD VALUE IF NOT EXISTS 'QUEUED';

-- CreateTable: social_channel_groups
CREATE TABLE "social_channel_groups" (
    "id" UUID NOT NULL,
    "ownerId" VARCHAR(100) NOT NULL DEFAULT 'default',
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(300),
    "brandKitId" UUID,
    "staggerMinutes" INTEGER NOT NULL DEFAULT 0,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_channel_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_provider_apps
CREATE TABLE "social_provider_apps" (
    "id" UUID NOT NULL,
    "ownerId" VARCHAR(100) NOT NULL DEFAULT 'system',
    "platform" "SocialPlatform" NOT NULL,
    "appId" VARCHAR(150) NOT NULL,
    "appSecretEncrypted" TEXT NOT NULL,
    "redirectUri" TEXT,
    "scopes" JSONB NOT NULL DEFAULT '[]',
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_provider_apps_pkey" PRIMARY KEY ("id")
);

-- AlterTable: social_accounts
ALTER TABLE "social_accounts"
    ADD COLUMN "ownerId" VARCHAR(100) NOT NULL DEFAULT 'default',
    ADD COLUMN "label" VARCHAR(120),
    ADD COLUMN "channelGroupId" UUID,
    ADD COLUMN "brandKitId" UUID,
    ADD COLUMN "signatureFooter" TEXT,
    ADD COLUMN "defaultHashtags" JSONB NOT NULL DEFAULT '[]',
    ADD COLUMN "preferredSlots" JSONB NOT NULL DEFAULT '[]',
    ADD COLUMN "timezone" VARCHAR(60) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    ADD COLUMN "maxPostsPerDay" INTEGER NOT NULL DEFAULT 5,
    ADD COLUMN "healthStatus" VARCHAR(30) NOT NULL DEFAULT 'HEALTHY',
    ADD COLUMN "lastHealthCheckedAt" TIMESTAMP(3),
    ADD COLUMN "lastHealthError" TEXT;

-- Drop old global unique & index on social_accounts
DROP INDEX IF EXISTS "social_accounts_platform_externalAccountId_key";
DROP INDEX IF EXISTS "social_accounts_platform_isActive_idx";

-- Create new multi-tenant unique & indexes on social_accounts
CREATE UNIQUE INDEX "social_accounts_ownerId_platform_externalAccountId_key" ON "social_accounts"("ownerId", "platform", "externalAccountId");
CREATE INDEX "social_accounts_ownerId_platform_isActive_idx" ON "social_accounts"("ownerId", "platform", "isActive");
CREATE INDEX "social_accounts_channelGroupId_idx" ON "social_accounts"("channelGroupId");

-- AddForeignKey: social_accounts.channelGroupId -> social_channel_groups.id
ALTER TABLE "social_accounts"
    ADD CONSTRAINT "social_accounts_channelGroupId_fkey"
    FOREIGN KEY ("channelGroupId") REFERENCES "social_channel_groups"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: publish_jobs
ALTER TABLE "publish_jobs"
    ADD COLUMN "ownerId" VARCHAR(100) NOT NULL DEFAULT 'default',
    ADD COLUMN "batchId" UUID,
    ADD COLUMN "retryCount" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex: social_channel_groups, social_provider_apps, publish_jobs
CREATE INDEX "social_channel_groups_ownerId_idx" ON "social_channel_groups"("ownerId");
CREATE UNIQUE INDEX "social_provider_apps_ownerId_platform_key" ON "social_provider_apps"("ownerId", "platform");
CREATE INDEX "publish_jobs_ownerId_status_scheduledAt_idx" ON "publish_jobs"("ownerId", "status", "scheduledAt");
