import type {
  SocialAccountDto,
  SocialPublishJobDto,
} from "@/features/social/types";
import { request } from "@/shared/api/client";

export const socialApi = {
  getSocialAuthStatus: () =>
    request<{
      meta: {
        configured: boolean;
        redirectUri: string;
        scopes: string[];
      };
    }>("/social/auth/status"),

  getMetaAuthUrl: () =>
    request<{ url: string; redirectUri: string }>("/social/auth/meta/url"),

  getSocialAccounts: () => request<SocialAccountDto[]>("/social/accounts"),

  connectManualSocialAccount: (payload: {
    platform: "FACEBOOK" | "INSTAGRAM";
    displayName: string;
    externalAccountId: string;
    accessToken: string;
    parentExternalId?: string;
  }) =>
    request<SocialAccountDto>("/social/accounts/manual", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteSocialAccount: (id: string) =>
    request<{ deletedId: string }>(`/social/accounts/${id}`, {
      method: "DELETE",
    }),

  createComicSocialPublishJobs: (
    comicId: string,
    payload: {
      versionId?: string;
      accountIds: string[];
      caption?: string;
      scheduledAt?: string | null;
    },
  ) =>
    request<{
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

  retrySocialPublishJob: (jobId: string) =>
    request<{ publishJobId: string; status: string }>(
      `/social/publish-jobs/${jobId}/retry`,
      { method: "POST" },
    ),
};
