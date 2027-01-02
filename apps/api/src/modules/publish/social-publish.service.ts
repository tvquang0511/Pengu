import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StorageService } from "../../core/storage/storage.service.js";
import { PrismaService } from "../../database/prisma.service.js";
import type {
  RenderedSlideMedia,
  SocialPlatformType,
} from "./providers/social-publisher.interface.js";
import { SocialPublisherRegistry } from "./providers/social-publisher.registry.js";
import { PublishPackageService } from "./publish-package.service.js";
import { SocialAccountsService } from "./social-accounts.service.js";
import {
  DEFAULT_OWNER_ID,
  SOCIAL_PUBLISH_QUEUE_NAME,
} from "./social-publish.constants.js";

const SocialPlatformEnum = z.enum([
  "FACEBOOK",
  "INSTAGRAM",
  "TIKTOK",
  "TELEGRAM",
  "WEBHOOK",
]);

const CreateSocialPublishSchema = z
  .object({
    versionId: z.string().uuid().optional(),
    accountIds: z.array(z.string().uuid()).max(25).optional(),
    channelGroupId: z.string().uuid().optional(),
    caption: z.string().max(10_000).optional(),
    captionsByPlatform: z
      .record(SocialPlatformEnum, z.string().max(10_000))
      .optional(),
    scheduledAt: z.string().datetime().optional().nullable(),
    staggerMinutes: z.number().int().min(0).max(1440).optional(),
    useNextPreferredSlot: z.boolean().optional(),
    useMetaNativeSchedule: z.boolean().optional(),
    overflowStrategy: z.enum(["SPLIT_PARTS", "TRUNCATE"]).optional(),
    forceRepublish: z.boolean().optional(),
    idempotencyKey: z.string().max(120).optional(),
  })
  .refine(
    (d) =>
      (Array.isArray(d.accountIds) && d.accountIds.length > 0) ||
      Boolean(d.channelGroupId),
    { message: "Cần chọn ít nhất 1 kênh (accountIds) hoặc 1 Nhóm kênh (channelGroupId)" },
  );

const UpdatePublishJobSchema = z.object({
  scheduledAt: z.string().datetime().optional().nullable(),
  caption: z.string().min(1).max(10_000).optional(),
  status: z.enum(["CANCELLED"]).optional(),
});

export interface SocialPublishQueuePayload {
  publishJobId: string;
}

const IMMEDIATE_THRESHOLD_MS = 2 * 60_000;

@Injectable()
export class SocialPublishService {
  private readonly logger = new Logger(SocialPublishService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly publishPackageService: PublishPackageService,
    private readonly accountsService: SocialAccountsService,
    private readonly publisherRegistry: SocialPublisherRegistry,
    @InjectQueue(SOCIAL_PUBLISH_QUEUE_NAME)
    private readonly publishQueue: Queue<SocialPublishQueuePayload>,
  ) {}

  /**
   * Composes final caption for a specific channel by appending its signatureFooter
   * and any missing defaultHashtags.
   */
  composeChannelCaption(
    baseCaption: string,
    account: {
      signatureFooter?: string | null;
      defaultHashtags?: unknown;
    },
    maxLength: number,
  ): string {
    const parts: string[] = [baseCaption.trim()];

    if (account.signatureFooter?.trim()) {
      parts.push(account.signatureFooter.trim());
    }

    const rawTags = Array.isArray(account.defaultHashtags)
      ? (account.defaultHashtags as unknown[])
      : [];
    const currentLower = parts.join("\n").toLowerCase();
    const extraTags = rawTags
      .map((t) => String(t).trim())
      .filter((t) => t.length > 0)
      .map((t) => (t.startsWith("#") ? t : `#${t}`))
      .filter((t) => !currentLower.includes(t.toLowerCase()));

    if (extraTags.length > 0) {
      parts.push(extraTags.join(" "));
    }

    return parts.filter(Boolean).join("\n\n").slice(0, maxLength);
  }

