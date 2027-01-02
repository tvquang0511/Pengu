export type SocialPlatformType =
  | "FACEBOOK"
  | "INSTAGRAM"
  | "TIKTOK"
  | "TELEGRAM"
  | "WEBHOOK";

export interface RenderedSlideMedia {
  pageNumber: number;
  storageKey: string;
  publicUrl: string | null;
}

export interface SocialPublishRequest {
  externalAccountId: string;
  accessToken: string;
  caption: string;
  /** Preferred rich slide list (supports both local storageKey and public HTTPS URL) */
  slides?: RenderedSlideMedia[];
  /** Backward-compatible public URL list */
  imageUrls?: string[];
  scheduledAt?: Date | null;
  /** When true on supported platforms (e.g. Facebook), delegates schedule to remote platform */
  useNativeSchedule?: boolean;
  /** Behavior when slides exceed platform maxImagesPerPost */
  overflowStrategy?: "SPLIT_PARTS" | "TRUNCATE";
  metadata?: Record<string, unknown>;
}

export interface SocialPublishResult {
  remotePostId: string;
  remoteUrl: string | null;
  nativeScheduled?: boolean;
  metadata?: Record<string, unknown>;
}

export interface SocialConnectionTestRequest {
  externalAccountId: string;
  accessToken: string;
  metadata?: Record<string, unknown>;
}

export interface SocialConnectionTestResult {
  ok: boolean;
  displayName?: string;
  expiresAt?: Date | null;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface SocialPublisher {
  readonly platform: SocialPlatformType;
  readonly requiresPublicHttpsUrl: boolean;
  readonly maxImagesPerPost: number;
  readonly maxCaptionLength: number;

  publish(request: SocialPublishRequest): Promise<SocialPublishResult>;

  cancelRemoteSchedule?(input: {
    remotePostId: string;
    accessToken: string;
  }): Promise<void>;

  testConnection(
    input: SocialConnectionTestRequest,
  ): Promise<SocialConnectionTestResult>;
}

export function resolveSlideUrls(request: SocialPublishRequest): string[] {
  if (request.slides && request.slides.length > 0) {
    return request.slides
      .map((s) => s.publicUrl)
      .filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u)));
  }
  return (request.imageUrls ?? []).filter((u) => /^https?:\/\//i.test(u));
}
