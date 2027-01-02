import { Injectable, Logger } from "@nestjs/common";
import {
  resolveSlideUrls,
  type SocialConnectionTestRequest,
  type SocialConnectionTestResult,
  type SocialPublishRequest,
  type SocialPublishResult,
  type SocialPublisher,
} from "./social-publisher.interface.js";

const META_GRAPH_BASE = "https://graph.facebook.com/v21.0";

@Injectable()
export class FacebookPublisher implements SocialPublisher {
  readonly platform = "FACEBOOK" as const;
  readonly requiresPublicHttpsUrl = true;
  readonly maxImagesPerPost = 30;
  readonly maxCaptionLength = 60_000;
  private readonly logger = new Logger(FacebookPublisher.name);

  async publish(
    request: SocialPublishRequest,
    fetchImpl: typeof fetch = fetch,
  ): Promise<SocialPublishResult> {
    const urls = resolveSlideUrls(request).slice(0, this.maxImagesPerPost);
    if (!urls.length) {
      throw new Error("Facebook publish requires at least 1 public image URL");
    }

    const uploadedMediaIds: string[] = [];

    for (const imageUrl of urls) {
      const photoRes = await fetchImpl(
        `${META_GRAPH_BASE}/${encodeURIComponent(request.externalAccountId)}/photos`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: imageUrl,
            published: false,
            access_token: request.accessToken,
          }),
          signal: AbortSignal.timeout(30_000),
        },
      );

      const photoBody = (await photoRes.json().catch(() => ({}))) as Record<
        string,
        any
      >;

      if (!photoRes.ok || !photoBody.id) {
        const errMsg = photoBody?.error?.message ?? `HTTP ${photoRes.status}`;
        throw new Error(`Facebook photo upload failed: ${errMsg}`);
      }

      uploadedMediaIds.push(String(photoBody.id));
    }

    const feedPayload: Record<string, unknown> = {
      message: request.caption.slice(0, this.maxCaptionLength),
      attached_media: uploadedMediaIds.map((id) => ({ media_fbid: id })),
      access_token: request.accessToken,
    };

    // Delegate schedule to Meta unless caller explicitly disables native scheduling (e.g. Pengu DB-First Scheduler)
    let nativeScheduled = false;
    if (request.useNativeSchedule !== false && request.scheduledAt) {
      const diffSec = Math.floor(
        (request.scheduledAt.getTime() - Date.now()) / 1000,
      );
      if (diffSec >= 600 && diffSec <= 30 * 24 * 3600) {
        feedPayload.published = false;
        feedPayload.scheduled_publish_time = Math.floor(
          request.scheduledAt.getTime() / 1000,
        );
        nativeScheduled = true;
      }
    }

    const feedRes = await fetchImpl(
      `${META_GRAPH_BASE}/${encodeURIComponent(request.externalAccountId)}/feed`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(feedPayload),
        signal: AbortSignal.timeout(30_000),
      },
    );

    const feedBody = (await feedRes.json().catch(() => ({}))) as Record<
      string,
      any
    >;

    if (!feedRes.ok || !feedBody.id) {
      const errMsg = feedBody?.error?.message ?? `HTTP ${feedRes.status}`;
      throw new Error(`Facebook feed publish failed: ${errMsg}`);
    }

    const remotePostId = String(feedBody.id);
    const remoteUrl = `https://www.facebook.com/${remotePostId}`;

    this.logger.log(
      `Published ${uploadedMediaIds.length} slides to Facebook Page ${request.externalAccountId} -> ${remotePostId}${nativeScheduled ? " (native scheduled)" : ""}`,
    );

    return {
      remotePostId,
      remoteUrl,
      nativeScheduled,
      metadata: {
        uploadedSlides: uploadedMediaIds.length,
      },
    };
  }

  async cancelRemoteSchedule(
    input: { remotePostId: string; accessToken: string },
    fetchImpl: typeof fetch = fetch,
  ): Promise<void> {
    const res = await fetchImpl(
      `${META_GRAPH_BASE}/${encodeURIComponent(input.remotePostId)}?access_token=${encodeURIComponent(input.accessToken)}`,
      {
        method: "DELETE",
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as Record<string, any>;
      throw new Error(
        `Facebook cancelRemoteSchedule failed: ${body?.error?.message ?? `HTTP ${res.status}`}`,
      );
    }
  }

  async testConnection(
    input: SocialConnectionTestRequest,
    fetchImpl: typeof fetch = fetch,
  ): Promise<SocialConnectionTestResult> {
    try {
      const res = await fetchImpl(
        `${META_GRAPH_BASE}/${encodeURIComponent(input.externalAccountId)}?fields=id,name&access_token=${encodeURIComponent(input.accessToken)}`,
        { signal: AbortSignal.timeout(15_000) },
      );
      const body = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok || !body.id) {
        return {
          ok: false,
          error: body?.error?.message ?? `Meta Graph HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        displayName: typeof body.name === "string" ? body.name : undefined,
      };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Facebook test failed",
      };
    }
  }
}
