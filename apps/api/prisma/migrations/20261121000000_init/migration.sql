-- CreateEnum
CREATE TYPE "StoryStatus" AS ENUM ('DRAFT', 'READY', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ComicStatus" AS ENUM ('DRAFT', 'QUEUED', 'GENERATING', 'NEEDS_REVIEW', 'APPROVED', 'FAILED');

-- CreateEnum
CREATE TYPE "WorkflowStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PanelStatus" AS ENUM ('PENDING', 'GENERATING', 'GENERATED', 'APPROVED', 'FAILED');

-- CreateEnum
CREATE TYPE "GenerationJobStatus" AS ENUM ('PENDING', 'ACTIVE', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AssetType" AS ENUM ('CHARACTER_REFERENCE', 'PANEL_IMAGE', 'COMIC_PAGE', 'COMIC_EXPORT');

-- CreateTable
CREATE TABLE "stories" (
    "id" UUID NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "sourceUrl" TEXT,
    "sourceTitle" TEXT,
    "originalText" TEXT,
    "summary" TEXT,
    "coreConflict" TEXT,
    "ending" TEXT,
    "language" VARCHAR(10) NOT NULL DEFAULT 'vi',
    "status" "StoryStatus" NOT NULL DEFAULT 'DRAFT',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "art_styles" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "basePrompt" TEXT NOT NULL,
    "negativePrompt" TEXT,
    "colorPalette" JSONB NOT NULL DEFAULT '{}',
    "visualRules" JSONB NOT NULL DEFAULT '{}',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "art_styles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "characters" (
    "id" UUID NOT NULL,
    "storyId" UUID,
    "artStyleId" UUID,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "appearance" JSONB NOT NULL,
    "personality" JSONB NOT NULL DEFAULT '{}',
    "clothing" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "characters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "character_references" (
    "id" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,
    "referenceType" TEXT NOT NULL DEFAULT 'CHARACTER_SHEET',
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "character_references_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comics" (
    "id" UUID NOT NULL,
    "storyId" UUID NOT NULL,
    "artStyleId" UUID NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "status" "ComicStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comic_versions" (
    "id" UUID NOT NULL,
    "comicId" UUID NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "layoutType" TEXT NOT NULL DEFAULT 'VERTICAL',
    "outputFormat" TEXT NOT NULL DEFAULT 'PNG',
    "totalPanels" INTEGER NOT NULL DEFAULT 0,
    "canvasWidth" INTEGER NOT NULL DEFAULT 1080,
    "canvasHeight" INTEGER NOT NULL DEFAULT 1350,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comic_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "panels" (
    "id" UUID NOT NULL,
    "comicVersionId" UUID NOT NULL,
    "panelNumber" INTEGER NOT NULL,
    "sceneDescription" TEXT,
    "actionDescription" TEXT,
    "expressionDescription" TEXT,
    "cameraAngle" VARCHAR(100),
    "background" TEXT,
    "narration" TEXT,
    "dialogue" JSONB NOT NULL DEFAULT '[]',
    "imagePrompt" TEXT,
    "status" "PanelStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "panels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "panel_characters" (
    "panelId" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "action" TEXT,
    "expression" TEXT,

    CONSTRAINT "panel_characters_pkey" PRIMARY KEY ("panelId","characterId")
);

-- CreateTable
CREATE TABLE "assets" (
    "id" UUID NOT NULL,
    "panelId" UUID,
    "type" "AssetType" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" VARCHAR(100),
    "width" INTEGER,
    "height" INTEGER,
    "fileSize" BIGINT,
    "checksum" VARCHAR(64),
    "isSelected" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_runs" (
    "id" UUID NOT NULL,
    "comicId" UUID NOT NULL,
    "status" "WorkflowStatus" NOT NULL DEFAULT 'PENDING',
    "currentStep" VARCHAR(100),
    "input" JSONB NOT NULL DEFAULT '{}',
    "result" JSONB,
    "error" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generation_jobs" (
    "id" UUID NOT NULL,
    "workflowRunId" UUID,
    "panelId" UUID NOT NULL,
    "outputAssetId" UUID,
    "provider" VARCHAR(100) NOT NULL,
    "modelName" VARCHAR(150) NOT NULL,
    "prompt" TEXT NOT NULL,
    "input" JSONB NOT NULL DEFAULT '{}',
    "status" "GenerationJobStatus" NOT NULL DEFAULT 'PENDING',
    "attemptNumber" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "estimatedCost" DECIMAL(12,6),
    "actualCost" DECIMAL(12,6),
    "providerRequestId" VARCHAR(255),
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "generation_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stories_status_createdAt_idx" ON "stories"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "art_styles_slug_key" ON "art_styles"("slug");

-- CreateIndex
CREATE INDEX "characters_storyId_idx" ON "characters"("storyId");

-- CreateIndex
CREATE INDEX "character_references_characterId_idx" ON "character_references"("characterId");

-- CreateIndex
CREATE INDEX "comics_status_createdAt_idx" ON "comics"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "comic_versions_comicId_versionNumber_key" ON "comic_versions"("comicId", "versionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "panels_comicVersionId_panelNumber_key" ON "panels"("comicVersionId", "panelNumber");

-- CreateIndex
CREATE UNIQUE INDEX "assets_storageKey_key" ON "assets"("storageKey");

-- CreateIndex
CREATE INDEX "assets_panelId_type_idx" ON "assets"("panelId", "type");

-- CreateIndex
CREATE INDEX "workflow_runs_status_createdAt_idx" ON "workflow_runs"("status", "createdAt");

-- CreateIndex
CREATE INDEX "generation_jobs_status_createdAt_idx" ON "generation_jobs"("status", "createdAt");

-- CreateIndex
CREATE INDEX "generation_jobs_panelId_idx" ON "generation_jobs"("panelId");

-- AddForeignKey
ALTER TABLE "characters" ADD CONSTRAINT "characters_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "stories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "characters" ADD CONSTRAINT "characters_artStyleId_fkey" FOREIGN KEY ("artStyleId") REFERENCES "art_styles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_references" ADD CONSTRAINT "character_references_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comics" ADD CONSTRAINT "comics_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "stories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comics" ADD CONSTRAINT "comics_artStyleId_fkey" FOREIGN KEY ("artStyleId") REFERENCES "art_styles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comic_versions" ADD CONSTRAINT "comic_versions_comicId_fkey" FOREIGN KEY ("comicId") REFERENCES "comics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "panels" ADD CONSTRAINT "panels_comicVersionId_fkey" FOREIGN KEY ("comicVersionId") REFERENCES "comic_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "panel_characters" ADD CONSTRAINT "panel_characters_panelId_fkey" FOREIGN KEY ("panelId") REFERENCES "panels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "panel_characters" ADD CONSTRAINT "panel_characters_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_panelId_fkey" FOREIGN KEY ("panelId") REFERENCES "panels"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_comicId_fkey" FOREIGN KEY ("comicId") REFERENCES "comics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generation_jobs" ADD CONSTRAINT "generation_jobs_workflowRunId_fkey" FOREIGN KEY ("workflowRunId") REFERENCES "workflow_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generation_jobs" ADD CONSTRAINT "generation_jobs_panelId_fkey" FOREIGN KEY ("panelId") REFERENCES "panels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generation_jobs" ADD CONSTRAINT "generation_jobs_outputAssetId_fkey" FOREIGN KEY ("outputAssetId") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

