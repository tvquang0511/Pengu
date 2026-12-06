import { BadRequestException, Injectable, Optional } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { AppConfigService } from "../../core/config/app-config.service.js";
import { StorageService } from "../../core/storage/storage.service.js";
import { PrismaService } from "../../database/prisma.service.js";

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
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly storage?: StorageService,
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

  async cleanupUnusedAssets(options?: { includeOldPanelImages?: boolean }) {
    if (!this.prisma || !this.storage) {
      throw new BadRequestException("Storage cleanup service is unavailable");
    }

    const orConditions: Array<Record<string, unknown>> = [
      {
        panelId: null,
        type: { not: "CHARACTER_REFERENCE" },
      },
      {
        type: "COMIC_PAGE",
        isSelected: false,
      },
    ];

    if (options?.includeOldPanelImages) {
      orConditions.push({
        type: "PANEL_IMAGE",
        isSelected: false,
      });
    }

    const unusedAssets = await this.prisma.asset.findMany({
      where: {
        OR: orConditions as any,
      },
      select: {
        id: true,
        storageKey: true,
        fileSize: true,
      },
    });

    if (unusedAssets.length === 0) {
      return {
        deletedFiles: 0,
        freedBytes: 0,
        freedMb: 0,
        storageDriver: this.storage.activeDriverName,
      };
    }

    let freedBytes = 0;
    for (const asset of unusedAssets) {
      freedBytes += Number(asset.fileSize ?? 0);
    }

    await Promise.all(
      unusedAssets.map((a) =>
        this.storage!.deleteFile(a.storageKey).catch(() => undefined),
      ),
    );

    await this.prisma.asset.deleteMany({
      where: { id: { in: unusedAssets.map((a) => a.id) } },
    });

    return {
      deletedFiles: unusedAssets.length,
      freedBytes,
      freedMb: Number((freedBytes / 1024 / 1024).toFixed(2)),
      storageDriver: this.storage.activeDriverName,
    };
  }

  getSafeConfig() {
    return this.appConfig.getSafeConfigSummary();
  }
}
