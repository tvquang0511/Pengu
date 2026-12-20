export type ComicStatus =
  | "DRAFT"
  | "QUEUED"
  | "GENERATING"
  | "NEEDS_REVIEW"
  | "APPROVED"
  | "FAILED";

export type WorkflowStatus =
  | "PENDING"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export interface DialogueLineDto {
  speaker: string;
  text: string;
  position?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
}

export interface PanelCharacterInputDto {
  characterId?: string;
  characterName?: string;
  action?: string | null;
  expression?: string | null;
}

export interface StoryboardPanelDraftDto {
  panelNumber: number;
  sceneDescription: string;
  actionDescription?: string;
  expressionDescription?: string;
  cameraAngle?: string;
  background?: string;
  narration?: string | null;
  dialogue?: DialogueLineDto[];
  characters?: PanelCharacterInputDto[];
}

export interface UpdateStoryboardPanelsDto {
  layoutType?: "VERTICAL" | "GRID" | "CAROUSEL";
  panels: StoryboardPanelDraftDto[];
}

export interface CreateComicDto {
  storyId: string;
  artStyleId?: string;
  direction?: string;
  title?: string;
  targetPanelCount?: number;
  autoGenerateStoryboard?: boolean;
}

export interface CreateComicResponseDto {
  comicId: string;
  workflowId: string | null;
  status: ComicStatus | WorkflowStatus | string;
}

export interface ComicResponseDto {
  id: string;
  storyId: string;
  artStyleId: string;
  direction?: string;
  title: string;
  status: ComicStatus | string;
  createdAt: string;
  updatedAt: string;
  story?: {
    id: string;
    title: string;
  };
  artStyle?: {
    id: string;
    name: string;
    slug: string;
    visualRules?: Record<string, unknown> | null;
  };
  workflows?: Array<{
    id: string;
    status: WorkflowStatus | string;
    currentStep?: string | null;
    createdAt: string;
  }>;
  versions?: Array<{
    id: string;
    versionNumber: number;
    totalPanels: number;
    layoutType: string;
    panels?: Array<{
      id: string;
      status: string;
      assets?: Array<{
        id: string;
        type: string;
      }>;
    }>;
  }>;
}

export type ComicLibraryStageDto =
  | "RENDERED"
  | "ARTWORK_ONLY"
  | "STORYBOARD_ONLY"
  | "NOT_STARTED";

export interface ComicLibraryItemDto {
  comic: Pick<
    ComicResponseDto,
    | "id"
    | "storyId"
    | "artStyleId"
    | "direction"
    | "title"
    | "status"
    | "createdAt"
    | "updatedAt"
    | "story"
    | "artStyle"
    | "workflows"
  >;
  displayVersionId: string | null;
  displayVersionNumber: number | null;
  versionCount: number;
  totalPanels: number;
  generatedCount: number;
  renderedCount: number;
  thumbnailAssetId: string | null;
  recommendedHref: string;
}

export interface ComicLibraryResponseDto {
  items: ComicLibraryItemDto[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  stageCounts: Record<ComicLibraryStageDto, number>;
}

export interface WorkflowResponseDto {
  id: string;
  comicId: string;
  status: WorkflowStatus | string;
  currentStep?: string | null;
  input?: Record<string, unknown>;
  result?: Record<string, unknown> | null;
  error?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PanelAssetDetail {
  id: string;
  type: string;
  storageKey: string;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
  isSelected: boolean;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface PanelGenerationJobDetail {
  id: string;
  provider: string;
  modelName: string;
  status: string;
  attemptNumber: number;
  estimatedCost?: string | number | null;
  actualCost?: string | number | null;
}

export interface ComicPanelDetail {
  id: string;
  panelNumber: number;
  sceneDescription?: string | null;
  actionDescription?: string | null;
  expressionDescription?: string | null;
  cameraAngle?: string | null;
  background?: string | null;
  narration?: string | null;
  dialogue?: DialogueLineDto[];
  imagePrompt?: string | null;
  status: string;
  assets?: PanelAssetDetail[];
  generationJobs?: PanelGenerationJobDetail[];
  characters?: Array<{
    characterId: string;
    action?: string | null;
    expression?: string | null;
    character: {
      id: string;
      name: string;
    };
  }>;
}

export interface ComicVersionDetail {
  id: string;
  versionNumber: number;
  totalPanels: number;
  layoutType: string;
  panels: ComicPanelDetail[];
}

export interface CharacterReferenceDetail {
  id: string;
  storageKey: string;
  referenceType?: string;
  isPrimary?: boolean;
}

export interface ComicDetailResponse extends Omit<ComicResponseDto, "versions"> {
  story?: {
    id: string;
    title: string;
    characters?: Array<{
      id: string;
      name: string;
      description?: string | null;
      references?: CharacterReferenceDetail[];
    }>;
  };
  versions?: ComicVersionDetail[];
}

export interface ExtensionJobPayload {
  jobVersion: string;
  apiBaseUrl: string;
  comicId: string;
  comicTitle: string;
  versionId: string;
  versionNumber: number;
  artStyleName: string;
  styleReferenceUrl?: string | null;
  pacing: {
    beforeSubmitDelayMs: [number, number];
    betweenPanelsDelayMs: [number, number];
    generationTimeoutMs: number;
  };
  panels: Array<{
    panelId: string;
    panelNumber: number;
    narration: string;
    turnPrompt: string;
  }>;
}

export interface PublishPackageResponse {
  comicId: string;
  comicVersionId: string;
  versionNumber: number;
  title: string;
  caption: string;
  hashtags: string[];
  totalPages: number;
  publishable: boolean;
  pages: Array<{
    id: string;
    pageNumber: number;
    width?: number | null;
    height?: number | null;
  }>;
}
