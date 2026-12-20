import { timingSafeEqual } from "node:crypto";
import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { z } from "zod";
import {
  CollectorRegistry,
  cleanUrl,
  parseYoutubeVideoId,
  type CollectedItem,
} from "./engine/index.js";
import { DiscoveryIngestService } from "./discovery-ingest.service.js";

const ExternalIngestItemSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  originalText: z.string().min(20).max(30000),
  sourceUrl: z.string().url().optional().nullable(),
  sourceName: z.string().max(150).optional(),
  author: z.string().max(120).optional(),
  language: z.string().max(10).optional(),
  category: z.string().max(80).optional(),
  engagementScore: z.coerce.number().min(0).optional(),
  publishedAt: z.string().optional(),
  localizeToVi: z.boolean().optional(),
});

const ExternalIngestPayloadSchema = z.union([
  z.object({
    sourceName: z.string().max(150).optional(),
    category: z.string().max(80).optional().default("tinh-yeu"),
    language: z.string().max(10).optional().default("vi"),
    autoScore: z.boolean().optional().default(true),
    items: z.array(ExternalIngestItemSchema).min(1).max(50),
  }),
  ExternalIngestItemSchema.extend({
    autoScore: z.boolean().optional().default(true),
  }),
]);

function safeCompareSecret(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function deriveTitleFromBody(body: string): { title: string; content: string } {
  const normalized = body.replace(/\r\n/g, "\n").trim();
  const lines = normalized.split("\n").map((l) => l.trim());
  const nonEmpty = lines.filter(Boolean);

  if (
    nonEmpty.length >= 2 &&
    nonEmpty[0].length >= 6 &&
    nonEmpty[0].length <= 120 &&
    !/[.!?…]$/.test(nonEmpty[0])
  ) {
    const firstIdx = lines.findIndex((l) => l.length > 0);
    const rest = lines
      .slice(firstIdx + 1)
      .join("\n")
      .trim();
    if (rest.length >= 30) {
      return { title: nonEmpty[0], content: rest };
    }
  }

  const firstSentence =
    normalized
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?…])\s+/)
      .find((s) => s.trim().length >= 10) ?? normalized;

  const title =
    firstSentence.length > 100
      ? `${firstSentence.slice(0, 97).trim()}...`
      : firstSentence.trim();

  return { title, content: normalized };
}

@Injectable()
export class DiscoveryExternalIngestService {
  private readonly logger = new Logger(DiscoveryExternalIngestService.name);
  private fetchImpl: typeof fetch = fetch;

  constructor(private readonly ingestService: DiscoveryIngestService) {}

  setFetchImpl(customFetch: typeof fetch) {
    this.fetchImpl = customFetch;
  }

  getIntegrationsStatus() {
    const publicBase = (
      process.env.PUBLIC_API_URL ?? "http://localhost:4000"
    ).replace(/\/+$/, "");

    const allowedChatsRaw = (process.env.TELEGRAM_ALLOWED_CHAT_IDS ?? "").trim();
    const allowedChatCount = allowedChatsRaw
      ? allowedChatsRaw
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter(Boolean).length
      : 0;

    return {
      youtube: {
        configured: Boolean((process.env.YOUTUBE_API_KEY ?? "").trim()),
      },
      ingestWebhook: {
        configured: Boolean(
          (process.env.DISCOVERY_INGEST_API_KEY ?? "").trim(),
        ),
        endpointUrl: `${publicBase}/api/v1/discovery/ingest`,
      },
      telegramBot: {
        configured: Boolean((process.env.TELEGRAM_BOT_TOKEN ?? "").trim()),
        hasWebhookSecret: Boolean(
          (process.env.TELEGRAM_WEBHOOK_SECRET ?? "").trim(),
        ),
        allowedChatCount,
        webhookUrl: `${publicBase}/api/v1/discovery/telegram/webhook`,
      },
    };
  }

