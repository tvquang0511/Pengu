import { Module, forwardRef } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { ImagesModule } from "../modules/images/images.module.js";
import { createBullRedisConnection } from "./bullmq.config.js";
import { ComicQueueService } from "./comic-queue.service.js";
import { ComicGenerationProcessor } from "./comic-generation.processor.js";
import { StoryAdaptationQueueService } from "./story-adaptation-queue.service.js";
import { StoryAdaptationProcessor } from "./story-adaptation.processor.js";
import { StoryScoringQueueService } from "./story-scoring-queue.service.js";
import { StoryScoringProcessor } from "./story-scoring.processor.js";
import { ImageQueueService } from "./image-queue.service.js";
import { ImageGenerationProcessor } from "./image-generation.processor.js";

@Module({
  imports: [
    forwardRef(() => ImagesModule),
    BullModule.forRoot({
      connection: createBullRedisConnection(),
    }),
    BullModule.registerQueue(
      {
        name: "comic-generation",
      },
      {
        name: "story-adaptation",
      },
      {
        name: "story-scoring",
      },
      {
        name: "image-generation",
      },
    ),
  ],
  providers: [
    ComicQueueService,
    ComicGenerationProcessor,
    StoryAdaptationQueueService,
    StoryAdaptationProcessor,
    StoryScoringQueueService,
    StoryScoringProcessor,
    ImageQueueService,
    ImageGenerationProcessor,
  ],
  exports: [
    BullModule,
    ComicQueueService,
    StoryAdaptationQueueService,
    StoryScoringQueueService,
    ImageQueueService,
  ],
})
export class QueueModule {}
