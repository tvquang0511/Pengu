import { Module } from "@nestjs/common";
import { QueueModule } from "../../queue/queue.module.js";
import { ComicsController } from "./comics.controller.js";
import { ComicsService } from "./comics.service.js";

@Module({
  imports: [QueueModule],
  controllers: [ComicsController],
  providers: [ComicsService],
  exports: [ComicsService],
})
export class ComicsModule {}
