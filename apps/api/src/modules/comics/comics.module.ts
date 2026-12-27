import { Module } from "@nestjs/common";
import { QueueModule } from "../../queue/queue.module.js";
import { ArtStylesController } from "./art-styles.controller.js";
import { ArtStylesService } from "./art-styles.service.js";
import { ComicVersionsService } from "./comic-versions.service.js";
import { ComicsController } from "./comics.controller.js";
import { ComicsService } from "./comics.service.js";
import { StoryboardLinterService } from "./linter/storyboard-linter.service.js";

@Module({
  imports: [QueueModule],
  controllers: [ComicsController, ArtStylesController],
  providers: [
    ComicsService,
    ComicVersionsService,
    ArtStylesService,
    StoryboardLinterService,
  ],
  exports: [
    ComicsService,
    ComicVersionsService,
    ArtStylesService,
    StoryboardLinterService,
  ],
})
export class ComicsModule {}
