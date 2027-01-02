import type {
  SocialAccountDto,
  SocialAuthStatusDto,
  SocialChannelGroupDto,
  SocialPlatformDto,
  SocialProviderAppDto,
  SocialPublishJobDto,
} from "@/features/social/types";
import { request } from "@/shared/api/client";

export const socialApi = {
  getSocialAuthStatus: () =>
    request<SocialAuthStatusDto>("/social/auth/status"),

  getMetaAuthUrl: () =>
    request<{ url: string; redirectUri: string }>("/social/auth/meta/url"),

  getSocialAccounts: (params?: {
    platform?: SocialPlatformDto;
    channelGroupId?: string;
    includeInactive?: boolean;
  }) => {
    const query = new URLSearchParams();
    if (params?.platform) query.set("platform", params.platform);
    if (params?.channelGroupId)
      query.set("channelGroupId", params.channelGroupId);
    if (params?.includeInactive) query.set("includeInactive", "true");
    const qs = query.toString();
    return request<SocialAccountDto[]>(
      `/social/accounts${qs ? `?${qs}` : ""}`,
    );
  },

  connectManualSocialAccount: (payload: {
    platform: SocialPlatformDto;
    displayName: string;
    label?: string | null;
    externalAccountId: string;
    accessToken: string;
    parentExternalId?: string | null;
    channelGroupId?: string | null;
    brandKitId?: string | null;
    signatureFooter?: string | null;
    defaultHashtags?: string[];
    preferredSlots?: string[];
    timezone?: string;
    maxPostsPerDay?: number;
    metadata?: Record<string, unknown>;
  }) =>
    request<SocialAccountDto>("/social/accounts/manual", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateSocialAccount: (
    id: string,
    payload: {
      displayName?: string;
      label?: string | null;
      accessToken?: string;
      channelGroupId?: string | null;
      brandKitId?: string | null;
      signatureFooter?: string | null;
      defaultHashtags?: string[];
      preferredSlots?: string[];
      timezone?: string;
      maxPostsPerDay?: number;
      isActive?: boolean;
      metadata?: Record<string, unknown>;
    },
  ) =>
    request<SocialAccountDto>(`/social/accounts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  testSocialAccount: (id: string) =>
    request<{
      ok: boolean;
      error: string | null;
      healthStatus: string;
      account: SocialAccountDto;
    }>(`/social/accounts/${id}/test`, {
      method: "POST",
    }),

  deleteSocialAccount: (id: string) =>
    request<{ deletedId: string }>(`/social/accounts/${id}`, {
      method: "DELETE",
    }),

  // ── Channel Groups ──────────────────────────────────────────────

  getSocialGroups: () => request<SocialChannelGroupDto[]>("/social/groups"),

  createSocialGroup: (payload: {
    name: string;
    description?: string | null;
    brandKitId?: string | null;
    staggerMinutes?: number;
    isDefault?: boolean;
  }) =>
    request<SocialChannelGroupDto>("/social/groups", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateSocialGroup: (
    id: string,
    payload: {
      name?: string;
      description?: string | null;
      brandKitId?: string | null;
      staggerMinutes?: number;
      isDefault?: boolean;
    },
  ) =>
    request<SocialChannelGroupDto>(`/social/groups/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteSocialGroup: (id: string) =>
    request<{ deletedId: string }>(`/social/groups/${id}`, {
      method: "DELETE",
    }),

  // ── Provider OAuth Apps (DB) ────────────────────────────────────

  getSocialProviderApps: () =>
    request<SocialProviderAppDto[]>("/social/provider-apps"),

  upsertSocialProviderApp: (payload: {
    platform: SocialPlatformDto;
    appId: string;
    appSecret?: string;
    redirectUri?: string | null;
    scopes?: string[];
    isEnabled?: boolean;
    scopeOwner?: "system" | "owner";
  }) =>
    request<SocialProviderAppDto>("/social/provider-apps", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteSocialProviderApp: (
    platform: SocialPlatformDto,
    scopeOwner: "system" | "owner" = "system",
  ) =>
    request<{ deletedId: string; platform: SocialPlatformDto }>(
      `/social/provider-apps/${platform}?scopeOwner=${scopeOwner}`,
      { method: "DELETE" },
    ),

  // ── Publish Jobs ────────────────────────────────────────────────

  createComicSocialPublishJobs: (
    comicId: string,
    payload: {
      versionId?: string;
      accountIds?: string[];
      channelGroupId?: string;
      caption?: string;
      captionsByPlatform?: Partial<Record<SocialPlatformDto, string>>;
      scheduledAt?: string | null;
      staggerMinutes?: number;
      useNextPreferredSlot?: boolean;
      useMetaNativeSchedule?: boolean;
      overflowStrategy?: "SPLIT_PARTS" | "TRUNCATE";
      forceRepublish?: boolean;
    },
  ) =>
    request<{
      batchId: string;
      comicId: string;
      comicVersionId: string;
      queuedCount: number;
      jobs: SocialPublishJobDto[];
    }>(`/comics/${comicId}/social-publish`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getComicSocialPublishJobs: (comicId: string) =>
    request<SocialPublishJobDto[]>(`/comics/${comicId}/social-publish/jobs`),

  getAllSocialPublishJobs: (params?: {
    status?: string;
    platform?: SocialPlatformDto;
    socialAccountId?: string;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.status && params.status !== "ALL")
      query.set("status", params.status);
    if (params?.platform) query.set("platform", params.platform);
    if (params?.socialAccountId)
      query.set("socialAccountId", params.socialAccountId);
    if (params?.limit) query.set("limit", String(params.limit));
    const qs = query.toString();
    return request<SocialPublishJobDto[]>(
      `/social/publish-jobs${qs ? `?${qs}` : ""}`,
    );
  },

  updateSocialPublishJob: (
    jobId: string,
    payload: {
      scheduledAt?: string | null;
      caption?: string;
      status?: "CANCELLED";
    },
  ) =>
    request<SocialPublishJobDto>(`/social/publish-jobs/${jobId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  retrySocialPublishJob: (jobId: string) =>
    request<{ publishJobId: string; status: string }>(
      `/social/publish-jobs/${jobId}/retry`,
      { method: "POST" },
    ),
};