  async ingestWithApiKey(apiKeyHeader: string | undefined, rawBody: unknown) {
    const expectedKey = (process.env.DISCOVERY_INGEST_API_KEY ?? "").trim();
    if (!expectedKey) {
      throw new UnauthorizedException(
        "Cổng Ingest chưa được bật (thiếu DISCOVERY_INGEST_API_KEY trên server).",
      );
    }

    const providedKey = (apiKeyHeader ?? "").trim();
    if (!providedKey || !safeCompareSecret(expectedKey, providedKey)) {
      throw new UnauthorizedException("x-api-key không hợp lệ.");
    }

    const parsed = ExternalIngestPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Payload Ingest không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const rawItems = "items" in data ? data.items : [data];
    const defaultSourceName =
      ("sourceName" in data && data.sourceName?.trim()) || "External Ingest";
    const defaultCategory =
      ("category" in data && data.category?.trim()) || "tinh-yeu";
    const defaultLanguage =
      ("language" in data && data.language?.trim()) || "vi";

    const collected: CollectedItem[] = rawItems.map((entry) => {
      const derived = deriveTitleFromBody(entry.originalText);
      const title = entry.title?.trim() || derived.title;
      const url = entry.sourceUrl ?? null;
      const lang = entry.language?.trim() || defaultLanguage;

      return {
        title,
        originalText: entry.originalText.trim(),
        sourceUrl: url,
        cleanUrl: cleanUrl(url),
        sourceName: entry.sourceName?.trim() || defaultSourceName,
        sourceType: "INGEST",
        language: lang,
        category: entry.category?.trim() || defaultCategory,
        author: entry.author?.trim() || undefined,
        publishedAt: entry.publishedAt,
        engagementScore: entry.engagementScore,
        metadata: {
          extractor: "webhook-ingest",
          localizeToVi: Boolean(entry.localizeToVi) && lang !== "vi",
        },
      };
    });

    return this.ingestService.ingestCollectedItems(collected, {
      autoScore: data.autoScore,
      skipSavedSettings: true,
      preFilter: { minContentLength: 20 },
    });
  }

