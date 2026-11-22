import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import type { RequestedImageProvider } from "../modules/images/image-generation.service.js";

export interface GenerateCharacterSheetJobPayload {
  type: "character-sheet";
  characterId: string;
  provider?: RequestedImageProvider;
}

export interface GeneratePanelImageJobPayload {
  type: "panel-image";
  panelId: string;
  workflowRunId?: string;
  promptOverride?: string;
  provider?: RequestedImageProvider;
}

export type ImageJobPayload =
  | GenerateCharacterSheetJobPayload
  | GeneratePanelImageJobPayload;

@Injectable()
export class ImageQueueService {
  constructor(
    @InjectQueue("image-generation")
    private readonly queue: Queue,
  ) {}

  async enqueueCharacterSheet(
    characterId: string,
    provider: RequestedImageProvider = "auto",
  ) {
    return this.queue.add(
      "generate-character-sheet",
      {
        type: "character-sheet",
        characterId,
        provider,
      } satisfies GenerateCharacterSheetJobPayload,
      {
        jobId: `char-sheet-${characterId}-${Date.now()}`,
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: { age: 86400 },
        removeOnFail: { age: 604800 },
      },
    );
  }

  async enqueuePanelImage(
    panelId: string,
    options?: {
      workflowRunId?: string;
      promptOverride?: string;
      provider?: RequestedImageProvider;
    },
  ) {
    return this.queue.add(
      "generate-panel-image",
      {
        type: "panel-image",
        panelId,
        workflowRunId: options?.workflowRunId,
        promptOverride: options?.promptOverride,
        provider: options?.provider ?? "auto",
      } satisfies GeneratePanelImageJobPayload,
      {
        jobId: `panel-img-${panelId}-${Date.now()}`,
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: { age: 86400 },
        removeOnFail: { age: 604800 },
      },
    );
  }
}
