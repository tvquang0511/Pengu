import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import { PrismaService } from "../../database/prisma.service.js";
import { decryptToken, encryptToken } from "./token-crypto.util.js";

const META_GRAPH_BASE = "https://graph.facebook.com/v21.0";
const META_OAUTH_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "instagram_basic",
  "instagram_content_publish",
];

const ManualConnectSchema = z.object({
  platform: z.enum(["FACEBOOK", "INSTAGRAM"]),
  displayName: z.string().min(1).max(255),
  externalAccountId: z.string().min(1).max(128),
  accessToken: z.string().min(10),
  parentExternalId: z.string().max(128).optional(),
});

@Injectable()
export class SocialAccountsService {
  private readonly logger = new Logger(SocialAccountsService.name);

  constructor(private readonly prisma: PrismaService) {}

  private getMetaConfig() {
    const appId = (process.env.META_APP_ID ?? "").trim();
    const appSecret = (process.env.META_APP_SECRET ?? "").trim();
    const redirectUri = (
      process.env.META_OAUTH_REDIRECT_URI ??
      "http://localhost:4000/api/v1/social/auth/meta/callback"
    ).trim();
    const frontendUrl = (
      process.env.FRONTEND_PUBLIC_URL ?? "http://localhost:3000"
    )
      .trim()
      .replace(/\/+$/, "");

    return {
      appId,
      appSecret,
      redirectUri,
      frontendUrl,
      configured: Boolean(appId && appSecret),
    };
  }

  private signState(nonce: string): string {
    const secret =
      (process.env.SOCIAL_TOKEN_SECRET ?? "").trim() ||
      (process.env.META_APP_SECRET ?? "").trim() ||
      "pengu-oauth-state-secret";
    const sig = createHmac("sha256", secret).update(nonce).digest("base64url");
    return `${nonce}.${sig}`;
  }

  private verifyState(state: string): boolean {
    const [nonce, sig] = state.split(".");
    if (!nonce || !sig) return false;
    return this.signState(nonce) === state;
  }

  getAuthStatus() {
    const meta = this.getMetaConfig();
    return {
      meta: {
        configured: meta.configured,
        redirectUri: meta.redirectUri,
        scopes: META_OAUTH_SCOPES,
      },
    };
  }

  buildMetaAuthUrl() {
    const meta = this.getMetaConfig();
    if (!meta.configured) {
      throw new BadRequestException(
        "Chưa cấu hình META_APP_ID và META_APP_SECRET trong biến môi trường backend.",
      );
    }

    const state = this.signState(randomBytes(16).toString("hex"));
    const params = new URLSearchParams({
      client_id: meta.appId,
      redirect_uri: meta.redirectUri,
      state,
      scope: META_OAUTH_SCOPES.join(","),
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
    const meta = this.getMetaConfig();
    const baseRedirect = `${meta.frontendUrl}/settings?tab=social`;

    if (params.error) {
      return {
        redirectUrl: `${baseRedirect}&socialError=${encodeURIComponent(params.errorDescription || params.error)}`,
      };
    }

    if (!params.code || !params.state || !this.verifyState(params.state)) {
      return {
        redirectUrl: `${baseRedirect}&socialError=${encodeURIComponent("OAuth state không hợp lệ hoặc đã hết hạn")}`,
      };
    }

    if (!meta.configured) {
      return {
        redirectUrl: `${baseRedirect}&socialError=${encodeURIComponent("Thiếu META_APP_ID / META_APP_SECRET trên server")}`,
      };
    }

    try {
      // 1. Exchange code -> short-lived user token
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

      // 2. Exchange short-lived -> long-lived user token (~60 days)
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

      // 3. Discover all Facebook Pages & linked Instagram Business/Creator accounts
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
            platform_externalAccountId: {
              platform: "FACEBOOK",
              externalAccountId: pageId,
            },
          },
          create: {
            platform: "FACEBOOK",
            displayName: pageName,
            externalAccountId: pageId,
            avatarUrl: pageAvatar,
            accessTokenEncrypted: encryptToken(pageToken),
            tokenExpiresAt: null, // Long-lived Page token does not expire
            scopes: META_OAUTH_SCOPES,
            isActive: true,
          },
          update: {
            displayName: pageName,
            avatarUrl: pageAvatar,
            accessTokenEncrypted: encryptToken(pageToken),
            scopes: META_OAUTH_SCOPES,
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
              platform_externalAccountId: {
                platform: "INSTAGRAM",
                externalAccountId: igId,
              },
            },
            create: {
              platform: "INSTAGRAM",
              displayName: igName,
              externalAccountId: igId,
              parentExternalId: pageId,
              avatarUrl: igAvatar,
              accessTokenEncrypted: encryptToken(pageToken),
              tokenExpiresAt: expiresAt,
              scopes: META_OAUTH_SCOPES,
              metadata: { linkedPageName: pageName },
              isActive: true,
            },
            update: {
              displayName: igName,
              parentExternalId: pageId,
              avatarUrl: igAvatar,
              accessTokenEncrypted: encryptToken(pageToken),
              tokenExpiresAt: expiresAt,
              scopes: META_OAUTH_SCOPES,
              metadata: { linkedPageName: pageName },
              isActive: true,
            },
          });
          connectedCount++;
        }
      }

      this.logger.log(`Connected ${connectedCount} Meta social account(s).`);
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

  async connectManualAccount(rawBody: unknown) {
    const parsed = ManualConnectSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Dữ liệu kết nối tài khoản không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    const account = await this.prisma.socialAccount.upsert({
      where: {
        platform_externalAccountId: {
          platform: dto.platform,
          externalAccountId: dto.externalAccountId.trim(),
        },
      },
      create: {
        platform: dto.platform,
        displayName: dto.displayName.trim(),
        externalAccountId: dto.externalAccountId.trim(),
        parentExternalId: dto.parentExternalId?.trim() || null,
        accessTokenEncrypted: encryptToken(dto.accessToken.trim()),
        scopes: ["manual"],
        metadata: { connectionMode: "manual" },
        isActive: true,
      },
      update: {
        displayName: dto.displayName.trim(),
        parentExternalId: dto.parentExternalId?.trim() || null,
        accessTokenEncrypted: encryptToken(dto.accessToken.trim()),
        isActive: true,
      },
      select: {
        id: true,
        platform: true,
        displayName: true,
        externalAccountId: true,
        parentExternalId: true,
        avatarUrl: true,
        tokenExpiresAt: true,
        isActive: true,
        metadata: true,
        createdAt: true,
      },
    });

    return account;
  }

  async listAccounts() {
    return this.prisma.socialAccount.findMany({
      where: { isActive: true },
      orderBy: [{ platform: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        platform: true,
        displayName: true,
        externalAccountId: true,
        parentExternalId: true,
        avatarUrl: true,
        tokenExpiresAt: true,
        scopes: true,
        metadata: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async deleteAccount(id: string) {
    const existing = await this.prisma.socialAccount.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`SocialAccount "${id}" not found`);
    }
    await this.prisma.socialAccount.delete({ where: { id } });
    return { deletedId: id };
  }

  async getDecryptedAccount(id: string) {
    const account = await this.prisma.socialAccount.findUnique({
      where: { id },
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
}
