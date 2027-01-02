import { artStylesApi } from "@/features/art-styles/api/art-styles.api";
import { comicsApi } from "@/features/comics/api/comics.api";
import { imagesApi } from "@/features/comics/api/images.api";
import { discoveryApi } from "@/features/discovery/api/discovery.api";
import { settingsApi } from "@/features/settings/api/settings.api";
import { socialApi } from "@/features/social/api/social.api";
import { storiesApi } from "@/features/stories/api/stories.api";

export {
  API_BASE_URL,
  ApiError,
  downloadFileFromApi,
  request,
} from "@/shared/api/client";
export type {
  CharacterReferenceDetail,
  ComicDetailResponse,
  ComicPanelDetail,
  ComicVersionDetail,
  PanelAssetDetail,
  PanelGenerationJobDetail,
} from "@/features/comics/types";
export type {
  ExtensionJobPayload,
  PublishPackageResponse,
} from "@/features/comics/types";
export type {
  PlatformCapabilityDto,
  PublishJobStatusDto,
  SocialAccountDto,
  SocialAuthStatusDto,
  SocialChannelGroupDto,
  SocialHealthStatusDto,
  SocialPlatformDto,
  SocialProviderAppDto,
  SocialPublishJobDto,
} from "@/features/social/types";
export {
  artStylesApi,
  comicsApi,
  discoveryApi,
  imagesApi,
  settingsApi,
  socialApi,
  storiesApi,
};

export const apiClient = {
  ...discoveryApi,
  ...settingsApi,
  ...storiesApi,
  ...comicsApi,
  ...artStylesApi,
  ...imagesApi,
  ...socialApi,
};
