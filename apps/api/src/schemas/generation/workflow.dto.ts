import { WorkflowStatus } from "../comic/comic-status.js";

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
