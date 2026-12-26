-- CreateTable: apify_run_audits (Apify v2 Cost Guard & Run Audit)
CREATE TABLE IF NOT EXISTS "apify_run_audits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "sourceId" UUID,
    "runId" VARCHAR(100) NOT NULL,
    "datasetId" VARCHAR(100),
    "actorId" VARCHAR(150) NOT NULL,
    "actorTier" VARCHAR(20) NOT NULL DEFAULT 'BUDGET',
    "platform" VARCHAR(30) NOT NULL,
    "stage" VARCHAR(20) NOT NULL DEFAULT 'SCOUT',
    "status" VARCHAR(20) NOT NULL DEFAULT 'RUNNING',
    "itemsCollected" INTEGER NOT NULL DEFAULT 0,
    "trendsCreated" INTEGER NOT NULL DEFAULT 0,
    "usageTotalUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "apify_run_audits_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "apify_run_audits_runId_key" ON "apify_run_audits"("runId");
CREATE INDEX IF NOT EXISTS "apify_run_audits_sourceId_createdAt_idx" ON "apify_run_audits"("sourceId", "createdAt");
CREATE INDEX IF NOT EXISTS "apify_run_audits_status_createdAt_idx" ON "apify_run_audits"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "apify_run_audits_createdAt_idx" ON "apify_run_audits"("createdAt");
