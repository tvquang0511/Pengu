-- AlterTable
ALTER TABLE "comics" ADD COLUMN IF NOT EXISTS "direction" VARCHAR(40) NOT NULL DEFAULT 'CHARACTER_COMIC';

-- CreateIndex
CREATE INDEX IF NOT EXISTS "comics_direction_createdAt_idx" ON "comics"("direction", "createdAt");
