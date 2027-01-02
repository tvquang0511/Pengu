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
const MAX_IG_CAROUSEL_ITEMS = 10;
const PARALLEL_UPLOAD_BATCH_SIZE = 3;

@Injectable()
export class InstagramPublisher implements SocialPublisher {
  readonly platform = "INSTAGRAM" as const;
  readonly requiresPublicHttpsUrl = true;
  readonly maxImagesPerPost = MAX_IG_CAROUSEL_ITEMS;
  readonly maxCaptionLength = 2200;
  private readonly logger = new Logger(InstagramPublisher.name);

  private async waitForContainerReady(
    containerId: string,
    accessToken: string,
    fetchImpl: typeof fetch = fetch,
  ): Promise<void> {
    for (let attempt = 0; attempt < 15; attempt++) {
      const statusRes = await fetchImpl(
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

  private async publishSingleBatch(
    externalAccountId: string,
    accessToken: string,
    slides: string[],
    caption: string,
    fetchImpl: typeof fetch,
  ): Promise<{ remotePostId: string; remoteUrl: string | null }> {
    const safeCaption = caption.slice(0, this.maxCaptionLength);
    let creationId: string;

    if (slides.length === 1) {
      const singleRes = await fetchImpl(
        `${META_GRAPH_BASE}/${encodeURIComponent(externalAccountId)}/media`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image_url: slides[0],
            caption: safeCaption,
            access_token: accessToken,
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
      // Upload child items in parallel batches of 3 to avoid BullMQ lock timeout
      const childIds: string[] = [];
      for (let i = 0; i < slides.length; i += PARALLEL_UPLOAD_BATCH_SIZE) {
        const chunk = slides.slice(i, i + PARALLEL_UPLOAD_BATCH_SIZE);
        const ids = await Promise.all(
          chunk.map(async (imageUrl) => {
            const itemRes = await fetchImpl(
              `${META_GRAPH_BASE}/${encodeURIComponent(externalAccountId)}/media`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  image_url: imageUrl,
                  is_carousel_item: true,
                  access_token: accessToken,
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
            return String(itemBody.id);
          }),
        );
        childIds.push(...ids);
      }

      const carouselRes = await fetchImpl(
        `${META_GRAPH_BASE}/${encodeURIComponent(externalAccountId)}/media`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            media_type: "CAROUSEL",
            children: childIds,
            caption: safeCaption,
            access_token: accessToken,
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

    await this.waitForContainerReady(creationId, accessToken, fetchImpl);

    const publishRes = await fetchImpl(
      `${META_GRAPH_BASE}/${encodeURIComponent(externalAccountId)}/media_publish`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creation_id: creationId,
          access_token: accessToken,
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
      const permalinkRes = await fetchImpl(
        `${META_GRAPH_BASE}/${encodeURIComponent(remotePostId)}?fields=permalink&access_token=${encodeURIComponent(accessToken)}`,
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

    return { remotePostId, remoteUrl };
  }

  async publish(
    request: SocialPublishRequest,
    fetchImpl: typeof fetch = fetch,
  ): Promise<SocialPublishResult> {
    const allSlides = resolveSlideUrls(request);
    if (!allSlides.length) {
      throw new Error("Instagram publish requires at least 1 public image URL");
    }

    const strategy = request.overflowStrategy ?? "TRUNCATE";
    const batches: string[][] = [];

    if (allSlides.length > MAX_IG_CAROUSEL_ITEMS && strategy === "SPLIT_PARTS") {
      for (let i = 0; i < allSlides.length; i += MAX_IG_CAROUSEL_ITEMS) {
        batches.push(allSlides.slice(i, i + MAX_IG_CAROUSEL_ITEMS));
      }
    } else {
      batches.push(allSlides.slice(0, MAX_IG_CAROUSEL_ITEMS));
    }

    const truncated =
      allSlides.length > MAX_IG_CAROUSEL_ITEMS && strategy !== "SPLIT_PARTS";

    const partResults: Array<{ remotePostId: string; remoteUrl: string | null }> =
      [];

    for (let idx = 0; idx < batches.length; idx++) {
      const partCaption =
        batches.length > 1
          ? `[Phần ${idx + 1}/${batches.length}] ${request.caption}`
          : request.caption;
      const result = await this.publishSingleBatch(
        request.externalAccountId,
        request.accessToken,
        batches[idx],
        partCaption,
        fetchImpl,
      );
      partResults.push(result);
    }

    const primary = partResults[0];
    const totalUploaded = batches.reduce((sum, b) => sum + b.length, 0);

    this.logger.log(
      `Published ${totalUploaded} slides (${batches.length} part(s)) to Instagram ${request.externalAccountId} -> ${primary.remotePostId}`,
    );

    return {
      remotePostId: primary.remotePostId,
      remoteUrl: primary.remoteUrl,
      metadata: {
        uploadedSlides: totalUploaded,
        partsPublished: batches.length,
        partPostIds: partResults.map((p) => p.remotePostId),
        truncatedTo10Slides: truncated,
      },
    };
  }

  async testConnection(
    input: SocialConnectionTestRequest,
    fetchImpl: typeof fetch = fetch,
  ): Promise<SocialConnectionTestResult> {
    try {
      const res = await fetchImpl(
        `${META_GRAPH_BASE}/${encodeURIComponent(input.externalAccountId)}?fields=id,username,name&access_token=${encodeURIComponent(input.accessToken)}`,
        { signal: AbortSignal.timeout(15_000) },
      );
      const body = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok || !body.id) {
        return {
          ok: false,
          error: body?.error?.message ?? `Meta Graph HTTP ${res.status}`,
        };
      }
      const displayName = body.username
        ? `@${body.username}`
        : typeof body.name === "string"
          ? body.name
          : undefined;
      return { ok: true, displayName };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Instagram test failed",
      };
    }
  }
}
