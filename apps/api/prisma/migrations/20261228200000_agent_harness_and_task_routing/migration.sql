-- CreateTable: ai_task_routes
CREATE TABLE "ai_task_routes" (
    "id" UUID NOT NULL,
    "ownerId" VARCHAR(100) NOT NULL DEFAULT 'default',
    "taskKey" VARCHAR(50) NOT NULL,
    "credentialId" UUID,
    "provider" VARCHAR(40),
    "modelOverride" VARCHAR(150),
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_task_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable: agent_runs
CREATE TABLE "agent_runs" (
    "id" UUID NOT NULL,
    "ownerId" VARCHAR(100) NOT NULL DEFAULT 'default',
    "goalType" VARCHAR(40) NOT NULL DEFAULT 'FULL_PIPELINE',
    "autonomyMode" VARCHAR(40) NOT NULL DEFAULT 'SEMI_AUTO_PUBLISH_GATE',
    "artworkStrategy" VARCHAR(30) NOT NULL DEFAULT 'API_AUTO',
    "status" VARCHAR(30) NOT NULL DEFAULT 'QUEUED',
    "currentPhase" VARCHAR(50) NOT NULL DEFAULT 'INIT',
    "userInstruction" TEXT,
    "brandKitId" UUID,
    "routingOverrides" JSONB NOT NULL DEFAULT '{}',
    "storyId" UUID,
    "comicId" UUID,
    "comicVersionId" UUID,
    "pendingCheckpoint" VARCHAR(40),
    "checkpointSummary" TEXT,
    "stateJson" JSONB NOT NULL DEFAULT '{}',
    "finalSummary" TEXT,
    "errorMessage" TEXT,
    "stepCount" INTEGER NOT NULL DEFAULT 0,
    "maxSteps" INTEGER NOT NULL DEFAULT 18,
    "totalTokens" INTEGER NOT NULL DEFAULT 0,
    "estimatedUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable: agent_steps
CREATE TABLE "agent_steps" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "stepNumber" INTEGER NOT NULL,
    "phase" VARCHAR(50) NOT NULL,
    "thought" TEXT,
    "toolName" VARCHAR(80) NOT NULL,
    "toolInput" JSONB NOT NULL DEFAULT '{}',
    "toolOutput" JSONB,
    "status" VARCHAR(20) NOT NULL DEFAULT 'OK',
    "durationMs" INTEGER NOT NULL DEFAULT 0,
    "provider" VARCHAR(40),
    "model" VARCHAR(120),
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "estimatedUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable: agent_schedules
CREATE TABLE "agent_schedules" (
    "id" UUID NOT NULL,
    "ownerId" VARCHAR(100) NOT NULL DEFAULT 'default',
    "name" VARCHAR(120) NOT NULL,
    "cronExpr" VARCHAR(60) NOT NULL DEFAULT '0 8 * * *',
    "timezone" VARCHAR(60) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "isEnabled" BOOLEAN NOT NULL DEFAULT false,
    "goalType" VARCHAR(40) NOT NULL DEFAULT 'FULL_PIPELINE',
    "autonomyMode" VARCHAR(40) NOT NULL DEFAULT 'SEMI_AUTO_PUBLISH_GATE',
    "artworkStrategy" VARCHAR(30) NOT NULL DEFAULT 'API_AUTO',
    "brandKitId" UUID,
    "routingOverrides" JSONB NOT NULL DEFAULT '{}',
    "userInstruction" TEXT,
    "lastRunAt" TIMESTAMP(3),
    "lastRunId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ai_task_routes_ownerId_taskKey_key" ON "ai_task_routes"("ownerId", "taskKey");
CREATE INDEX "ai_task_routes_ownerId_isEnabled_idx" ON "ai_task_routes"("ownerId", "isEnabled");

-- CreateIndex
CREATE INDEX "agent_runs_ownerId_status_createdAt_idx" ON "agent_runs"("ownerId", "status", "createdAt");
CREATE INDEX "agent_runs_comicId_idx" ON "agent_runs"("comicId");

-- CreateIndex
CREATE UNIQUE INDEX "agent_steps_runId_stepNumber_key" ON "agent_steps"("runId", "stepNumber");
CREATE INDEX "agent_steps_runId_createdAt_idx" ON "agent_steps"("runId", "createdAt");

-- CreateIndex
CREATE INDEX "agent_schedules_ownerId_isEnabled_idx" ON "agent_schedules"("ownerId", "isEnabled");

-- AddForeignKey
ALTER TABLE "ai_task_routes" ADD CONSTRAINT "ai_task_routes_credentialId_fkey" FOREIGN KEY ("credentialId") REFERENCES "ai_credentials"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_steps" ADD CONSTRAINT "agent_steps_runId_fkey" FOREIGN KEY ("runId") REFERENCES "agent_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
