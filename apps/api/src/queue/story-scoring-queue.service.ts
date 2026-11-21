import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import type { RequestedLlmProvider } from "../modules/ai/ai.service.js";

export interface ScoreStoryJobPayload {
  storyId: string;
  provider?: RequestedLlmProvider;
}

@Injectable()
export class StoryScoringQueueService {
  constructor(
    @InjectQueue("story-scoring")
    private readonly queue: Queue,
  ) {}

  async enqueue(storyId: string, provider: RequestedLlmProvider = "auto") {
    return this.queue.add(
      "score-story",
      {
        storyId,
        provider,
      } satisfies ScoreStoryJobPayload,
      {
        jobId: `score-story-${storyId}-${Date.now()}`,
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
