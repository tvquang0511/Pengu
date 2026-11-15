import { z } from "zod";
import { ComicStatus, WorkflowStatus } from "./comic-status.js";

export const CreateComicSchema = z.object({
  storyId: z.string().uuid(),
  artStyleId: z.string().uuid(),
  targetPanelCount: z.number().int().min(1).max(12).default(6),
});

export type CreateComicDto = z.infer<typeof CreateComicSchema>;

export interface CreateComicResponseDto {
  comicId: string;
  workflowId: string;
  status: ComicStatus | WorkflowStatus | string;
}
