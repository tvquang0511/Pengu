import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ComicRendererService,
  type RenderLayoutMode,
} from "./comic-renderer.service.js";

@ApiTags("Comic Renderer")
@Controller()
export class RendererController {
  constructor(private readonly comicRenderer: ComicRendererService) {}

  @Post("comics/:id/versions/:versionId/render")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Render complete comic pages (PNG 1080x1350) with SVG Vietnamese speech bubbles & narration via Sharp",
  })
  renderComicVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body() body?: { layoutMode?: RenderLayoutMode; skipTextOverlay?: boolean },
  ) {
    return this.comicRenderer.renderComicVersion({
      comicId: id,
      versionId,
      layoutMode: body?.layoutMode,
      skipTextOverlay: Boolean(body?.skipTextOverlay),
    });
  }
}
