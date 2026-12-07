export type SocialPlatformType = "FACEBOOK" | "INSTAGRAM" | "TIKTOK";

export interface SocialPublishRequest {
  externalAccountId: string;
  accessToken: string;
  caption: string;
  imageUrls: string[];
  scheduledAt?: Date | null;
}

export interface SocialPublishResult {
  remotePostId: string;
  remoteUrl: string | null;
  nativeScheduled?: boolean;
  metadata?: Record<string, unknown>;
}

export interface SocialPublisher {
  readonly platform: SocialPlatformType;
  publish(request: SocialPublishRequest): Promise<SocialPublishResult>;
}
