import { Global, Module, forwardRef } from "@nestjs/common";
import { QueueModule } from "../../queue/queue.module.js";
import { ComicRendererService } from "./comic-renderer.service.js";
import { ImageGenerationService } from "./image-generation.service.js";
import { ImagesController } from "./images.controller.js";
import { PromptBuilderService } from "./prompt-builder.service.js";
import { FallbackSvgImageProvider } from "./providers/fallback-svg-image.provider.js";
import { GeminiImageProvider } from "./providers/gemini-image.provider.js";
import { OpenAiImageProvider } from "./providers/openai-image.provider.js";
import { StorageService } from "./storage.service.js";

@Global()
@Module({
  imports: [forwardRef(() => QueueModule)],
  controllers: [ImagesController],
  providers: [
    StorageService,
    PromptBuilderService,
    GeminiImageProvider,
    OpenAiImageProvider,
    FallbackSvgImageProvider,
    ImageGenerationService,
    ComicRendererService,
  ],
  exports: [
    StorageService,
    PromptBuilderService,
    ImageGenerationService,
    ComicRendererService,
  ],
})
export class ImagesModule {}
