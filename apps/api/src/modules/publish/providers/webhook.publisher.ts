import { Injectable, Logger } from "@nestjs/common";
import { createHmac } from "node:crypto";
import {
  resolveSlideUrls,
  type SocialConnectionTestRequest,
  type SocialConnectionTestResult,
  type SocialPublishRequest,
  type SocialPublishResult,
  type SocialPublisher,
} from "./social-publisher.interface.js";

@Injectable()
export class WebhookPublisher implements SocialPublisher {
  readonly platform = "WEBHOOK" as const;
  readonly requiresPublicHttpsUrl = false;
  readonly maxImagesPerPost = 50;
  readonly maxCaptionLength = 60_000;
  private readonly logger = new Logger(WebhookPublisher.name);

  private resolveWebhookUrl(
    externalAccountId: string,
    metadata?: Record<string, unknown>,
  ): string {
    const metaUrl =
      typeof metadata?.webhookUrl === "string"
        ? metadata.webhookUrl.trim()
        : "";
    const candidate = metaUrl || externalAccountId.trim();
    if (!/^https?:\/\//i.test(candidate)) {
      throw new Error(
        `Webhook URL không hợp lệ ("${candidate}"). Cần bắt đầu bằng http:// hoặc https://`,
      );
    }
    return candidate;
  }

  private buildSignedHeaders(
    secret: string,
    bodyText: string,
    customHeaders?: Record<string, string>,
  ): Record<string, string> {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const sig = createHmac("sha256", secret)
      .update(`${timestamp}.${bodyText}`)
      .digest("hex");

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "User-Agent": "Pengu-Webhook-Publisher/1.0",
      "X-Pengu-Timestamp": timestamp,
      "X-Pengu-Signature": `t=${timestamp},v1=${sig}`,
    };

    if (customHeaders && typeof customHeaders === "object") {
      for (const [k, v] of Object.entries(customHeaders)) {
        if (typeof v === "string" && k.trim()) {
          headers[k.trim()] = v;
        }
      }
    }

    return headers;
  }

  async publish(
    request: SocialPublishRequest,
    fetchImpl: typeof fetch = fetch,
  ): Promise<SocialPublishResult> {
    const webhookUrl = this.resolveWebhookUrl(
      request.externalAccountId,
      request.metadata,
    );
    const urls = resolveSlideUrls(request);
    const slides = (request.slides ?? []).map((s) => ({
      pageNumber: s.pageNumber,
      storageKey: s.storageKey,
      publicUrl: s.publicUrl,
    }));

    const payload = {
      event: "pengu.social.publish",
      timestamp: new Date().toISOString(),
      externalAccountId: request.externalAccountId,
      caption: request.caption.slice(0, this.maxCaptionLength),
      imageUrls: urls,
      slides,
      scheduledAt: request.scheduledAt ? request.scheduledAt.toISOString() : null,
      metadata: request.metadata ?? {},
    };

    const bodyText = JSON.stringify(payload);
    const customHeaders =
      (request.metadata?.customHeaders as Record<string, string> | undefined) ??
      undefined;
    const headers = this.buildSignedHeaders(
      request.accessToken,
      bodyText,
      customHeaders,
    );

    const res = await fetchImpl(webhookUrl, {
      method: "POST",
      headers,
      body: bodyText,
      signal: AbortSignal.timeout(30_000),
    });

    const responseText = await res.text().catch(() => "");
    if (!res.ok) {
      throw new Error(
        `Webhook delivery failed (HTTP ${res.status}): ${responseText.slice(0, 300)}`,
      );
    }

    let parsed: Record<string, any> = {};
    try {
      parsed = responseText ? JSON.parse(responseText) : {};
    } catch {
      // Non-JSON 2xx webhook responses are acceptable
    }

    const remotePostId = String(
      parsed.id ?? parsed.postId ?? parsed.executionId ?? `wh-${Date.now()}`,
    );
    const remoteUrl =
      typeof parsed.url === "string" && /^https?:\/\//i.test(parsed.url)
        ? parsed.url
        : null;

    this.logger.log(
      `Delivered webhook publish to ${webhookUrl} -> ${remotePostId} (HTTP ${res.status})`,
    );

    return {
      remotePostId,
      remoteUrl,
      metadata: {
        httpStatus: res.status,
        slidesSent: slides.length || urls.length,
      },
    };
  }

  async testConnection(
    input: SocialConnectionTestRequest,
    fetchImpl: typeof fetch = fetch,
  ): Promise<SocialConnectionTestResult> {
    try {
      const webhookUrl = this.resolveWebhookUrl(
        input.externalAccountId,
        input.metadata,
      );
      const payload = {
        event: "pengu.webhook.ping",
        timestamp: new Date().toISOString(),
        externalAccountId: input.externalAccountId,
      };
      const bodyText = JSON.stringify(payload);
      const customHeaders =
        (input.metadata?.customHeaders as Record<string, string> | undefined) ??
        undefined;
      const headers = this.buildSignedHeaders(
        input.accessToken,
        bodyText,
        customHeaders,
      );

      const res = await fetchImpl(webhookUrl, {
        method: "POST",
        headers,
        body: bodyText,
        signal: AbortSignal.timeout(15_000),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        return {
          ok: false,
          error: `Webhook trả về HTTP ${res.status}${text ? `: ${text.slice(0, 160)}` : ""}`,
        };
      }

      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Webhook test failed",
      };
    }
  }
}
