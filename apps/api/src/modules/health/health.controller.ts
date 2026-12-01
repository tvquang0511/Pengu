import { Controller, Get, Optional } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Queue } from "bullmq";
import { access, constants, mkdir } from "node:fs/promises";
import { AppConfigService } from "../../core/config/app-config.service.js";
import { StorageService } from "../../core/storage/storage.service.js";
import { PrismaService } from "../../database/prisma.service.js";
import { AiService } from "../ai/ai.service.js";
import { ImageGenerationService } from "../images/image-generation.service.js";

@ApiTags("Health")
@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly appConfig?: AppConfigService,
    @Optional() private readonly storage?: StorageService,
    @Optional() private readonly aiService?: AiService,
    @Optional() private readonly imageService?: ImageGenerationService,
    @Optional()
    @InjectQueue("story-scoring")
    private readonly scoringQueue?: Queue,
  ) {}

  @Get()
  @ApiOperation({ summary: "Kiểm tra nhanh trạng thái API & PostgreSQL" })
  async check() {
    let database = "down";
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = "up";
    } catch {
      database = "down";
    }

    return {
      status: database === "up" ? "ok" : "degraded",
      service: "@storycanvas/api",
      database,
      timestamp: new Date().toISOString(),
    };
  }

  @Get("details")
  @ApiOperation({
    summary:
      "Kiểm tra chuyên sâu: PostgreSQL, Redis/BullMQ, thư mục Storage, AI Providers & RAM",
  })
  @ApiResponse({ status: 200, description: "Báo cáo sức khỏe hệ thống chi tiết" })
  async checkDetails() {
    // 1. PostgreSQL check
    const dbStart = Date.now();
    let dbStatus: "up" | "down" = "down";
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbStatus = "up";
    } catch {
      dbStatus = "down";
    }
    const dbLatencyMs = Date.now() - dbStart;

    // 2. Redis check via BullMQ queue
    const redisStart = Date.now();
    let redisStatus: "up" | "down" | "unknown" = "unknown";
    if (this.scoringQueue) {
      try {
        await this.scoringQueue.getJobCounts("waiting");
        redisStatus = "up";
      } catch {
        redisStatus = "down";
      }
    }
    const redisLatencyMs = Date.now() - redisStart;

    // 3. Storage check (supports both local and S3/MinIO/R2 drivers)
    const storageHealth = this.storage
      ? await this.storage.checkHealth()
      : {
          status: "up" as const,
          driver: "local" as const,
          location: this.appConfig?.storageDir ?? "./storage",
        };

    const mem = process.memoryUsage();
    const overallOk =
      dbStatus === "up" &&
      redisStatus !== "down" &&
      storageHealth.status === "up";

    return {
      status: overallOk ? "ok" : "degraded",
      service: "@storycanvas/api",
      uptimeSeconds: Math.round(process.uptime()),
      memoryMb: {
        rss: Math.round(mem.rss / 1024 / 1024),
        heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
      },
      checks: {
        database: { status: dbStatus, latencyMs: dbLatencyMs },
        redis: { status: redisStatus, latencyMs: redisLatencyMs },
        storage: {
          status: storageHealth.status,
          driver: storageHealth.driver,
          path: storageHealth.location,
        },
      },
      providers: {
        llm: this.aiService?.getProviderStatus() ?? null,
        image: this.imageService?.getProviderStatus() ?? null,
      },
      timestamp: new Date().toISOString(),
    };
  }
}
