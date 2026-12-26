-- CreateTable: ai_credentials (Multi-tenant BYOK AI Key Vault)
CREATE TABLE IF NOT EXISTS "ai_credentials" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ownerId" VARCHAR(100) NOT NULL DEFAULT 'default',
    "label" VARCHAR(120) NOT NULL,
    "category" VARCHAR(20) NOT NULL DEFAULT 'LLM',
    "provider" VARCHAR(40) NOT NULL,
    "encryptedApiKey" TEXT NOT NULL,
    "maskedKey" VARCHAR(40) NOT NULL,
    "baseUrl" VARCHAR(300),
    "model" VARCHAR(150),
    "extraConfig" JSONB NOT NULL DEFAULT '{}',
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "lastTestedAt" TIMESTAMP(3),
    "lastTestStatus" VARCHAR(20),
    "lastTestError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_credentials_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ai_credentials_ownerId_category_isEnabled_idx" ON "ai_credentials"("ownerId", "category", "isEnabled");
CREATE INDEX IF NOT EXISTS "ai_credentials_ownerId_provider_isEnabled_idx" ON "ai_credentials"("ownerId", "provider", "isEnabled");
