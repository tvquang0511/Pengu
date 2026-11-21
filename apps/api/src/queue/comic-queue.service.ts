import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import type { RequestedLlmProvider } from "../modules/ai/ai.service.js";

export interface CreateComicJobPayload {
  comicId: string;
  workflowId: string;
  targetPanelCount: number;
  provider?: RequestedLlmProvider;
}

@Injectable()
export class ComicQueueService {
  constructor(
    @InjectQueue("comic-generation")
    private readonly queue: Queue,
  ) {}

  async enqueue(
    comicId: string,
    workflowId: string,
    targetPanelCount = 12,
    provider: RequestedLlmProvider = "auto",
  ) {
    return this.queue.add(
      "create-comic",
      {
        comicId,
        workflowId,
        targetPanelCount,
        provider,
      } satisfies CreateComicJobPayload,
      {
        jobId: `comic-${comicId}-${workflowId}`,
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 2000,
        },
        removeOnComplete: {
          age: 86400,
        },
        removeOnFail: {
          age: 604800,
        },
      },
    );
  }
}
