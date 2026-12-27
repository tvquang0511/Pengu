-- AlterTable: comic_versions (add metadata JSON for lintReport & autoFixCount)
ALTER TABLE "comic_versions" ADD COLUMN IF NOT EXISTS "metadata" JSONB NOT NULL DEFAULT '{}';

-- CreateTable: ai_usage_audits (LLM & Image Cost Tracking & Budget Guardrail)
CREATE TABLE IF NOT EXISTS "ai_usage_audits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ownerId" VARCHAR(100) NOT NULL DEFAULT 'default',
    "category" VARCHAR(20) NOT NULL,
    "provider" VARCHAR(40) NOT NULL,
    "model" VARCHAR(150) NOT NULL,
    "operation" VARCHAR(60) NOT NULL,
    "keySource" VARCHAR(20) NOT NULL DEFAULT 'SYSTEM_ENV',
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "imageCount" INTEGER NOT NULL DEFAULT 0,
    "estimatedUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "durationMs" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(20) NOT NULL DEFAULT 'OK',
    "errorMessage" TEXT,
    "correlationId" VARCHAR(100),
    "comicId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_usage_audits_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ai_usage_audits_ownerId_createdAt_idx" ON "ai_usage_audits"("ownerId", "createdAt");
CREATE INDEX IF NOT EXISTS "ai_usage_audits_category_provider_createdAt_idx" ON "ai_usage_audits"("category", "provider", "createdAt");
CREATE INDEX IF NOT EXISTS "ai_usage_audits_correlationId_idx" ON "ai_usage_audits"("correlationId");

-- CreateTable: idempotency_records (Atomic Idempotency Engine)
CREATE TABLE IF NOT EXISTS "idempotency_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ownerId" VARCHAR(100) NOT NULL DEFAULT 'default',
    "key" VARCHAR(180) NOT NULL,
    "scope" VARCHAR(80) NOT NULL,
    "requestHash" VARCHAR(64) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS',
    "statusCode" INTEGER NOT NULL DEFAULT 200,
    "responseJson" JSONB,
    "errorMessage" TEXT,
    "lockedUntil" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "idempotency_records_key_key" ON "idempotency_records"("key");
CREATE INDEX IF NOT EXISTS "idempotency_records_scope_createdAt_idx" ON "idempotency_records"("scope", "createdAt");
CREATE INDEX IF NOT EXISTS "idempotency_records_expiresAt_idx" ON "idempotency_records"("expiresAt");

-- CreateTable: brand_kits (Channel Identity & Agent North Star)
CREATE TABLE IF NOT EXISTS "brand_kits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ownerId" VARCHAR(100) NOT NULL DEFAULT 'default',
    "name" VARCHAR(120) NOT NULL,
    "tagline" VARCHAR(250),
    "toneOfVoice" TEXT NOT NULL DEFAULT 'Ấm áp, đồng cảm, đời thường, sâu sắc nhưng không giáo điều',
    "targetAudience" VARCHAR(250),
    "defaultDirection" VARCHAR(40) NOT NULL DEFAULT 'SYMBOLIC_ABSTRACT',
    "defaultArtStyleId" UUID,
    "defaultPanelCount" INTEGER NOT NULL DEFAULT 8,
    "watermarkText" VARCHAR(80),
    "hashtagBank" JSONB NOT NULL DEFAULT '[]',
    "defaultFacebookAccountId" UUID,
    "defaultInstagramAccountId" UUID,
    "postingNotes" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_kits_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "brand_kits_ownerId_isDefault_idx" ON "brand_kits"("ownerId", "isDefault");

DO $$ BEGIN
  ALTER TABLE "brand_kits" ADD CONSTRAINT "brand_kits_defaultArtStyleId_fkey"
    FOREIGN KEY ("defaultArtStyleId") REFERENCES "art_styles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "brand_kits" ADD CONSTRAINT "brand_kits_defaultFacebookAccountId_fkey"
    FOREIGN KEY ("defaultFacebookAccountId") REFERENCES "social_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "brand_kits" ADD CONSTRAINT "brand_kits_defaultInstagramAccountId_fkey"
    FOREIGN KEY ("defaultInstagramAccountId") REFERENCES "social_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
