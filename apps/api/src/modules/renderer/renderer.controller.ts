import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  extractIdempotencyKey,
  IdempotencyService,
} from "../../core/idempotency/idempotency.service.js";
import {
  ComicRendererService,
  type RenderLayoutMode,
} from "./comic-renderer.service.js";

@ApiTags("Comic Renderer")
@Controller()
export class RendererController {
  constructor(
    private readonly comicRenderer: ComicRendererService,
    @Optional() private readonly idempotency?: IdempotencyService,
  ) {}

  @Post("comics/:id/versions/:versionId/render")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Render complete comic pages (PNG 1080x1350) with SVG Vietnamese speech bubbles & narration via Sharp",
  })
  renderComicVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body()
    body?: {
      layoutMode?: RenderLayoutMode;
      skipTextOverlay?: boolean;
      idempotencyKey?: string;
    },
    @Headers() headers?: Record<string, string | string[] | undefined>,
  ) {
    const run = () =>
      this.comicRenderer.renderComicVersion({
        comicId: id,
        versionId,
        layoutMode: body?.layoutMode,
        skipTextOverlay: Boolean(body?.skipTextOverlay),
      });

    const key = extractIdempotencyKey(headers, body);
    if (this.idempotency && key) {
      return this.idempotency.execute({
        key,
        scope: "render_version",
        payload: {
          comicId: id,
          versionId,
          layoutMode: body?.layoutMode,
          skipTextOverlay: Boolean(body?.skipTextOverlay),
        },
        handler: run,
      });
    }
    return run();
  }
}
