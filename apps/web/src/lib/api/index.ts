import { comicsApi } from "./comics.api";
import { discoveryApi } from "./discovery.api";
import { imagesApi } from "./images.api";
import { socialApi } from "./social.api";
import { storiesApi } from "./stories.api";

export {
  API_BASE_URL,
  ApiError,
  downloadFileFromApi,
  request,
} from "./client";
export type {
  CharacterReferenceDetail,
  ComicDetailResponse,
  ComicPanelDetail,
  ComicVersionDetail,
  PanelAssetDetail,
  PanelGenerationJobDetail,
} from "./comics.api";
export type {
  ExtensionJobPayload,
  PublishPackageResponse,
} from "./images.api";
export type {
  SocialAccountDto,
  SocialPlatformDto,
  SocialPublishJobDto,
} from "./social.api";
export { comicsApi, discoveryApi, imagesApi, socialApi, storiesApi };

export const apiClient = {
  ...discoveryApi,
  ...storiesApi,
  ...comicsApi,
  ...imagesApi,
  ...socialApi,
};
