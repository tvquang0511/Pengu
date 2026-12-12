export type SocialPlatformDto = "FACEBOOK" | "INSTAGRAM" | "TIKTOK";

export interface SocialAccountDto {
  id: string;
  platform: SocialPlatformDto;
  displayName: string;
  externalAccountId: string;
  parentExternalId?: string | null;
  avatarUrl?: string | null;
  tokenExpiresAt?: string | null;
  isActive: boolean;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface SocialPublishJobDto {
  id: string;
  comicId: string;
  comicVersionId: string;
  socialAccountId: string;
  platform: SocialPlatformDto;
  caption: string;
  scheduledAt?: string | null;
  status: "SCHEDULED" | "PUBLISHING" | "PUBLISHED" | "FAILED" | "CANCELLED";
  remotePostId?: string | null;
  remoteUrl?: string | null;
  error?: string | null;
  metadata?: Record<string, unknown>;
  publishedAt?: string | null;
  createdAt: string;
  socialAccount?: {
    id: string;
    platform: SocialPlatformDto;
    displayName: string;
    externalAccountId: string;
  };
}
