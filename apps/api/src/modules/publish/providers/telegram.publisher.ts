import { Injectable, Logger, Optional } from "@nestjs/common";
import { StorageService } from "../../../core/storage/storage.service.js";
import type {
  RenderedSlideMedia,
  SocialConnectionTestRequest,
  SocialConnectionTestResult,
  SocialPublishRequest,
  SocialPublishResult,
  SocialPublisher,
} from "./social-publisher.interface.js";

const TELEGRAM_API_BASE = "https://api.telegram.org";
const MAX_TELEGRAM_ALBUM_ITEMS = 10;
const MAX_TELEGRAM_MEDIA_CAPTION = 1024;
const MAX_TELEGRAM_TEXT_MESSAGE = 4096;

@Injectable()
export class TelegramPublisher implements SocialPublisher {
  readonly platform = "TELEGRAM" as const;
  readonly requiresPublicHttpsUrl = false;
  readonly maxImagesPerPost = MAX_TELEGRAM_ALBUM_ITEMS;
  readonly maxCaptionLength = MAX_TELEGRAM_MEDIA_CAPTION;
  private readonly logger = new Logger(TelegramPublisher.name);

  constructor(@Optional() private readonly storage?: StorageService) {}

  private buildSlides(request: SocialPublishRequest): RenderedSlideMedia[] {
    if (request.slides && request.slides.length > 0) {
      return request.slides;
    }
    return (request.imageUrls ?? []).map((url, idx) => ({
      pageNumber: idx + 1,
      storageKey: "",
      publicUrl: url,
    }));
  }

