import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { PrismaService } from "../../database/prisma.service.js";
import type { SocialPlatformType } from "./providers/social-publisher.interface.js";
import { SocialPublisherRegistry } from "./providers/social-publisher.registry.js";
import {
  DEFAULT_OWNER_ID,
  SYSTEM_OWNER_ID,
} from "./social-publish.constants.js";
import { decryptToken, encryptToken } from "./token-crypto.util.js";

const META_GRAPH_BASE = "https://graph.facebook.com/v21.0";
const META_OAUTH_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "instagram_basic",
  "instagram_content_publish",
];
const OAUTH_STATE_TTL_MS = 10 * 60_000;

const SocialPlatformEnum = z.enum([
  "FACEBOOK",
  "INSTAGRAM",
  "TIKTOK",
  "TELEGRAM",
  "WEBHOOK",
]);

const TimeSlotRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const ManualConnectSchema = z.object({
  platform: SocialPlatformEnum,
  displayName: z.string().min(1).max(255),
  label: z.string().max(120).optional().nullable(),
  externalAccountId: z.string().min(1).max(128),
  accessToken: z.string().min(4),
  parentExternalId: z.string().max(128).optional().nullable(),
  channelGroupId: z.string().uuid().optional().nullable(),
  brandKitId: z.string().uuid().optional().nullable(),
  signatureFooter: z.string().max(1000).optional().nullable(),
  defaultHashtags: z.array(z.string().min(1).max(60)).max(30).optional(),
  preferredSlots: z.array(z.string().regex(TimeSlotRegex)).max(12).optional(),
  timezone: z.string().min(2).max(60).optional(),
  maxPostsPerDay: z.number().int().min(1).max(50).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const UpdateAccountSchema = z.object({
  displayName: z.string().min(1).max(255).optional(),
  label: z.string().max(120).optional().nullable(),
  accessToken: z.string().min(4).optional(),
  channelGroupId: z.string().uuid().optional().nullable(),
  brandKitId: z.string().uuid().optional().nullable(),
  signatureFooter: z.string().max(1000).optional().nullable(),
  defaultHashtags: z.array(z.string().min(1).max(60)).max(30).optional(),
  preferredSlots: z.array(z.string().regex(TimeSlotRegex)).max(12).optional(),
  timezone: z.string().min(2).max(60).optional(),
  maxPostsPerDay: z.number().int().min(1).max(50).optional(),
  isActive: z.boolean().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const CreateGroupSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(300).optional().nullable(),
  brandKitId: z.string().uuid().optional().nullable(),
  staggerMinutes: z.number().int().min(0).max(1440).optional(),
  isDefault: z.boolean().optional(),
});

const UpdateGroupSchema = CreateGroupSchema.partial();

const UpsertProviderAppSchema = z.object({
  platform: SocialPlatformEnum,
  appId: z.string().min(1).max(150),
  appSecret: z.string().min(4).max(500).optional(),
  redirectUri: z.string().url().optional().nullable(),
  scopes: z.array(z.string().min(1).max(80)).max(30).optional(),
  isEnabled: z.boolean().optional(),
  scopeOwner: z.enum(["system", "owner"]).optional(),
});

const ACCOUNT_SAFE_SELECT = {
  id: true,
  ownerId: true,
  platform: true,
  displayName: true,
  label: true,
  externalAccountId: true,
  parentExternalId: true,
  avatarUrl: true,
  tokenExpiresAt: true,
  scopes: true,
  channelGroupId: true,
  brandKitId: true,
  signatureFooter: true,
  defaultHashtags: true,
  preferredSlots: true,
  timezone: true,
  maxPostsPerDay: true,
  healthStatus: true,
  lastHealthCheckedAt: true,
  lastHealthError: true,
  metadata: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  channelGroup: {
    select: {
      id: true,
      name: true,
      staggerMinutes: true,
    },
  },
} as const;

@Injectable()
export class SocialAccountsService {
  private readonly logger = new Logger(SocialAccountsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly publisherRegistry: SocialPublisherRegistry,
  ) {}

  private getStateSigningSecret(): string {
    return (
      (process.env.SOCIAL_TOKEN_SECRET ?? "").trim() ||
      "pengu-oauth-state-secret-change-in-prod"
    );
  }

  private getFrontendUrl(): string {
    return (process.env.FRONTEND_PUBLIC_URL ?? "http://localhost:3000")
      .trim()
      .replace(/\/+$/, "");
  }

  private getDefaultMetaRedirectUri(): string {
    return (
      process.env.META_OAUTH_REDIRECT_URI ??
      "http://localhost:4000/api/v1/social/auth/meta/callback"
    ).trim();
  }

  async resolveMetaConfig(ownerId = DEFAULT_OWNER_ID) {
    // 1. Check owner-specific DB app, then system DB app, then .env
    const dbApps = await this.prisma.socialProviderApp.findMany({
      where: {
        platform: "FACEBOOK",
        isEnabled: true,
        ownerId: { in: [ownerId, SYSTEM_OWNER_ID] },
      },
    });

    const ownerApp = dbApps.find((a) => a.ownerId === ownerId);
    const systemApp = dbApps.find((a) => a.ownerId === SYSTEM_OWNER_ID);
    const selectedDbApp = ownerApp ?? systemApp;

    if (selectedDbApp) {
      const scopes = Array.isArray(selectedDbApp.scopes) &&
        selectedDbApp.scopes.length > 0
        ? (selectedDbApp.scopes as string[])
        : META_OAUTH_SCOPES;
      return {
        appId: selectedDbApp.appId,
        appSecret: decryptToken(selectedDbApp.appSecretEncrypted),
        redirectUri:
          selectedDbApp.redirectUri?.trim() || this.getDefaultMetaRedirectUri(),
        frontendUrl: this.getFrontendUrl(),
        scopes,
        configured: true,
        source: ownerApp ? ("DB_OWNER" as const) : ("DB_SYSTEM" as const),
      };
    }

    const appId = (process.env.META_APP_ID ?? "").trim();
    const appSecret = (process.env.META_APP_SECRET ?? "").trim();

    return {
      appId,
      appSecret,
      redirectUri: this.getDefaultMetaRedirectUri(),
      frontendUrl: this.getFrontendUrl(),
      scopes: META_OAUTH_SCOPES,
      configured: Boolean(appId && appSecret),
      source: Boolean(appId && appSecret) ? ("ENV" as const) : ("NONE" as const),
    };
  }

  signState(ownerId = DEFAULT_OWNER_ID): string {
    const payload = Buffer.from(
      JSON.stringify({
        nonce: randomBytes(12).toString("hex"),
        ownerId,
        exp: Date.now() + OAUTH_STATE_TTL_MS,
      }),
      "utf8",
    ).toString("base64url");
    const sig = createHmac("sha256", this.getStateSigningSecret())
      .update(payload)
      .digest("base64url");
    return `${payload}.${sig}`;
  }

  verifyState(state: string): { ownerId: string } | null {
    const parts = state.split(".");
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    if (!payload || !sig) return null;

    const expectedSig = createHmac("sha256", this.getStateSigningSecret())
      .update(payload)
      .digest("base64url");

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (
      sigBuf.length !== expectedBuf.length ||
      !timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }

    try {
      const decoded = JSON.parse(
        Buffer.from(payload, "base64url").toString("utf8"),
      ) as { ownerId?: string; exp?: number };
      if (typeof decoded.exp !== "number" || decoded.exp < Date.now()) {
        return null;
      }
      return { ownerId: decoded.ownerId || DEFAULT_OWNER_ID };
    } catch {
      return null;
    }
  }

  async getAuthStatus(ownerId = DEFAULT_OWNER_ID) {
    const meta = await this.resolveMetaConfig(ownerId);
    return {
      meta: {
        configured: meta.configured,
        source: meta.source,
        appId: meta.configured ? meta.appId : null,
        redirectUri: meta.redirectUri,
        scopes: meta.scopes,
      },
      capabilities: this.publisherRegistry.listCapabilities(),
    };
  }

  async buildMetaAuthUrl(ownerId = DEFAULT_OWNER_ID) {
    const meta = await this.resolveMetaConfig(ownerId);
    if (!meta.configured) {
      throw new BadRequestException(
        "Chưa cấu hình Meta OAuth App. Hãy nhập META_APP_ID và META_APP_SECRET trong mục Cấu hình App OAuth (DB) hoặc .env.",
      );
    }

    const state = this.signState(ownerId);
    const params = new URLSearchParams({
      client_id: meta.appId,
      redirect_uri: meta.redirectUri,
      state,
      scope: meta.scopes.join(","),
      response_type: "code",
    });

    return {
      url: `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`,
      redirectUri: meta.redirectUri,
    };
  }

  async handleMetaCallback(params: {
    code?: string;
    state?: string;
    error?: string;
    errorDescription?: string;
  }): Promise<{ redirectUrl: string }> {
    const baseRedirect = `${this.getFrontendUrl()}/settings?tab=social`;

    if (params.error) {
      return {
        redirectUrl: `${baseRedirect}&socialError=${encodeURIComponent(params.errorDescription || params.error)}`,
      };
    }

    const verified = params.state ? this.verifyState(params.state) : null;
    if (!params.code || !verified) {
      return {
        redirectUrl: `${baseRedirect}&socialError=${encodeURIComponent("OAuth state không hợp lệ hoặc đã hết hạn (quá 10 phút)")}`,
      };
    }

    const ownerId = verified.ownerId;
    const meta = await this.resolveMetaConfig(ownerId);

    if (!meta.configured) {
      return {
        redirectUrl: `${baseRedirect}&socialError=${encodeURIComponent("Thiếu cấu hình Meta OAuth App trên server")}`,
      };
    }

    try {
      const tokenParams = new URLSearchParams({
        client_id: meta.appId,
        client_secret: meta.appSecret,
        redirect_uri: meta.redirectUri,
        code: params.code,
      });
      const shortRes = await fetch(
        `${META_GRAPH_BASE}/oauth/access_token?${tokenParams.toString()}`,
        { signal: AbortSignal.timeout(20_000) },
      );
      const shortBody = (await shortRes.json()) as Record<string, any>;
      if (!shortRes.ok || !shortBody.access_token) {
        throw new Error(
          shortBody?.error?.message ?? "Không đổi được Meta access token",
        );
      }

      const longParams = new URLSearchParams({
        grant_type: "fb_exchange_token",
        client_id: meta.appId,
        client_secret: meta.appSecret,
        fb_exchange_token: String(shortBody.access_token),
      });
      const longRes = await fetch(
        `${META_GRAPH_BASE}/oauth/access_token?${longParams.toString()}`,
        { signal: AbortSignal.timeout(20_000) },
      );
      const longBody = (await longRes.json().catch(() => ({}))) as Record<
        string,
        any
      >;
      const userAccessToken = String(
        longBody.access_token || shortBody.access_token,
      );
      const expiresInSec = Number(longBody.expires_in || 5184000);
      const expiresAt = new Date(Date.now() + expiresInSec * 1000);

      const pagesUrl = `${META_GRAPH_BASE}/me/accounts?fields=id,name,access_token,picture{url},instagram_business_account{id,username,name,profile_picture_url}&access_token=${encodeURIComponent(userAccessToken)}`;
      const pagesRes = await fetch(pagesUrl, {
        signal: AbortSignal.timeout(20_000),
      });
      const pagesBody = (await pagesRes.json()) as Record<string, any>;
      if (!pagesRes.ok) {
        throw new Error(
          pagesBody?.error?.message ?? "Không lấy được danh sách Facebook Page",
        );
      }

      const pages: Array<Record<string, any>> = Array.isArray(pagesBody.data)
        ? pagesBody.data
        : [];
      let connectedCount = 0;

      for (const page of pages) {
        if (!page.id || !page.access_token) continue;
        const pageId = String(page.id);
        const pageToken = String(page.access_token);
        const pageName = String(page.name || `Facebook Page ${pageId}`);
        const pageAvatar =
          typeof page.picture?.data?.url === "string"
            ? page.picture.data.url
            : null;

        await this.prisma.socialAccount.upsert({
          where: {
            ownerId_platform_externalAccountId: {
              ownerId,
              platform: "FACEBOOK",
              externalAccountId: pageId,
            },
          },
          create: {
            ownerId,
            platform: "FACEBOOK",
            displayName: pageName,
            externalAccountId: pageId,
            avatarUrl: pageAvatar,
            accessTokenEncrypted: encryptToken(pageToken),
            tokenExpiresAt: null,
            scopes: meta.scopes,
            healthStatus: "HEALTHY",
            lastHealthCheckedAt: new Date(),
            lastHealthError: null,
            isActive: true,
          },
          update: {
            displayName: pageName,
            avatarUrl: pageAvatar,
            accessTokenEncrypted: encryptToken(pageToken),
            scopes: meta.scopes,
            healthStatus: "HEALTHY",
            lastHealthCheckedAt: new Date(),
            lastHealthError: null,
            isActive: true,
          },
        });
        connectedCount++;

        const ig = page.instagram_business_account;
        if (ig?.id) {
          const igId = String(ig.id);
          const igName = String(
            ig.username ? `@${ig.username}` : ig.name || `Instagram ${igId}`,
          );
          const igAvatar =
            typeof ig.profile_picture_url === "string"
              ? ig.profile_picture_url
              : null;

          await this.prisma.socialAccount.upsert({
            where: {
              ownerId_platform_externalAccountId: {
                ownerId,
                platform: "INSTAGRAM",
                externalAccountId: igId,
              },
            },
            create: {
              ownerId,
              platform: "INSTAGRAM",
              displayName: igName,
              externalAccountId: igId,
              parentExternalId: pageId,
              avatarUrl: igAvatar,
              accessTokenEncrypted: encryptToken(pageToken),
              tokenExpiresAt: expiresAt,
              scopes: meta.scopes,
              healthStatus: "HEALTHY",
              lastHealthCheckedAt: new Date(),
              lastHealthError: null,
              metadata: { linkedPageName: pageName },
              isActive: true,
            },
            update: {
              displayName: igName,
              parentExternalId: pageId,
              avatarUrl: igAvatar,
              accessTokenEncrypted: encryptToken(pageToken),
              tokenExpiresAt: expiresAt,
              scopes: meta.scopes,
              healthStatus: "HEALTHY",
              lastHealthCheckedAt: new Date(),
              lastHealthError: null,
              metadata: { linkedPageName: pageName },
              isActive: true,
            },
          });
          connectedCount++;
        }
      }

      this.logger.log(
        `Connected ${connectedCount} Meta social account(s) for owner="${ownerId}".`,
      );
      return {
        redirectUrl: `${baseRedirect}&connected=ok&count=${connectedCount}`,
      };
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : "Meta OAuth callback failed";
      this.logger.error(`Meta OAuth error: ${msg}`);
      return {
        redirectUrl: `${baseRedirect}&socialError=${encodeURIComponent(msg)}`,
      };
    }
  }

  private async verifyGroupOwnership(
    channelGroupId: string | null | undefined,
    ownerId: string,
  ) {
    if (!channelGroupId) return;
    const group = await this.prisma.socialChannelGroup.findFirst({
      where: { id: channelGroupId, ownerId },
      select: { id: true },
    });
    if (!group) {
      throw new NotFoundException(
        `Nhóm kênh "${channelGroupId}" không tồn tại hoặc không thuộc quyền sở hữu của bạn.`,
      );
    }
  }

  async connectManualAccount(rawBody: unknown, ownerId = DEFAULT_OWNER_ID) {
    const parsed = ManualConnectSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Dữ liệu kết nối kênh không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    await this.verifyGroupOwnership(dto.channelGroupId, ownerId);

    const normalizedExternalId = dto.externalAccountId.trim();
    const metadata: Record<string, unknown> = {
      connectionMode: "manual",
      ...(dto.metadata ?? {}),
    };
    if (
      dto.platform === "WEBHOOK" &&
      !metadata.webhookUrl &&
      /^https?:\/\//i.test(normalizedExternalId)
    ) {
      metadata.webhookUrl = normalizedExternalId;
    }

    const account = await this.prisma.socialAccount.upsert({
      where: {
        ownerId_platform_externalAccountId: {
          ownerId,
          platform: dto.platform,
          externalAccountId: normalizedExternalId,
        },
      },
      create: {
        ownerId,
        platform: dto.platform,
        displayName: dto.displayName.trim(),
        label: dto.label?.trim() || null,
        externalAccountId: normalizedExternalId,
        parentExternalId: dto.parentExternalId?.trim() || null,
        accessTokenEncrypted: encryptToken(dto.accessToken.trim()),
        scopes: ["manual"],
        channelGroupId: dto.channelGroupId ?? null,
        brandKitId: dto.brandKitId ?? null,
        signatureFooter: dto.signatureFooter?.trim() || null,
        defaultHashtags: dto.defaultHashtags ?? [],
        preferredSlots: dto.preferredSlots ?? [],
        timezone: dto.timezone ?? "Asia/Ho_Chi_Minh",
        maxPostsPerDay: dto.maxPostsPerDay ?? 5,
        healthStatus: "HEALTHY",
        metadata: metadata as any,
        isActive: true,
      },
      update: {
        displayName: dto.displayName.trim(),
        label: dto.label !== undefined ? dto.label?.trim() || null : undefined,
        parentExternalId: dto.parentExternalId?.trim() || null,
        accessTokenEncrypted: encryptToken(dto.accessToken.trim()),
        channelGroupId:
          dto.channelGroupId !== undefined ? dto.channelGroupId : undefined,
        brandKitId: dto.brandKitId !== undefined ? dto.brandKitId : undefined,
        signatureFooter:
          dto.signatureFooter !== undefined
            ? dto.signatureFooter?.trim() || null
            : undefined,
        defaultHashtags: dto.defaultHashtags ?? undefined,
        preferredSlots: dto.preferredSlots ?? undefined,
        timezone: dto.timezone ?? undefined,
        maxPostsPerDay: dto.maxPostsPerDay ?? undefined,
        metadata: metadata as any,
        isActive: true,
      },
      select: ACCOUNT_SAFE_SELECT,
    });

    return { ...account, postsToday: 0 };
  }

  async listAccounts(
    ownerId = DEFAULT_OWNER_ID,
    filters?: {
      platform?: SocialPlatformType;
      channelGroupId?: string;
      includeInactive?: boolean;
    },
  ) {
    const where: Record<string, unknown> = { ownerId };
    if (!filters?.includeInactive) {
      where.isActive = true;
    }
    if (filters?.platform) {
      where.platform = filters.platform;
    }
    if (filters?.channelGroupId) {
      where.channelGroupId = filters.channelGroupId;
    }

    const accounts = await this.prisma.socialAccount.findMany({
      where: where as any,
      orderBy: [{ isActive: "desc" }, { platform: "asc" }, { createdAt: "desc" }],
      select: ACCOUNT_SAFE_SELECT,
    });

    if (accounts.length === 0) return [];

    // Count today's active/published jobs per account (last 24h / start of UTC day)
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const counts = await this.prisma.publishJob.groupBy({
      by: ["socialAccountId"],
      where: {
        ownerId,
        socialAccountId: { in: accounts.map((a) => a.id) },
        status: { in: ["SCHEDULED", "QUEUED", "PUBLISHING", "PUBLISHED"] },
        createdAt: { gte: startOfToday },
      },
      _count: { _all: true },
    });

    const countMap = new Map(
      counts.map((c) => [c.socialAccountId, c._count._all]),
    );

    const now = Date.now();
    return accounts.map((acc) => {
      let computedHealth = acc.healthStatus;
      if (acc.tokenExpiresAt) {
        const msLeft = acc.tokenExpiresAt.getTime() - now;
        if (msLeft <= 0) {
          computedHealth = "EXPIRED";
        } else if (msLeft <= 7 * 24 * 3600 * 1000 && computedHealth === "HEALTHY") {
          computedHealth = "EXPIRING_SOON";
        }
      }
      return {
        ...acc,
        healthStatus: computedHealth,
        postsToday: countMap.get(acc.id) ?? 0,
      };
    });
  }

  async updateAccount(
    id: string,
    rawBody: unknown,
    ownerId = DEFAULT_OWNER_ID,
  ) {
    const parsed = UpdateAccountSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Dữ liệu cập nhật kênh không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const existing = await this.prisma.socialAccount.findFirst({
      where: { id, ownerId },
    });
    if (!existing) {
      throw new NotFoundException(`SocialAccount "${id}" not found`);
    }

    const dto = parsed.data;
    if (dto.channelGroupId) {
      await this.verifyGroupOwnership(dto.channelGroupId, ownerId);
    }

    const mergedMetadata =
      dto.metadata !== undefined
        ? {
            ...((existing.metadata as Record<string, unknown> | null) ?? {}),
            ...dto.metadata,
          }
        : undefined;

    return this.prisma.socialAccount.update({
      where: { id },
      data: {
        ...(dto.displayName !== undefined
          ? { displayName: dto.displayName.trim() }
          : {}),
        ...(dto.label !== undefined ? { label: dto.label?.trim() || null } : {}),
        ...(dto.accessToken
          ? {
              accessTokenEncrypted: encryptToken(dto.accessToken.trim()),
              healthStatus: "HEALTHY",
              lastHealthError: null,
            }
          : {}),
        ...(dto.channelGroupId !== undefined
          ? { channelGroupId: dto.channelGroupId }
          : {}),
        ...(dto.brandKitId !== undefined ? { brandKitId: dto.brandKitId } : {}),
        ...(dto.signatureFooter !== undefined
          ? { signatureFooter: dto.signatureFooter?.trim() || null }
          : {}),
        ...(dto.defaultHashtags !== undefined
          ? { defaultHashtags: dto.defaultHashtags }
          : {}),
        ...(dto.preferredSlots !== undefined
          ? { preferredSlots: dto.preferredSlots }
          : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
        ...(dto.maxPostsPerDay !== undefined
          ? { maxPostsPerDay: dto.maxPostsPerDay }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(mergedMetadata !== undefined
          ? { metadata: mergedMetadata as any }
          : {}),
      },
      select: ACCOUNT_SAFE_SELECT,
    });
  }

  async testAccountConnection(id: string, ownerId = DEFAULT_OWNER_ID) {
    const account = await this.prisma.socialAccount.findFirst({
      where: { id, ownerId },
    });
    if (!account) {
      throw new NotFoundException(`SocialAccount "${id}" not found`);
    }

    const publisher = this.publisherRegistry.get(
      account.platform as SocialPlatformType,
    );
    const accessToken = decryptToken(account.accessTokenEncrypted);

    const result = await publisher.testConnection({
      externalAccountId: account.externalAccountId,
      accessToken,
      metadata: (account.metadata as Record<string, unknown> | null) ?? {},
    });

    const nextHealth = result.ok ? "HEALTHY" : "ERROR";
    const updated = await this.prisma.socialAccount.update({
      where: { id },
      data: {
        healthStatus: nextHealth,
        lastHealthCheckedAt: new Date(),
        lastHealthError: result.ok ? null : (result.error ?? "Connection failed"),
        ...(result.displayName && !account.label
          ? { displayName: result.displayName }
          : {}),
      },
      select: ACCOUNT_SAFE_SELECT,
    });

    return {
      ok: result.ok,
      error: result.error ?? null,
      healthStatus: nextHealth,
      account: updated,
    };
  }

  async deleteAccount(id: string, ownerId = DEFAULT_OWNER_ID) {
    const existing = await this.prisma.socialAccount.findFirst({
      where: { id, ownerId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`SocialAccount "${id}" not found`);
    }
    await this.prisma.socialAccount.delete({ where: { id } });
    return { deletedId: id };
  }

  async getDecryptedAccount(id: string, ownerId?: string) {
    const account = await this.prisma.socialAccount.findFirst({
      where: { id, ...(ownerId ? { ownerId } : {}) },
    });
    if (!account || !account.isActive) {
      throw new NotFoundException(
        `SocialAccount "${id}" not found or inactive`,
      );
    }
    return {
      ...account,
      accessToken: decryptToken(account.accessTokenEncrypted),
    };
  }

  // ── Channel Groups ──────────────────────────────────────────────

  async listGroups(ownerId = DEFAULT_OWNER_ID) {
    return this.prisma.socialChannelGroup.findMany({
      where: { ownerId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      include: {
        accounts: {
          where: { isActive: true },
          select: {
            id: true,
            platform: true,
            displayName: true,
            label: true,
            healthStatus: true,
          },
        },
      },
    });
  }

  async createGroup(rawBody: unknown, ownerId = DEFAULT_OWNER_ID) {
    const parsed = CreateGroupSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Dữ liệu nhóm kênh không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    if (dto.isDefault) {
      await this.prisma.socialChannelGroup.updateMany({
        where: { ownerId, isDefault: true },
        data: { isDefault: false },
      });
    }

    return this.prisma.socialChannelGroup.create({
      data: {
        ownerId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        brandKitId: dto.brandKitId ?? null,
        staggerMinutes: dto.staggerMinutes ?? 0,
        isDefault: dto.isDefault ?? false,
      },
      include: { accounts: { select: { id: true, platform: true, displayName: true } } },
    });
  }

  async updateGroup(id: string, rawBody: unknown, ownerId = DEFAULT_OWNER_ID) {
    const parsed = UpdateGroupSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Dữ liệu cập nhật nhóm kênh không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const existing = await this.prisma.socialChannelGroup.findFirst({
      where: { id, ownerId },
    });
    if (!existing) {
      throw new NotFoundException(`SocialChannelGroup "${id}" not found`);
    }

    const dto = parsed.data;
    if (dto.isDefault) {
      await this.prisma.socialChannelGroup.updateMany({
        where: { ownerId, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }

    return this.prisma.socialChannelGroup.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.brandKitId !== undefined ? { brandKitId: dto.brandKitId } : {}),
        ...(dto.staggerMinutes !== undefined
          ? { staggerMinutes: dto.staggerMinutes }
          : {}),
        ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
      },
      include: { accounts: { select: { id: true, platform: true, displayName: true } } },
    });
  }

  async deleteGroup(id: string, ownerId = DEFAULT_OWNER_ID) {
    const existing = await this.prisma.socialChannelGroup.findFirst({
      where: { id, ownerId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`SocialChannelGroup "${id}" not found`);
    }
    await this.prisma.socialChannelGroup.delete({ where: { id } });
    return { deletedId: id };
  }

  // ── Provider OAuth Apps (DB-backed) ─────────────────────────────

  async listProviderApps(ownerId = DEFAULT_OWNER_ID) {
    const apps = await this.prisma.socialProviderApp.findMany({
      where: { ownerId: { in: [ownerId, SYSTEM_OWNER_ID] } },
      orderBy: [{ platform: "asc" }, { ownerId: "asc" }],
      select: {
        id: true,
        ownerId: true,
        platform: true,
        appId: true,
        redirectUri: true,
        scopes: true,
        isEnabled: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return apps.map((a) => ({
      ...a,
      hasSecret: true,
      scopeOwner: a.ownerId === SYSTEM_OWNER_ID ? "system" : "owner",
    }));
  }

  async upsertProviderApp(rawBody: unknown, ownerId = DEFAULT_OWNER_ID) {
    const parsed = UpsertProviderAppSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Cấu hình OAuth App không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    const targetOwnerId =
      dto.scopeOwner === "owner" ? ownerId : SYSTEM_OWNER_ID;

    const existing = await this.prisma.socialProviderApp.findUnique({
      where: {
        ownerId_platform: {
          ownerId: targetOwnerId,
          platform: dto.platform,
        },
      },
    });

    if (!existing && !dto.appSecret) {
      throw new BadRequestException(
        "Cần nhập App Secret khi tạo mới cấu hình OAuth App.",
      );
    }

    const app = await this.prisma.socialProviderApp.upsert({
      where: {
        ownerId_platform: {
          ownerId: targetOwnerId,
          platform: dto.platform,
        },
      },
      create: {
        ownerId: targetOwnerId,
        platform: dto.platform,
        appId: dto.appId.trim(),
        appSecretEncrypted: encryptToken(dto.appSecret!.trim()),
        redirectUri: dto.redirectUri?.trim() || null,
        scopes: dto.scopes ?? META_OAUTH_SCOPES,
        isEnabled: dto.isEnabled ?? true,
      },
      update: {
        appId: dto.appId.trim(),
        ...(dto.appSecret
          ? { appSecretEncrypted: encryptToken(dto.appSecret.trim()) }
          : {}),
        ...(dto.redirectUri !== undefined
          ? { redirectUri: dto.redirectUri?.trim() || null }
          : {}),
        ...(dto.scopes !== undefined ? { scopes: dto.scopes } : {}),
        ...(dto.isEnabled !== undefined ? { isEnabled: dto.isEnabled } : {}),
      },
      select: {
        id: true,
        ownerId: true,
        platform: true,
        appId: true,
        redirectUri: true,
        scopes: true,
        isEnabled: true,
        updatedAt: true,
      },
    });

    return {
      ...app,
      hasSecret: true,
      scopeOwner: app.ownerId === SYSTEM_OWNER_ID ? "system" : "owner",
    };
  }

  async deleteProviderApp(
    platform: SocialPlatformType,
    ownerId = DEFAULT_OWNER_ID,
    scopeOwner: "system" | "owner" = "system",
  ) {
    const targetOwnerId = scopeOwner === "owner" ? ownerId : SYSTEM_OWNER_ID;
    const existing = await this.prisma.socialProviderApp.findUnique({
      where: {
        ownerId_platform: {
          ownerId: targetOwnerId,
          platform,
        },
      },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`ProviderApp "${platform}" not found`);
    }
    await this.prisma.socialProviderApp.delete({ where: { id: existing.id } });
    return { deletedId: existing.id, platform };
  }
}
