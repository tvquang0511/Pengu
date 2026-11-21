import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { Redis } from "ioredis";
import { ComicQueueService } from "./comic-queue.service.js";
import { ComicGenerationProcessor } from "./comic-generation.processor.js";
import { StoryAdaptationQueueService } from "./story-adaptation-queue.service.js";
import { StoryAdaptationProcessor } from "./story-adaptation.processor.js";

@Module({
  imports: [
    BullModule.forRoot({
      connection: new Redis({
        host: process.env.REDIS_HOST ?? "localhost",
        port: Number(process.env.REDIS_PORT ?? 6379),
        maxRetriesPerRequest: null,
      }),
    }),
    BullModule.registerQueue(
      {
        name: "comic-generation",
      },
      {
        name: "story-adaptation",
      },
    ),
  ],
  providers: [
    ComicQueueService,
    ComicGenerationProcessor,
    StoryAdaptationQueueService,
    StoryAdaptationProcessor,
  ],
  exports: [BullModule, ComicQueueService, StoryAdaptationQueueService],
})
export class QueueModule {}