  /**
   * Finds the next available preferred slot ("HH:mm") for a channel that does not
   * collide with any existing SCHEDULED/QUEUED job within +-15 minutes.
   */
  async computeNextPreferredSlot(
    accountId: string,
    preferredSlots: string[],
    now = new Date(),
  ): Promise<Date | null> {
    const validSlots = preferredSlots
      .map((s) => s.trim())
      .filter((s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s))
      .sort();

    if (validSlots.length === 0) return null;

    const existing = await this.prisma.publishJob.findMany({
      where: {
        socialAccountId: accountId,
        status: { in: ["SCHEDULED", "QUEUED"] },
        scheduledAt: { gte: now },
      },
      select: { scheduledAt: true },
    });

    const bookedTimes = existing
      .map((j) => j.scheduledAt?.getTime())
      .filter((t): t is number => typeof t === "number");

    // Search up to 14 days ahead
    for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
      for (const slot of validSlots) {
        const [hh, mm] = slot.split(":").map(Number);
        const candidate = new Date(now);
        candidate.setDate(candidate.getDate() + dayOffset);
        candidate.setHours(hh, mm, 0, 0);

        if (candidate.getTime() <= now.getTime() + 5 * 60_000) {
          continue;
        }

        const collides = bookedTimes.some(
          (bt) => Math.abs(bt - candidate.getTime()) < 15 * 60_000,
        );
        if (!collides) {
          return candidate;
        }
      }
    }

