import { Module } from "@nestjs/common";
import { QueueModule } from "../../queue/queue.module.js";
import { StoriesController } from "./stories.controller.js";
import { StoriesService } from "./stories.service.js";

@Module({
  imports: [QueueModule],
  controllers: [StoriesController],
  providers: [StoriesService],
  exports: [StoriesService],
})
export class StoriesModule {}
