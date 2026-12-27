import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { z } from "zod";
import { StorageService } from "../../core/storage/storage.service.js";
import { PrismaService } from "../../database/prisma.service.js";
import { FacebookPublisher } from "./providers/facebook.publisher.js";
import { InstagramPublisher } from "./providers/instagram.publisher.js";
import type {
  SocialPlatformType,
  SocialPublisher,
} from "./providers/social-publisher.interface.js";
import { PublishPackageService } from "./publish-package.service.js";
import { SocialAccountsService } from "./social-accounts.service.js";

const CreateSocialPublishSchema = z.object({
  versionId: z.string().uuid().optional(),
  accountIds: z.array(z.string().uuid()).min(1).max(10),
  caption: z.string().max(4000).optional(),
  scheduledAt: z.string().datetime().optional().nullable(),
  forceRepublish: z.boolean().optional(),
  idempotencyKey: z.string().max(120).optional(),
});

export interface SocialPublishQueuePayload {
  publishJobId: string;
}

@Injectable()
export class SocialPublishService {
  private readonly logger = new Logger(SocialPublishService.name);
  private readonly publishers: Partial<
    Record<SocialPlatformType, SocialPublisher>
  >;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly publishPackageService: PublishPackageService,
    private readonly accountsService: SocialAccountsService,
    facebookPublisher: FacebookPublisher,
    instagramPublisher: InstagramPublisher,
    @InjectQueue("social-publishing")
    private readonly publishQueue: Queue<SocialPublishQueuePayload>,
  ) {
    this.publishers = {
      FACEBOOK: facebookPublisher,
      INSTAGRAM: instagramPublisher,
    };
  }

  async createPublishJobs(comicId: string, rawBody: unknown) {
    const parsed = CreateSocialPublishSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Yêu cầu đăng bài không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    const pkg = await this.publishPackageService.getPublishPackage(
      comicId,
      dto.versionId,
    );

    if (!pkg.pages || pkg.pages.length === 0) {
      throw new BadRequestException(
        "Bộ truyện chưa có trang PNG nào được render. Hãy chạy Render Comic PNG trước.",
      );
    }

    const publicImageUrls: string[] = [];
    for (const page of pkg.pages) {
      const publicUrl = this.storage.getPublicUrl(page.storageKey);
      if (!publicUrl || !/^https:\/\//i.test(publicUrl)) {
        throw new BadRequestException(
          "Facebook và Instagram yêu cầu link ảnh HTTPS công khai (cần cấu hình S3_PUBLIC_BASE_URL với Supabase Storage hoặc R2).",
        );
      }
      publicImageUrls.push(publicUrl);
    }

    if (publicImageUrls.length === 0) {
      throw new BadRequestException(
        "Không tìm thấy URL ảnh công khai hợp lệ cho các trang đã render.",
      );
    }

    // Domain-level duplicate publish guard (prevents double-posting same version to same page)
    if (!dto.forceRepublish) {
      const tenMinutesAgo = new Date(Date.now() - 10 * 60_000);
      const existingActive = await this.prisma.publishJob.findFirst({
        where: {
          comicVersionId: pkg.comicVersionId,
          socialAccountId: { in: dto.accountIds },
          OR: [
            { status: { in: ["SCHEDULED", "PUBLISHING"] } },
            { status: "PUBLISHED", publishedAt: { gte: tenMinutesAgo } },
          ],
        },
        include: { socialAccount: { select: { displayName: true } } },
      });

      if (existingActive) {
        throw new ConflictException({
          errorCode: "DUPLICATE_SOCIAL_PUBLISH",
          retryable: false,
          existingJobId: existingActive.id,
          message: `Phiên bản này đã có lệnh đăng (${existingActive.status}) lên "${existingActive.socialAccount?.displayName ?? existingActive.socialAccountId}". Truyền forceRepublish: true nếu muốn đăng lại.`,
        });
      }
    }

    const accounts = await this.prisma.socialAccount.findMany({
      where: {
        id: { in: dto.accountIds },
        isActive: true,
      },
    });

    if (accounts.length === 0) {
      throw new BadRequestException(
        "Không tìm thấy kênh mạng xã hội nào đang hoạt động trong danh sách đã chọn.",
      );
    }

    const caption = (dto.caption?.trim() || pkg.caption).slice(0, 4000);
    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    const createdJobs = [];

    for (const account of accounts) {
      const jobRecord = await this.prisma.publishJob.create({
        data: {
          comicId,
          comicVersionId: pkg.comicVersionId,
          socialAccountId: account.id,
          platform: account.platform,
          caption,
          imageUrls: publicImageUrls,
          scheduledAt,
          status: "SCHEDULED",
        },
        include: {
          socialAccount: {
            select: {
              id: true,
              platform: true,
              displayName: true,
              externalAccountId: true,
            },
          },
        },
      });

      let delayMs = 0;
      if (scheduledAt) {
        const diffMs = scheduledAt.getTime() - Date.now();
        // Facebook supports native scheduling >= 10 minutes out -> dispatch immediately so Meta holds the schedule
        const useFbNative =
          account.platform === "FACEBOOK" &&
          diffMs >= 600_000 &&
          diffMs <= 30 * 24 * 3600 * 1000;
        delayMs = useFbNative ? 0 : Math.max(0, diffMs);
      }

      await this.publishQueue.add(
        "publish-social",
        { publishJobId: jobRecord.id },
        {
          jobId: `social-publish-${jobRecord.id}`,
          delay: delayMs,
          attempts: 3,
          backoff: { type: "exponential", delay: 5000 },
          removeOnComplete: 50,
          removeOnFail: 100,
        },
      );

      createdJobs.push(jobRecord);
    }

    return {
      comicId,
      comicVersionId: pkg.comicVersionId,
      queuedCount: createdJobs.length,
      jobs: createdJobs,
    };
  }

  async executePublishJob(publishJobId: string) {
    const job = await this.prisma.publishJob.findUnique({
      where: { id: publishJobId },
    });
    if (!job) {
      throw new NotFoundException(`PublishJob "${publishJobId}" not found`);
    }

    const publisher = this.publishers[job.platform];
    if (!publisher) {
      throw new Error(
        `Nền tảng ${job.platform} chưa được hỗ trợ đăng tự động ở phiên bản hiện tại.`,
      );
    }

    await this.prisma.publishJob.update({
      where: { id: publishJobId },
      data: { status: "PUBLISHING", error: null },
    });

    try {
      const account = await this.accountsService.getDecryptedAccount(
        job.socialAccountId,
      );
      const imageUrls = Array.isArray(job.imageUrls)
        ? (job.imageUrls as string[])
        : [];

      const result = await publisher.publish({
        externalAccountId: account.externalAccountId,
        accessToken: account.accessToken,
        caption: job.caption,
        imageUrls,
        scheduledAt: job.scheduledAt,
      });

      const updated = await this.prisma.publishJob.update({
        where: { id: publishJobId },
        data: {
          status: result.nativeScheduled ? "SCHEDULED" : "PUBLISHED",
          remotePostId: result.remotePostId,
          remoteUrl: result.remoteUrl,
          publishedAt: result.nativeScheduled ? null : new Date(),
          metadata: {
            ...((job.metadata as Record<string, unknown> | null) ?? {}),
            ...(result.metadata ?? {}),
            nativeScheduled: Boolean(result.nativeScheduled),
          } as any,
        },
      });

      this.logger.log(
        `PublishJob ${publishJobId} (${job.platform}) completed: ${result.remotePostId}`,
      );
      return updated;
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : "Unknown publish error";
      this.logger.error(
        `PublishJob ${publishJobId} (${job.platform}) failed: ${msg}`,
      );

      await this.prisma.publishJob.update({
        where: { id: publishJobId },
        data: {
          status: "FAILED",
          error: msg,
        },
      });
      throw error;
    }
  }

  async listComicPublishJobs(comicId: string) {
    return this.prisma.publishJob.findMany({
      where: { comicId },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        socialAccount: {
          select: {
            id: true,
            platform: true,
            displayName: true,
            externalAccountId: true,
          },
        },
      },
    });
  }

  async retryPublishJob(jobId: string) {
    const job = await this.prisma.publishJob.findUnique({
      where: { id: jobId },
    });
    if (!job) {
      throw new NotFoundException(`PublishJob "${jobId}" not found`);
    }

    await this.prisma.publishJob.update({
      where: { id: jobId },
      data: { status: "SCHEDULED", error: null },
    });

    await this.publishQueue.add(
      "publish-social",
      { publishJobId: job.id },
      {
        jobId: `social-publish-${job.id}-retry-${Date.now()}`,
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: 50,
        removeOnFail: 100,
      },
    );

    return { publishJobId: job.id, status: "SCHEDULED" };
  }
}
