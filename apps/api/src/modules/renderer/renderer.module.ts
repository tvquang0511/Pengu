import { Module } from "@nestjs/common";
import { ComicRendererService } from "./comic-renderer.service.js";
import { RendererController } from "./renderer.controller.js";

@Module({
  controllers: [RendererController],
  providers: [ComicRendererService],
  exports: [ComicRendererService],
})
export class RendererModule {}
