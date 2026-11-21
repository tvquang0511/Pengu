import { Injectable } from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { Queue } from "bullmq";

export interface CreateComicJobPayload {
  comicId: string;
  workflowId: string;
  targetPanelCount: number;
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
    targetPanelCount = 6,
  ) {
    return this.queue.add(
      "create-comic",
      {
        comicId,
        workflowId,
        targetPanelCount,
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
