import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { AppConfigService } from "../../core/config/app-config.service.js";

export type ManagedQueueName =
  | "story-scoring"
  | "story-adaptation"
  | "comic-generation"
  | "image-generation";

interface FolderStats {
  files: number;
  bytes: number;
}

@Injectable()
export class MaintenanceService {
  private readonly queueMap: Map<ManagedQueueName, Queue>;

  constructor(
    private readonly appConfig: AppConfigService,
    @InjectQueue("story-scoring") storyScoringQueue: Queue,
    @InjectQueue("story-adaptation") storyAdaptationQueue: Queue,
    @InjectQueue("comic-generation") comicGenerationQueue: Queue,
    @InjectQueue("image-generation") imageGenerationQueue: Queue,
  ) {
    this.queueMap = new Map<ManagedQueueName, Queue>([
      ["story-scoring", storyScoringQueue],
      ["story-adaptation", storyAdaptationQueue],
      ["comic-generation", comicGenerationQueue],
      ["image-generation", imageGenerationQueue],
    ]);
  }

  private resolveQueue(name: string): Queue {
    const queue = this.queueMap.get(name as ManagedQueueName);
    if (!queue) {
      throw new BadRequestException(
        `Invalid queue name "${name}". Valid queues: ${Array.from(this.queueMap.keys()).join(", ")}`,
      );
    }
    return queue;
  }

  async getQueuesOverview() {
    const queues = [];

    for (const [name, queue] of this.queueMap.entries()) {
      const counts = await queue.getJobCounts(
        "waiting",
        "active",
        "completed",
        "failed",
        "delayed",
      );
      queues.push({
        name,
        counts,
      });
    }

    return {
      timestamp: new Date().toISOString(),
      queues,
    };
  }

  async retryFailedJobs(name: string, limit = 50) {
    const queue = this.resolveQueue(name);
    const failedJobs = await queue.getFailed(0, Math.max(0, limit - 1));

    let retriedCount = 0;
    for (const job of failedJobs) {
      await job.retry();
      retriedCount++;
    }

    return {
      queue: name,
      retriedCount,
    };
  }

  async cleanQueue(
    name: string,
    status: "completed" | "failed" = "failed",
    limit = 200,
  ) {
    const queue = this.resolveQueue(name);
    const removedIds = await queue.clean(0, limit, status);
    return {
      queue: name,
      status,
      removedCount: removedIds.length,
    };
  }

  private async walkFolder(dirPath: string): Promise<FolderStats> {
    let files = 0;
    let bytes = 0;

    let entries;
    try {
      entries = await readdir(dirPath, { withFileTypes: true });
    } catch {
      return { files: 0, bytes: 0 };
    }

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        const sub = await this.walkFolder(fullPath);
        files += sub.files;
        bytes += sub.bytes;
      } else if (entry.isFile()) {
        const info = await stat(fullPath).catch(() => null);
        if (info) {
          files++;
          bytes += info.size;
        }
      }
    }

    return { files, bytes };
  }

  async getStorageStats() {
    const rootDir = this.appConfig.storageDir;
    const buckets = ["panels", "exports", "characters"] as const;
    const breakdown: Record<string, { files: number; sizeMb: number }> = {};

    let totalFiles = 0;
    let totalBytes = 0;

    for (const bucket of buckets) {
      const stats = await this.walkFolder(path.join(rootDir, bucket));
      totalFiles += stats.files;
      totalBytes += stats.bytes;
      breakdown[bucket] = {
        files: stats.files,
        sizeMb: Number((stats.bytes / 1024 / 1024).toFixed(2)),
      };
    }

    return {
      storageDir: rootDir,
      totalFiles,
      totalSizeMb: Number((totalBytes / 1024 / 1024).toFixed(2)),
      breakdown,
      timestamp: new Date().toISOString(),
    };
  }

  getSafeConfig() {
    return this.appConfig.getSafeConfigSummary();
  }
}