    return null;
  }

  private async enqueueNow(publishJobId: string, suffix?: string) {
    await this.publishQueue.add(
      "publish-social",
      { publishJobId },
      {
        jobId: suffix
          ? `social-publish-${publishJobId}-${suffix}`
          : `social-publish-${publishJobId}`,
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: 50,
        removeOnFail: 100,
      },
    );
  }

  async createPublishJobs(
    comicId: string,
    rawBody: unknown,
    ownerId = DEFAULT_OWNER_ID,
  ) {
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

    // Resolve target accounts strictly scoped to ownerId (IDOR guard)
    let resolvedAccountIds = [...(dto.accountIds ?? [])];
    let groupStaggerMinutes = 0;

    if (dto.channelGroupId) {
      const group = await this.prisma.socialChannelGroup.findFirst({
        where: { id: dto.channelGroupId, ownerId },
        include: {
          accounts: {
            where: { isActive: true },
            select: { id: true },
          },
        },
      });
      if (!group) {
        throw new NotFoundException(
          `Nhóm kênh "${dto.channelGroupId}" không tồn tại hoặc không thuộc quyền sở hữu của bạn.`,
        );
      }
      groupStaggerMinutes = group.staggerMinutes;
      for (const acc of group.accounts) {
        if (!resolvedAccountIds.includes(acc.id)) {
          resolvedAccountIds.push(acc.id);
        }
      }
    }

    if (resolvedAccountIds.length === 0) {
      throw new BadRequestException(
        "Không có kênh nào đang bật trong danh sách hoặc nhóm kênh đã chọn.",
      );
    }

    const accounts = await this.prisma.socialAccount.findMany({
      where: {
        id: { in: resolvedAccountIds },
        ownerId,
        isActive: true,
      },
    });

    if (accounts.length === 0) {
      throw new BadRequestException(
        "Không tìm thấy kênh mạng xã hội nào đang hoạt động thuộc workspace của bạn.",
      );
    }

    // Build slide media list & validate HTTPS only for platforms that require it
    const slides: RenderedSlideMedia[] = pkg.pages.map((page) => ({
      pageNumber: page.pageNumber,
      storageKey: page.storageKey,
      publicUrl: this.storage.getPublicUrl(page.storageKey),
    }));

    const publicImageUrls = slides
      .map((s) => s.publicUrl)
      .filter((u): u is string => Boolean(u && /^https:\/\//i.test(u)));

    const platformsRequiringHttps = accounts
      .map((a) => this.publisherRegistry.get(a.platform as SocialPlatformType))
      .filter((p) => p.requiresPublicHttpsUrl)
      .map((p) => p.platform);

    if (
      platformsRequiringHttps.length > 0 &&
      publicImageUrls.length !== slides.length
    ) {
      const uniquePlatforms = [...new Set(platformsRequiringHttps)].join(", ");
      throw new BadRequestException(
        `${uniquePlatforms} yêu cầu link ảnh HTTPS công khai (cần cấu hình S3_PUBLIC_BASE_URL với Supabase Storage hoặc Cloudflare R2). Các kênh Telegram / Webhook vẫn có thể đăng trực tiếp từ localhost.`,
      );
    }

    // Duplicate publish guard (per owner)
    if (!dto.forceRepublish) {
      const tenMinutesAgo = new Date(Date.now() - 10 * 60_000);
      const existingActive = await this.prisma.publishJob.findFirst({
        where: {
          ownerId,
          comicVersionId: pkg.comicVersionId,
          socialAccountId: { in: accounts.map((a) => a.id) },
          OR: [
            { status: { in: ["SCHEDULED", "QUEUED", "PUBLISHING"] } },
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

    // Daily channel quota guard (maxPostsPerDay)
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayCounts = await this.prisma.publishJob.groupBy({
      by: ["socialAccountId"],
      where: {
        ownerId,
        socialAccountId: { in: accounts.map((a) => a.id) },
        status: { in: ["SCHEDULED", "QUEUED", "PUBLISHING", "PUBLISHED"] },
        createdAt: { gte: startOfToday },
      },
      _count: { _all: true },
    });
    const todayMap = new Map(
      todayCounts.map((c) => [c.socialAccountId, c._count._all]),
    );

    if (!dto.forceRepublish) {
      for (const account of accounts) {
        const used = todayMap.get(account.id) ?? 0;
        if (used >= account.maxPostsPerDay) {
          throw new BadRequestException(
            `Kênh "${account.label || account.displayName}" đã đạt giới hạn ${used}/${account.maxPostsPerDay} bài/ngày. Tăng maxPostsPerDay hoặc bật forceRepublish để vượt giới hạn.`,
          );
        }
      }
    }

    const batchId = randomUUID();
    const effectiveStaggerMinutes =
      dto.staggerMinutes !== undefined
        ? dto.staggerMinutes
        : groupStaggerMinutes;
    const baseScheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    const createdJobs = [];

    for (let idx = 0; idx < accounts.length; idx++) {
      const account = accounts[idx];
      const platform = account.platform as SocialPlatformType;
      const publisher = this.publisherRegistry.get(platform);

      const rawCaption =
        dto.captionsByPlatform?.[platform]?.trim() ||
        dto.caption?.trim() ||
        pkg.caption;
      const finalCaption = this.composeChannelCaption(
        rawCaption,
        account,
        publisher.maxCaptionLength,
      );

      // Determine target schedule time
      let targetScheduledAt: Date | null = null;
      if (dto.useNextPreferredSlot) {
        const slots = Array.isArray(account.preferredSlots)
          ? (account.preferredSlots as string[])
          : [];
        targetScheduledAt = await this.computeNextPreferredSlot(
          account.id,
          slots,
        );
        if (!targetScheduledAt && baseScheduledAt) {
          targetScheduledAt = new Date(baseScheduledAt.getTime());
        }
      } else if (baseScheduledAt) {
        targetScheduledAt = new Date(
          baseScheduledAt.getTime() + idx * effectiveStaggerMinutes * 60_000,
        );
      } else if (effectiveStaggerMinutes > 0 && idx > 0) {
        targetScheduledAt = new Date(
          Date.now() + idx * effectiveStaggerMinutes * 60_000,
        );
      }

      const diffMs = targetScheduledAt
        ? targetScheduledAt.getTime() - Date.now()
        : 0;
      const isFutureScheduled =
        Boolean(targetScheduledAt) && diffMs > IMMEDIATE_THRESHOLD_MS;
      const useMetaNative =
        Boolean(dto.useMetaNativeSchedule) &&
        platform === "FACEBOOK" &&
        isFutureScheduled &&
        diffMs >= 600_000 &&
        diffMs <= 30 * 24 * 3600 * 1000;

      // Pengu DB-First Scheduler: future jobs stay in PostgreSQL (status=SCHEDULED)
      // until PublishScheduleSweeper promotes them to QUEUED at due time.
      const shouldDispatchImmediately = !isFutureScheduled || useMetaNative;

      const jobRecord = await this.prisma.publishJob.create({
        data: {
          ownerId,
          batchId,
          comicId,
          comicVersionId: pkg.comicVersionId,
          socialAccountId: account.id,
          platform: account.platform,
          caption: finalCaption,
          imageUrls: publicImageUrls,
          scheduledAt: targetScheduledAt,
          status: shouldDispatchImmediately ? "QUEUED" : "SCHEDULED",
          metadata: {
            slides,
            overflowStrategy: dto.overflowStrategy ?? "TRUNCATE",
            useMetaNativeSchedule: useMetaNative,
            staggerIndex: idx,
          } as any,
        },
        include: {
          socialAccount: {
            select: {
              id: true,
              platform: true,
              displayName: true,
              label: true,
              externalAccountId: true,
            },
          },
        },
      });

      if (shouldDispatchImmediately) {
        await this.enqueueNow(jobRecord.id);
      }

      createdJobs.push(jobRecord);
    }

    return {
      batchId,
      comicId,
      comicVersionId: pkg.comicVersionId,
      queuedCount: createdJobs.length,
      jobs: createdJobs,
    };
  }

  /**
   * Called every 60s by PublishScheduleSweeper to promote due DB-scheduled jobs
   * into BullMQ without holding long-lived delayed jobs in Redis.
   */
  async sweepDueScheduledJobs(): Promise<number> {
    const now = new Date();
    const dueJobs = await this.prisma.publishJob.findMany({
      where: {
        status: "SCHEDULED",
        scheduledAt: { lte: now },
      },
      orderBy: { scheduledAt: "asc" },
      take: 20,
      select: { id: true, metadata: true },
    });

    let promoted = 0;
    for (const job of dueJobs) {
      const meta = (job.metadata as Record<string, unknown> | null) ?? {};
      if (meta.nativeScheduled === true) {
        continue;
      }

      const claimed = await this.prisma.publishJob.updateMany({
        where: { id: job.id, status: "SCHEDULED" },
        data: { status: "QUEUED" },
      });

      if (claimed.count === 1) {
        await this.enqueueNow(job.id, `sweep-${Date.now()}`);
        promoted++;
      }
    }

    if (promoted > 0) {
      this.logger.log(`PublishScheduleSweeper promoted ${promoted} due job(s).`);
    }
    return promoted;
  }

  async executePublishJob(publishJobId: string) {
    const job = await this.prisma.publishJob.findUnique({
      where: { id: publishJobId },
    });
    if (!job) {
      throw new NotFoundException(`PublishJob "${publishJobId}" not found`);
    }

    if (job.status === "CANCELLED" || job.status === "PUBLISHED") {
      this.logger.log(
        `Skipping PublishJob ${publishJobId} because status is ${job.status}`,
      );
      return job;
    }

    const platform = job.platform as SocialPlatformType;
    if (!this.publisherRegistry.has(platform)) {
      throw new Error(
        `Nền tảng ${job.platform} chưa được hỗ trợ đăng tự động ở phiên bản hiện tại.`,
      );
    }

    const publisher = this.publisherRegistry.get(platform);

    await this.prisma.publishJob.update({
      where: { id: publishJobId },
      data: { status: "PUBLISHING", error: null },
    });

    try {
      const account = await this.accountsService.getDecryptedAccount(
        job.socialAccountId,
        job.ownerId,
      );
      const imageUrls = Array.isArray(job.imageUrls)
        ? (job.imageUrls as string[])
        : [];
      const jobMeta = (job.metadata as Record<string, unknown> | null) ?? {};
      const slides = Array.isArray(jobMeta.slides)
        ? (jobMeta.slides as RenderedSlideMedia[])
        : undefined;

      const result = await publisher.publish({
        externalAccountId: account.externalAccountId,
        accessToken: account.accessToken,
        caption: job.caption,
        slides,
        imageUrls,
        scheduledAt: job.scheduledAt,
        useNativeSchedule: jobMeta.useMetaNativeSchedule === true,
        overflowStrategy:
          jobMeta.overflowStrategy === "SPLIT_PARTS"
            ? "SPLIT_PARTS"
            : "TRUNCATE",
        metadata: (account.metadata as Record<string, unknown> | null) ?? {},
      });

      const updated = await this.prisma.publishJob.update({
        where: { id: publishJobId },
        data: {
          status: result.nativeScheduled ? "SCHEDULED" : "PUBLISHED",
          remotePostId: result.remotePostId,
          remoteUrl: result.remoteUrl,
          publishedAt: result.nativeScheduled ? null : new Date(),
          metadata: {
            ...jobMeta,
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

  async listComicPublishJobs(comicId: string, ownerId = DEFAULT_OWNER_ID) {
    return this.prisma.publishJob.findMany({
      where: { comicId, ownerId },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        socialAccount: {
          select: {
            id: true,
            platform: true,
            displayName: true,
            label: true,
            externalAccountId: true,
          },
        },
      },
    });
  }

  async listAllPublishJobs(
    ownerId = DEFAULT_OWNER_ID,
    filters?: {
      status?: string;
      platform?: SocialPlatformType;
      socialAccountId?: string;
      comicId?: string;
      limit?: number;
    },
  ) {
    const where: Record<string, unknown> = { ownerId };
    if (filters?.status && filters.status !== "ALL") {
      where.status = filters.status;
    }
    if (filters?.platform) {
      where.platform = filters.platform;
    }
    if (filters?.socialAccountId) {
      where.socialAccountId = filters.socialAccountId;
    }
    if (filters?.comicId) {
      where.comicId = filters.comicId;
    }

    const take = Math.min(Math.max(filters?.limit ?? 50, 1), 200);

    return this.prisma.publishJob.findMany({
      where: where as any,
      orderBy: [{ createdAt: "desc" }],
      take,
      include: {
        comic: {
          select: { id: true, title: true },
        },
        socialAccount: {
          select: {
            id: true,
            platform: true,
            displayName: true,
            label: true,
            externalAccountId: true,
          },
        },
      },
    });
  }

  async updatePublishJob(
    jobId: string,
    rawBody: unknown,
    ownerId = DEFAULT_OWNER_ID,
  ) {
    const parsed = UpdatePublishJobSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Dữ liệu cập nhật lịch đăng không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const job = await this.prisma.publishJob.findFirst({
      where: { id: jobId, ownerId },
    });
    if (!job) {
      throw new NotFoundException(`PublishJob "${jobId}" not found`);
    }

    if (job.status === "PUBLISHED" || job.status === "PUBLISHING") {
      throw new BadRequestException(
        `Không thể chỉnh sửa lệnh đăng đang ở trạng thái ${job.status}.`,
      );
    }

    const dto = parsed.data;
    const jobMeta = (job.metadata as Record<string, unknown> | null) ?? {};

    if (dto.status === "CANCELLED") {
      if (jobMeta.nativeScheduled === true && job.remotePostId) {
        const publisher = this.publisherRegistry.get(
          job.platform as SocialPlatformType,
        );
        if (publisher.cancelRemoteSchedule) {
          const account = await this.accountsService.getDecryptedAccount(
            job.socialAccountId,
            ownerId,
          );
          await publisher.cancelRemoteSchedule({
            remotePostId: job.remotePostId,
            accessToken: account.accessToken,
          });
        }
      }

      return this.prisma.publishJob.update({
        where: { id: jobId },
        data: { status: "CANCELLED" },
      });
    }

    const nextScheduledAt =
      dto.scheduledAt !== undefined
        ? dto.scheduledAt
          ? new Date(dto.scheduledAt)
          : null
        : job.scheduledAt;

    return this.prisma.publishJob.update({
      where: { id: jobId },
      data: {
        ...(dto.caption !== undefined ? { caption: dto.caption } : {}),
        ...(dto.scheduledAt !== undefined
          ? { scheduledAt: nextScheduledAt }
          : {}),
      },
    });
  }

  async retryPublishJob(jobId: string, ownerId = DEFAULT_OWNER_ID) {
    const job = await this.prisma.publishJob.findFirst({
      where: { id: jobId, ownerId },
    });
    if (!job) {
      throw new NotFoundException(`PublishJob "${jobId}" not found`);
    }

    await this.prisma.publishJob.update({
      where: { id: jobId },
      data: {
        status: "QUEUED",
        error: null,
        retryCount: { increment: 1 },
      },
    });

    await this.enqueueNow(job.id, `retry-${Date.now()}`);

    return { publishJobId: job.id, status: "QUEUED" };
  }
}
