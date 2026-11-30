import { Global, Module, forwardRef } from "@nestjs/common";
import { QueueModule } from "../../queue/queue.module.js";
import { ComicRendererService } from "./comic-renderer.service.js";
import { ImageGenerationService } from "./image-generation.service.js";
import { ImagesController } from "./images.controller.js";
import { PanelUploadService } from "./panel-upload.service.js";
import { PromptBuilderService } from "./prompt-builder.service.js";
import { CloudflareImageProvider } from "./providers/cloudflare-image.provider.js";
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
    CloudflareImageProvider,
    GeminiImageProvider,
    OpenAiImageProvider,
    FallbackSvgImageProvider,
    ImageGenerationService,
    PanelUploadService,
    ComicRendererService,
  ],
  exports: [
    StorageService,
    PromptBuilderService,
    ImageGenerationService,
    PanelUploadService,
    ComicRendererService,
  ],
})
export class ImagesModule {}
