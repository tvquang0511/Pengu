import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";
import type { RequestedLlmProvider } from "../modules/ai/ai.service.js";

import type { StoryDirectionId } from "../modules/comics/directions/story-direction.types.js";

export interface AdaptStoryJobPayload {
  storyId: string;
  provider: RequestedLlmProvider;
  tone?: string;
  targetPanelCount: number;
  direction?: StoryDirectionId;
}

@Injectable()
export class StoryAdaptationQueueService {
  constructor(
    @InjectQueue("story-adaptation")
    private readonly queue: Queue,
  ) {}

  async enqueue(payload: AdaptStoryJobPayload) {
    return this.queue.add("adapt-story", payload, {
      jobId: `adapt-story-${payload.storyId}-${Date.now()}`,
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
    });
  }
}
