import { Injectable, Logger } from "@nestjs/common";
import type {
  SocialPublishRequest,
  SocialPublishResult,
  SocialPublisher,
} from "./social-publisher.interface.js";

const META_GRAPH_BASE = "https://graph.facebook.com/v21.0";
const MAX_IG_CAROUSEL_ITEMS = 10;

@Injectable()
export class InstagramPublisher implements SocialPublisher {
  readonly platform = "INSTAGRAM" as const;
  private readonly logger = new Logger(InstagramPublisher.name);

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  private async waitForContainerReady(
    containerId: string,
    accessToken: string,
  ): Promise<void> {
    for (let attempt = 0; attempt < 15; attempt++) {
      const statusRes = await this.fetchImpl(
        `${META_GRAPH_BASE}/${encodeURIComponent(containerId)}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`,
        { signal: AbortSignal.timeout(15_000) },
      );
      const body = (await statusRes.json().catch(() => ({}))) as Record<
        string,
        any
      >;
      const code = String(body.status_code ?? "").toUpperCase();

      if (code === "FINISHED" || code === "PUBLISHED" || !code) {
        return;
      }
      if (code === "ERROR" || code === "EXPIRED") {
        throw new Error(
          `Instagram media container ${containerId} failed with status ${code}`,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  async publish(request: SocialPublishRequest): Promise<SocialPublishResult> {
    if (!request.imageUrls.length) {
      throw new Error("Instagram publish requires at least 1 public image URL");
    }

    const slides = request.imageUrls.slice(0, MAX_IG_CAROUSEL_ITEMS);
    const truncated = request.imageUrls.length > MAX_IG_CAROUSEL_ITEMS;

    let creationId: string;

    if (slides.length === 1) {
      const singleRes = await this.fetchImpl(
        `${META_GRAPH_BASE}/${encodeURIComponent(request.externalAccountId)}/media`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image_url: slides[0],
            caption: request.caption,
            access_token: request.accessToken,
          }),
          signal: AbortSignal.timeout(30_000),
        },
      );
      const singleBody = (await singleRes.json().catch(() => ({}))) as Record<
        string,
        any
      >;
      if (!singleRes.ok || !singleBody.id) {
        throw new Error(
          `Instagram media creation failed: ${singleBody?.error?.message ?? `HTTP ${singleRes.status}`}`,
        );
      }
      creationId = String(singleBody.id);
    } else {
      const childIds: string[] = [];

      for (const imageUrl of slides) {
        const itemRes = await this.fetchImpl(
          `${META_GRAPH_BASE}/${encodeURIComponent(request.externalAccountId)}/media`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              image_url: imageUrl,
              is_carousel_item: true,
              access_token: request.accessToken,
            }),
            signal: AbortSignal.timeout(30_000),
          },
        );
        const itemBody = (await itemRes.json().catch(() => ({}))) as Record<
          string,
          any
        >;
        if (!itemRes.ok || !itemBody.id) {
          throw new Error(
            `Instagram carousel item failed: ${itemBody?.error?.message ?? `HTTP ${itemRes.status}`}`,
          );
        }
        childIds.push(String(itemBody.id));
      }

      const carouselRes = await this.fetchImpl(
        `${META_GRAPH_BASE}/${encodeURIComponent(request.externalAccountId)}/media`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            media_type: "CAROUSEL",
            children: childIds,
            caption: request.caption,
            access_token: request.accessToken,
          }),
          signal: AbortSignal.timeout(30_000),
        },
      );
      const carouselBody = (await carouselRes
        .json()
        .catch(() => ({}))) as Record<string, any>;
      if (!carouselRes.ok || !carouselBody.id) {
        throw new Error(
          `Instagram carousel container failed: ${carouselBody?.error?.message ?? `HTTP ${carouselRes.status}`}`,
        );
      }
      creationId = String(carouselBody.id);
    }

    await this.waitForContainerReady(creationId, request.accessToken);

    const publishRes = await this.fetchImpl(
      `${META_GRAPH_BASE}/${encodeURIComponent(request.externalAccountId)}/media_publish`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creation_id: creationId,
          access_token: request.accessToken,
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
    const publishBody = (await publishRes.json().catch(() => ({}))) as Record<
      string,
      any
    >;
    if (!publishRes.ok || !publishBody.id) {
      throw new Error(
        `Instagram media_publish failed: ${publishBody?.error?.message ?? `HTTP ${publishRes.status}`}`,
      );
    }

    const remotePostId = String(publishBody.id);
    let remoteUrl: string | null = null;

    try {
      const permalinkRes = await this.fetchImpl(
        `${META_GRAPH_BASE}/${encodeURIComponent(remotePostId)}?fields=permalink&access_token=${encodeURIComponent(request.accessToken)}`,
        { signal: AbortSignal.timeout(10_000) },
      );
      if (permalinkRes.ok) {
        const pBody = (await permalinkRes.json()) as Record<string, any>;
        if (typeof pBody.permalink === "string") {
          remoteUrl = pBody.permalink;
        }
      }
    } catch {
      // Permalink fetch is best-effort
    }

    this.logger.log(
      `Published ${slides.length} slides to Instagram ${request.externalAccountId} -> ${remotePostId}`,
    );

    return {
      remotePostId,
      remoteUrl,
      metadata: {
        uploadedSlides: slides.length,
        truncatedTo10Slides: truncated,
      },
    };
  }
}
