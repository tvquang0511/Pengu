import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { Redis } from "ioredis";
import { ComicQueueService } from "./comic-queue.service.js";
import { ComicGenerationProcessor } from "./comic-generation.processor.js";

@Module({
  imports: [
    BullModule.forRoot({
      connection: new Redis({
        host: process.env.REDIS_HOST ?? "localhost",
        port: Number(process.env.REDIS_PORT ?? 6379),
        maxRetriesPerRequest: null,
      }),
    }),
    BullModule.registerQueue({
      name: "comic-generation",
    }),
  ],
  providers: [ComicQueueService, ComicGenerationProcessor],
  exports: [BullModule, ComicQueueService],
})
export class QueueModule {}
