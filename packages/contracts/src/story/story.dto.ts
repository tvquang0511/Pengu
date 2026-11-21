import { z } from "zod";
import { StoryStatus } from "../comic/comic-status.js";

export const CreateStorySchema = z.object({
  title: z.string().min(1, "Title is required").max(500),
  originalText: z.string().min(1, "Story content is required"),
  sourceUrl: z.string().url().optional().or(z.literal("")),
  sourceTitle: z.string().max(500).optional(),
  summary: z.string().optional(),
  coreConflict: z.string().optional(),
  ending: z.string().optional(),
  language: z.string().max(10).default("vi"),
});

export type CreateStoryDto = z.infer<typeof CreateStorySchema>;

export interface StoryResponseDto {
  id: string;
  title: string;
  sourceUrl?: string | null;
  sourceTitle?: string | null;
  originalText?: string | null;
  summary?: string | null;
  coreConflict?: string | null;
  ending?: string | null;
  language: string;
  status: StoryStatus | string;
  createdAt: string;
  updatedAt: string;
}