  private async sendMediaChunk(
    botToken: string,
    chatId: string,
    chunk: RenderedSlideMedia[],
    caption: string | undefined,
    fetchImpl: typeof fetch,
  ): Promise<{ messageId: string }> {
    const usePublicUrls = chunk.every(
      (s) => s.publicUrl && /^https:\/\//i.test(s.publicUrl),
    );

    if (chunk.length === 1) {
      const slide = chunk[0];
      if (usePublicUrls && slide.publicUrl) {
        const res = await fetchImpl(
          `${TELEGRAM_API_BASE}/bot${botToken}/sendPhoto`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: chatId,
              photo: slide.publicUrl,
              ...(caption ? { caption } : {}),
            }),
            signal: AbortSignal.timeout(30_000),
          },
        );
        const body = (await res.json().catch(() => ({}))) as Record<string, any>;
        if (!res.ok || !body.ok) {
          throw new Error(
            `Telegram sendPhoto failed: ${body?.description ?? `HTTP ${res.status}`}`,
          );
        }
        return { messageId: String(body.result?.message_id ?? "") };
      }

      if (!this.storage || !slide.storageKey) {
        throw new Error(
          "Telegram local upload requires StorageService and slide storageKey",
        );
      }
      const buf = await this.storage.readFileBuffer(slide.storageKey);
      const form = new FormData();
      form.append("chat_id", chatId);
      form.append(
        "photo",
        new Blob([new Uint8Array(buf)], { type: "image/png" }),
        `slide-${String(slide.pageNumber).padStart(2, "0")}.png`,
      );
      if (caption) form.append("caption", caption);

      const res = await fetchImpl(
        `${TELEGRAM_API_BASE}/bot${botToken}/sendPhoto`,
        {
          method: "POST",
          body: form,
          signal: AbortSignal.timeout(45_000),
        },
      );
      const body = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok || !body.ok) {
        throw new Error(
          `Telegram sendPhoto (multipart) failed: ${body?.description ?? `HTTP ${res.status}`}`,
        );
      }
      return { messageId: String(body.result?.message_id ?? "") };
    }

    // Multiple photos -> sendMediaGroup (up to 10)
    if (usePublicUrls) {
      const media = chunk.map((slide, idx) => ({
        type: "photo",
        media: slide.publicUrl!,
        ...(idx === 0 && caption ? { caption } : {}),
      }));
      const res = await fetchImpl(
        `${TELEGRAM_API_BASE}/bot${botToken}/sendMediaGroup`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            media,
          }),
          signal: AbortSignal.timeout(45_000),
        },
      );
      const body = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok || !body.ok) {
        throw new Error(
          `Telegram sendMediaGroup failed: ${body?.description ?? `HTTP ${res.status}`}`,
        );
      }
      const firstId = Array.isArray(body.result)
        ? body.result[0]?.message_id
        : undefined;
      return { messageId: String(firstId ?? "") };
    }

    if (!this.storage) {
      throw new Error("Telegram local upload requires StorageService");
    }

    const form = new FormData();
    form.append("chat_id", chatId);

    const mediaDescriptors: Array<Record<string, unknown>> = [];
    for (let idx = 0; idx < chunk.length; idx++) {
      const slide = chunk[idx];
      const fieldName = `photo_${idx}`;
      if (!slide.storageKey) {
        throw new Error(`Slide ${slide.pageNumber} missing storageKey`);
      }
      const buf = await this.storage.readFileBuffer(slide.storageKey);
      form.append(
        fieldName,
        new Blob([new Uint8Array(buf)], { type: "image/png" }),
        `slide-${String(slide.pageNumber).padStart(2, "0")}.png`,
      );
      mediaDescriptors.push({
        type: "photo",
        media: `attach://${fieldName}`,
        ...(idx === 0 && caption ? { caption } : {}),
      });
    }
    form.append("media", JSON.stringify(mediaDescriptors));

    const res = await fetchImpl(
      `${TELEGRAM_API_BASE}/bot${botToken}/sendMediaGroup`,
      {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(60_000),
      },
    );
    const body = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || !body.ok) {
      throw new Error(
        `Telegram sendMediaGroup (multipart) failed: ${body?.description ?? `HTTP ${res.status}`}`,
      );
    }
    const firstId = Array.isArray(body.result)
      ? body.result[0]?.message_id
      : undefined;
    return { messageId: String(firstId ?? "") };
  }

  private async sendTextMessage(
    botToken: string,
    chatId: string,
    text: string,
    fetchImpl: typeof fetch,
  ): Promise<void> {
    const res = await fetchImpl(
      `${TELEGRAM_API_BASE}/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: text.slice(0, MAX_TELEGRAM_TEXT_MESSAGE),
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    const body = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || !body.ok) {
      this.logger.warn(
        `Telegram follow-up sendMessage failed: ${body?.description ?? `HTTP ${res.status}`}`,
      );
    }
  }

  async publish(
    request: SocialPublishRequest,
    fetchImpl: typeof fetch = fetch,
  ): Promise<SocialPublishResult> {
    const slides = this.buildSlides(request);
    if (!slides.length) {
      throw new Error("Telegram publish requires at least 1 slide");
    }

    const botToken = request.accessToken.trim();
    const chatId = request.externalAccountId.trim();
    const fullCaption = request.caption.trim();
    const needsFollowUpCaption = fullCaption.length > MAX_TELEGRAM_MEDIA_CAPTION;

    // Split into chunks of 10 (Telegram album hard limit)
    const chunks: RenderedSlideMedia[][] = [];
    for (let i = 0; i < slides.length; i += MAX_TELEGRAM_ALBUM_ITEMS) {
      chunks.push(slides.slice(i, i + MAX_TELEGRAM_ALBUM_ITEMS));
    }

    const messageIds: string[] = [];
    for (let i = 0; i < chunks.length; i++) {
      let chunkCaption: string | undefined;
      if (i === 0) {
        if (needsFollowUpCaption) {
          const firstLine = fullCaption.split(/\r?\n/)[0]?.trim() ?? "";
          chunkCaption =
            firstLine.length > 0 && firstLine.length <= 240
              ? firstLine
              : `${fullCaption.slice(0, 220)}...`;
        } else if (fullCaption.length > 0) {
          chunkCaption =
            chunks.length > 1
              ? `[Phần 1/${chunks.length}] ${fullCaption}`.slice(
                  0,
                  MAX_TELEGRAM_MEDIA_CAPTION,
                )
              : fullCaption;
        }
      } else {
        chunkCaption = `[Phần ${i + 1}/${chunks.length}]`;
      }

      const sent = await this.sendMediaChunk(
        botToken,
        chatId,
        chunks[i],
        chunkCaption,
        fetchImpl,
      );
      if (sent.messageId) {
        messageIds.push(sent.messageId);
      }
    }

    if (needsFollowUpCaption) {
      await this.sendTextMessage(botToken, chatId, fullCaption, fetchImpl);
    }

    const primaryMessageId = messageIds[0] || `tg-${Date.now()}`;
    const publicHandle = chatId.startsWith("@") ? chatId.slice(1) : null;
    const remoteUrl =
      publicHandle && messageIds[0]
        ? `https://t.me/${publicHandle}/${messageIds[0]}`
        : null;

    this.logger.log(
      `Published ${slides.length} slides (${chunks.length} album(s)) to Telegram ${chatId} -> msg ${primaryMessageId}`,
    );

    return {
      remotePostId: primaryMessageId,
      remoteUrl,
      metadata: {
        uploadedSlides: slides.length,
        albumsSent: chunks.length,
        messageIds,
        followUpCaptionSent: needsFollowUpCaption,
      },
    };
  }

  async testConnection(
    input: SocialConnectionTestRequest,
    fetchImpl: typeof fetch = fetch,
  ): Promise<SocialConnectionTestResult> {
    try {
      const botToken = input.accessToken.trim();
      const meRes = await fetchImpl(
        `${TELEGRAM_API_BASE}/bot${botToken}/getMe`,
        { signal: AbortSignal.timeout(15_000) },
      );
      const meBody = (await meRes.json().catch(() => ({}))) as Record<
        string,
        any
      >;
      if (!meRes.ok || !meBody.ok) {
        return {
          ok: false,
          error:
            meBody?.description ?? `Telegram Bot Token không hợp lệ (HTTP ${meRes.status})`,
        };
      }

      const chatRes = await fetchImpl(
        `${TELEGRAM_API_BASE}/bot${botToken}/getChat?chat_id=${encodeURIComponent(input.externalAccountId.trim())}`,
        { signal: AbortSignal.timeout(15_000) },
      );
      const chatBody = (await chatRes.json().catch(() => ({}))) as Record<
        string,
        any
      >;
      if (!chatRes.ok || !chatBody.ok) {
        return {
          ok: false,
          error:
            chatBody?.description ??
            `Bot chưa có quyền truy cập kênh/nhóm "${input.externalAccountId}"`,
        };
      }

      const chatTitle =
        chatBody.result?.title ||
        (chatBody.result?.username ? `@${chatBody.result.username}` : undefined);

      return {
        ok: true,
        displayName: chatTitle,
        metadata: {
          botUsername: meBody.result?.username,
          chatType: chatBody.result?.type,
        },
      };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Telegram test failed",
      };
    }
  }
}
