import { Injectable, Logger } from "@nestjs/common";
import {
  resolveSlideUrls,
  type SocialConnectionTestRequest,
  type SocialConnectionTestResult,
  type SocialPublishRequest,
  type SocialPublishResult,
  type SocialPublisher,
} from "./social-publisher.interface.js";

const TIKTOK_API_BASE = "https://open.tiktokapis.com/v2";

@Injectable()
export class TikTokPublisher implements SocialPublisher {
  readonly platform = "TIKTOK" as const;
  readonly requiresPublicHttpsUrl = true;
  readonly maxImagesPerPost = 35;
  readonly maxCaptionLength = 4000;
  private readonly logger = new Logger(TikTokPublisher.name);

  async publish(
    request: SocialPublishRequest,
    fetchImpl: typeof fetch = fetch,
  ): Promise<SocialPublishResult> {
    const urls = resolveSlideUrls(request).slice(0, this.maxImagesPerPost);
    if (!urls.length) {
      throw new Error("TikTok Photo Mode requires at least 1 public image URL");
    }

    const postMode =
      request.metadata?.postMode === "MEDIA_UPLOAD"
        ? "MEDIA_UPLOAD"
        : "DIRECT_POST";
    const privacyLevel =
      typeof request.metadata?.privacyLevel === "string"
        ? request.metadata.privacyLevel
        : "PUBLIC_TO_EVERYONE";

    const lines = request.caption.trim().split(/\r?\n/);
    const title = (lines[0] || "Pengu Story").slice(0, 90);
    const description = request.caption.trim().slice(0, this.maxCaptionLength);

    const res = await fetchImpl(
      `${TIKTOK_API_BASE}/post/publish/content/init/`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${request.accessToken}`,
          "Content-Type": "application/json; charset=UTF-8",
        },
        body: JSON.stringify({
          post_info: {
            title,
            description,
            privacy_level: privacyLevel,
            disable_comment: false,
            auto_add_music: true,
          },
          source_info: {
            source: "PULL_FROM_URL",
            photo_cover_index: 1,
            photo_images: urls,
          },
          post_mode: postMode,
          media_type: "PHOTO",
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );

    const body = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || (body?.error?.code && body.error.code !== "ok")) {
      const errMsg =
        body?.error?.message ??
        body?.error?.code ??
        `TikTok API HTTP ${res.status}`;
      throw new Error(`TikTok Photo publish failed: ${errMsg}`);
    }

    const publishId = String(body?.data?.publish_id ?? `tt-${Date.now()}`);
    this.logger.log(
      `Initiated TikTok Photo Mode (${urls.length} slides) -> publish_id=${publishId}`,
    );

    return {
      remotePostId: publishId,
      remoteUrl: null,
      metadata: {
        uploadedSlides: urls.length,
        postMode,
      },
    };
  }

  async testConnection(
    input: SocialConnectionTestRequest,
    fetchImpl: typeof fetch = fetch,
  ): Promise<SocialConnectionTestResult> {
    try {
      const res = await fetchImpl(
        `${TIKTOK_API_BASE}/user/info/?fields=open_id,display_name,avatar_url`,
        {
          headers: {
            Authorization: `Bearer ${input.accessToken}`,
          },
          signal: AbortSignal.timeout(15_000),
        },
      );
      const body = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok || (body?.error?.code && body.error.code !== "ok")) {
        return {
          ok: false,
          error:
            body?.error?.message ??
            body?.error?.code ??
            `TikTok HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        displayName: body?.data?.user?.display_name,
      };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "TikTok test failed",
      };
    }
  }
}
