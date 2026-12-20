import { z } from "zod";
import { StoryDirectionEnum } from "../../modules/comics/directions/story-direction.types.js";
import { ComicStatus, WorkflowStatus } from "./comic-status.js";

export const CreateComicSchema = z.object({
  storyId: z.string().uuid(),
  artStyleId: z.string().uuid().optional(),
  direction: StoryDirectionEnum.optional().default("CHARACTER_COMIC"),
  title: z.string().min(1).max(500).optional(),
  targetPanelCount: z.number().int().min(1).max(30).default(6),
});

export type CreateComicDto = z.infer<typeof CreateComicSchema>;

export interface CreateComicResponseDto {
  comicId: string;
  workflowId: string;
  status: ComicStatus | WorkflowStatus | string;
}

export interface ArtStyleResponseDto {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  isDefault: boolean;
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
  };
  workflows?: Array<{
    id: string;
    status: WorkflowStatus | string;
    currentStep?: string | null;
    createdAt: string;
  }>;
}
