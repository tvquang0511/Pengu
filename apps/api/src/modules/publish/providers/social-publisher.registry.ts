import { Injectable } from "@nestjs/common";
import { FacebookPublisher } from "./facebook.publisher.js";
import { InstagramPublisher } from "./instagram.publisher.js";
import type {
  SocialPlatformType,
  SocialPublisher,
} from "./social-publisher.interface.js";
import { TelegramPublisher } from "./telegram.publisher.js";
import { TikTokPublisher } from "./tiktok.publisher.js";
import { WebhookPublisher } from "./webhook.publisher.js";

export interface PlatformCapability {
  platform: SocialPlatformType;
  requiresPublicHttpsUrl: boolean;
  maxImagesPerPost: number;
  maxCaptionLength: number;
  supportsCancelRemoteSchedule: boolean;
}

@Injectable()
export class SocialPublisherRegistry {
  private readonly map: Record<SocialPlatformType, SocialPublisher>;

  constructor(
    facebook: FacebookPublisher,
    instagram: InstagramPublisher,
    tiktok: TikTokPublisher,
    telegram: TelegramPublisher,
    webhook: WebhookPublisher,
  ) {
    this.map = {
      FACEBOOK: facebook,
      INSTAGRAM: instagram,
      TIKTOK: tiktok,
      TELEGRAM: telegram,
      WEBHOOK: webhook,
    };
  }

  get(platform: SocialPlatformType): SocialPublisher {
    const publisher = this.map[platform];
    if (!publisher) {
      throw new Error(`Unsupported social platform: ${platform}`);
    }
    return publisher;
  }

  has(platform: string): platform is SocialPlatformType {
    return platform in this.map;
  }

  listCapabilities(): PlatformCapability[] {
    return Object.values(this.map).map((p) => ({
      platform: p.platform,
      requiresPublicHttpsUrl: p.requiresPublicHttpsUrl,
      maxImagesPerPost: p.maxImagesPerPost,
      maxCaptionLength: p.maxCaptionLength,
      supportsCancelRemoteSchedule: typeof p.cancelRemoteSchedule === "function",
    }));
  }
}
