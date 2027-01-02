export type SocialPlatformDto =
  | "FACEBOOK"
  | "INSTAGRAM"
  | "TIKTOK"
  | "TELEGRAM"
  | "WEBHOOK";

export type SocialHealthStatusDto =
  | "HEALTHY"
  | "EXPIRING_SOON"
  | "EXPIRED"
  | "ERROR";

export interface PlatformCapabilityDto {
  platform: SocialPlatformDto;
  requiresPublicHttpsUrl: boolean;
  maxImagesPerPost: number;
  maxCaptionLength: number;
  supportsCancelRemoteSchedule: boolean;
}

export interface SocialAuthStatusDto {
  meta: {
    configured: boolean;
    source: "DB_OWNER" | "DB_SYSTEM" | "ENV" | "NONE";
    appId: string | null;
    redirectUri: string;
    scopes: string[];
  };
  capabilities: PlatformCapabilityDto[];
}

export interface SocialChannelGroupDto {
  id: string;
  ownerId: string;
  name: string;
  description?: string | null;
  brandKitId?: string | null;
  staggerMinutes: number;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
  accounts?: Array<{
    id: string;
    platform: SocialPlatformDto;
    displayName: string;
    label?: string | null;
    healthStatus?: string;
  }>;
}

export interface SocialAccountDto {
  id: string;
  ownerId?: string;
  platform: SocialPlatformDto;
  displayName: string;
  label?: string | null;
  externalAccountId: string;
  parentExternalId?: string | null;
  avatarUrl?: string | null;
  tokenExpiresAt?: string | null;
  scopes?: string[];
  channelGroupId?: string | null;
  channelGroup?: {
    id: string;
    name: string;
    staggerMinutes: number;
  } | null;
  brandKitId?: string | null;
  signatureFooter?: string | null;
  defaultHashtags?: string[];
  preferredSlots?: string[];
  timezone?: string;
  maxPostsPerDay?: number;
  healthStatus?: SocialHealthStatusDto | string;
  lastHealthCheckedAt?: string | null;
  lastHealthError?: string | null;
  postsToday?: number;
  isActive: boolean;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt?: string;
}

export interface SocialProviderAppDto {
  id: string;
  ownerId: string;
  platform: SocialPlatformDto;
  appId: string;
  redirectUri?: string | null;
  scopes: string[];
  isEnabled: boolean;
  hasSecret: boolean;
  scopeOwner: "system" | "owner";
  updatedAt: string;
}

export type PublishJobStatusDto =
  | "SCHEDULED"
  | "QUEUED"
  | "PUBLISHING"
  | "PUBLISHED"
  | "FAILED"
  | "CANCELLED";

export interface SocialPublishJobDto {
  id: string;
  ownerId?: string;
  batchId?: string | null;
  comicId: string;
  comicVersionId: string;
  socialAccountId: string;
  platform: SocialPlatformDto;
  caption: string;
  scheduledAt?: string | null;
  status: PublishJobStatusDto;
  retryCount?: number;
  remotePostId?: string | null;
  remoteUrl?: string | null;
  error?: string | null;
  metadata?: Record<string, unknown>;
  publishedAt?: string | null;
  createdAt: string;
  comic?: {
    id: string;
    title: string;
  };
  socialAccount?: {
    id: string;
    platform: SocialPlatformDto;
    displayName: string;
    label?: string | null;
    externalAccountId: string;
  };
}