  async handleTelegramWebhook(
    secretHeader: string | undefined,
    payload: Record<string, unknown>,
  ) {
    const expectedSecret = (process.env.TELEGRAM_WEBHOOK_SECRET ?? "").trim();
    if (expectedSecret) {
      const provided = (secretHeader ?? "").trim();
      if (!provided || !safeCompareSecret(expectedSecret, provided)) {
        throw new UnauthorizedException("Invalid Telegram webhook secret token");
      }
    }

    const message =
      (payload.message as Record<string, any> | undefined) ??
      (payload.channel_post as Record<string, any> | undefined) ??
      (payload.edited_message as Record<string, any> | undefined);

    if (!message) {
      return { ok: true, ignored: "no_message" };
    }

    const chatId = message.chat?.id !== undefined ? String(message.chat.id) : "";
    const rawText = String(message.text ?? message.caption ?? "").trim();

    if (!chatId || !rawText) {
      return { ok: true, ignored: "empty_text" };
    }

    const allowedRaw = (process.env.TELEGRAM_ALLOWED_CHAT_IDS ?? "").trim();
    const allowedSet = new Set(
      allowedRaw
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    );

    if (rawText === "/id" || rawText === "/start") {
      await this.replyTelegram(
        chatId,
        `Pengu Discovery Bot sẵn sàng.\nChat ID của bạn: ${chatId}\n• Gửi câu chuyện dạng chữ (dòng đầu làm tiêu đề) để lưu thẳng vào Inbox.\n• Hoặc gửi link bài báo / MV YouTube để Pengu tự bóc nội dung.`,
      );
      return { ok: true, action: "replied_help", chatId };
    }

    if (allowedSet.size > 0 && !allowedSet.has(chatId)) {
      this.logger.warn(
        `Blocked Telegram message from unauthorized chat.id=${chatId}`,
      );
      return { ok: true, ignored: "unauthorized_chat", chatId };
    }

    const urls = Array.from(
      rawText.matchAll(/https?:\/\/[^\s<>()"]+/gi),
      (m) => m[0],
    );
    const strippedWithoutUrls = rawText
      .replace(/https?:\/\/[^\s<>()"]+/gi, "")
      .trim();

    try {
      // Case 1: Message is primarily a URL (article link or YouTube MV link)
      if (urls.length > 0 && strippedWithoutUrls.length < 100) {
        const firstUrl = urls[0];
        const ytId = parseYoutubeVideoId(firstUrl);
        const registry = new CollectorRegistry(this.fetchImpl);

        if (ytId && (process.env.YOUTUBE_API_KEY ?? "").trim()) {
          const ytItems = await registry.collect("YOUTUBE_COMMENTS", {
            videoUrlOrId: ytId,
            minLikes: 15,
            minLength: 100,
            maxResults: 40,
            sourceName: "Telegram · YouTube MV",
          });
          const res = await this.ingestService.ingestCollectedItems(ytItems, {
            autoScore: true,
            skipSavedSettings: true,
            preFilter: { minContentLength: 80 },
          });
          await this.replyTelegram(
            chatId,
            `Đã quét MV YouTube (${ytId}): +${res.collectedCount} bình luận chuyện thật vào Pengu Inbox (bỏ qua ${res.skippedDuplicates} trùng).`,
          );
          return { ok: true, mode: "youtube_comments", ...res };
        }

        const urlItems = await registry.collect("URLS", {
          urls,
          sourceName: "Telegram · Link lưu nhanh",
          language: "vi",
          category: "tinh-yeu",
        });

        const res = await this.ingestService.ingestCollectedItems(urlItems, {
          autoScore: true,
          skipSavedSettings: true,
          preFilter: { minContentLength: 60 },
        });
        await this.replyTelegram(
          chatId,
          res.collectedCount > 0
            ? `Đã bóc bài từ link: +${res.collectedCount} truyện mới vào Pengu Inbox (đang chấm điểm AI).`
            : `Link này đã có trong kho hoặc không bóc được nội dung (trùng: ${res.skippedDuplicates}).`,
        );
        return { ok: true, mode: "url_extract", ...res };
      }

      // Case 2: Raw story text forwarded/pasted in Telegram
      if (rawText.length < 40) {
        await this.replyTelegram(
          chatId,
          "Nội dung quá ngắn (< 40 ký tự). Hãy gửi toàn bộ câu chuyện hoặc gửi link bài viết.",
        );
        return { ok: true, ignored: "too_short" };
      }

      const { title, content } = deriveTitleFromBody(rawText);
      const forwardAuthor =
        message.forward_origin?.sender_user_name ??
        message.forward_from_chat?.title ??
        message.from?.username ??
        undefined;

      const item: CollectedItem = {
        title,
        originalText: content,
        sourceUrl: urls[0] ?? null,
        cleanUrl: cleanUrl(urls[0] ?? null),
        sourceName: "Telegram Bot · Thấy hay là lưu",
        sourceType: "INGEST",
        language: "vi",
        category: "tinh-yeu",
        author: forwardAuthor,
        metadata: {
          extractor: "telegram-bot",
          telegramChatId: chatId,
          telegramMessageId: message.message_id,
        },
      };

      const res = await this.ingestService.ingestCollectedItems([item], {
        autoScore: true,
        skipSavedSettings: true,
        preFilter: { minContentLength: 40 },
      });

      await this.replyTelegram(
        chatId,
        res.collectedCount > 0
          ? `Đã lưu vào Pengu Inbox: "${title}" (${content.length} ký tự · AI đang chấm điểm).`
          : `Câu chuyện này đã tồn tại trong Pengu Inbox (bỏ qua trùng lặp).`,
      );

      return { ok: true, mode: "plain_text", ...res };
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Lỗi không xác định";
      this.logger.warn(`Telegram ingest error: ${msg}`);
      await this.replyTelegram(chatId, `Không lưu được vào Pengu: ${msg}`);
      return { ok: false, error: msg };
    }
  }

  private async replyTelegram(chatId: string, text: string): Promise<void> {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
    if (!botToken) return;

    try {
      await this.fetchImpl(
        `https://api.telegram.org/bot${botToken}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            disable_web_page_preview: true,
          }),
        },
      );
    } catch (err) {
      this.logger.warn(
        `Failed to send Telegram reply: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
