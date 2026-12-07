import { Injectable, Logger } from "@nestjs/common";
import type {
  SocialPublishRequest,
  SocialPublishResult,
  SocialPublisher,
} from "./social-publisher.interface.js";

const META_GRAPH_BASE = "https://graph.facebook.com/v21.0";

@Injectable()
export class FacebookPublisher implements SocialPublisher {
  readonly platform = "FACEBOOK" as const;
  private readonly logger = new Logger(FacebookPublisher.name);

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async publish(request: SocialPublishRequest): Promise<SocialPublishResult> {
    if (!request.imageUrls.length) {
      throw new Error("Facebook publish requires at least 1 public image URL");
    }

    const uploadedMediaIds: string[] = [];

    for (const imageUrl of request.imageUrls) {
      const photoRes = await this.fetchImpl(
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
        const errMsg =
          photoBody?.error?.message ?? `HTTP ${photoRes.status}`;
        throw new Error(`Facebook photo upload failed: ${errMsg}`);
      }

      uploadedMediaIds.push(String(photoBody.id));
    }

    const feedPayload: Record<string, unknown> = {
      message: request.caption,
      attached_media: uploadedMediaIds.map((id) => ({ media_fbid: id })),
      access_token: request.accessToken,
    };

    // Meta supports native scheduling between 10 minutes and 30 days in the future
    let nativeScheduled = false;
    if (request.scheduledAt) {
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

    const feedRes = await this.fetchImpl(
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
}
