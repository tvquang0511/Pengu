import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from "@nestjs/common";
import { ApiBody, ApiOperation, ApiParam, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { PrismaService } from "../../database/prisma.service.js";
import { ImageQueueService } from "../../queue/image-queue.service.js";
import {
  ComicRendererService,
  type RenderLayoutMode,
} from "./comic-renderer.service.js";
import {
  ImageGenerationService,
  type RequestedImageProvider,
} from "./image-generation.service.js";
import { PanelUploadService } from "./panel-upload.service.js";
import { StorageService } from "./storage.service.js";

@ApiTags("Images & Assets")
@Controller()
export class ImagesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly imageService: ImageGenerationService,
    private readonly imageQueue: ImageQueueService,
    private readonly comicRenderer: ComicRendererService,
    @Optional() private readonly panelUpload?: PanelUploadService,
  ) {}

  @Get("images/status")
  @ApiOperation({ summary: "Get configured image generation providers status" })
  getImageStatus() {
    return this.imageService.getProviderStatus();
  }

  @Get("assets/:id/content")
  @ApiOperation({ summary: "Stream binary image file for an Asset" })
  async getAssetContent(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Res() res: Response,
  ) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) {
      throw new NotFoundException(`Asset "${id}" not found`);
    }

    const publicUrl = this.storage.getPublicUrl(asset.storageKey);
    if (publicUrl) {
      return res.redirect(302, publicUrl);
    }

    const buffer = await this.storage.readFileBuffer(asset.storageKey);
    res.setHeader("Content-Type", asset.mimeType ?? "image/png");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(buffer);
  }

  @Get("assets/:id/download")
  @ApiOperation({ summary: "Download rendered comic PNG file as attachment" })
  async downloadAsset(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Res() res: Response,
  ) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) {
      throw new NotFoundException(`Asset "${id}" not found`);
    }

    const buffer = await this.storage.readFileBuffer(asset.storageKey);
    const meta = (asset.metadata as Record<string, unknown> | null) ?? {};
    const pageNumber = meta.pageNumber ?? 1;
    res.setHeader("Content-Type", asset.mimeType ?? "image/png");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="storycanvas-page-${pageNumber}.png"`,
    );
    res.send(buffer);
  }

  @Post("comics/:id/versions/:versionId/render")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Render complete comic pages (PNG 1080x1350) with SVG Vietnamese speech bubbles & narration via Sharp",
  })
  renderComicVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body() body?: { layoutMode?: RenderLayoutMode },
  ) {
    return this.comicRenderer.renderComicVersion({
      comicId: id,
      versionId,
      layoutMode: body?.layoutMode,
    });
  }

  @Get("comics/:id/publish-package")
  @ApiOperation({
    summary:
      "Đóng gói sẵn Tiêu đề + Caption + Hashtags TikTok + danh sách trang PNG đã render",
  })
  getPublishPackage(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.comicRenderer.getPublishPackage(id);
  }

  @Get("comics/:id/versions/:versionId/export-zip")
  @ApiOperation({
    summary:
      "Tải trọn bộ slide PNG (slide-01.png...) + caption-tiktok.txt trong 1 file .zip",
  })
  async exportVersionZip(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Res() res: Response,
  ) {
    const exported = await this.comicRenderer.exportVersionZip(id, versionId);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${exported.fileName}"`,
    );
    res.send(exported.buffer);
  }

  @Get("characters/references/:refId/content")
  @ApiOperation({ summary: "Stream binary image file for a CharacterReference" })
  async getCharacterReferenceContent(
    @Param("refId", new ParseUUIDPipe()) refId: string,
    @Res() res: Response,
  ) {
    const ref = await this.prisma.characterReference.findUnique({
      where: { id: refId },
    });
    if (!ref) {
      throw new NotFoundException(`CharacterReference "${refId}" not found`);
    }

    const publicUrl = this.storage.getPublicUrl(ref.storageKey);
    if (publicUrl) {
      return res.redirect(302, publicUrl);
    }

    const buffer = await this.storage.readFileBuffer(ref.storageKey);
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(buffer);
  }

  @Post("characters/:id/reference-sheet")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Enqueue Character Reference Sheet generation (202 Accepted)",
  })
  async generateCharacterSheet(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body?: { provider?: RequestedImageProvider },
  ) {
    const character = await this.prisma.character.findUnique({ where: { id } });
    if (!character) {
      throw new NotFoundException(`Character "${id}" not found`);
    }

    await this.imageQueue.enqueueCharacterSheet(id, body?.provider ?? "auto");
    return { characterId: id, status: "QUEUED" };
  }

  @Post("comics/:id/versions/:versionId/generate-images")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Enqueue per-panel image generation jobs for a ComicVersion",
  })
  async generateVersionImages(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body() body?: { provider?: RequestedImageProvider },
  ) {
    const version = await this.prisma.comicVersion.findUnique({
      where: { id: versionId },
      include: {
        panels: {
          orderBy: { panelNumber: "asc" },
        },
      },
    });

    if (!version || version.comicId !== id) {
      throw new NotFoundException(
        `ComicVersion "${versionId}" not found for Comic "${id}"`,
      );
    }

    if (version.panels.length === 0) {
      throw new BadRequestException("No panels found in this ComicVersion");
    }

    const provider = body?.provider ?? "auto";
    for (const panel of version.panels) {
      await this.imageQueue.enqueuePanelImage(panel.id, { provider });
    }

    return {
      comicId: id,
      comicVersionId: versionId,
      queuedPanels: version.panels.length,
      status: "QUEUED",
    };
  }

  @Post("panels/:id/regenerate")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Regenerate image for a single panel without affecting other panels",
  })
  async regeneratePanel(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body?: { promptOverride?: string; provider?: RequestedImageProvider },
  ) {
    const panel = await this.prisma.panel.findUnique({ where: { id } });
    if (!panel) {
      throw new NotFoundException(`Panel "${id}" not found`);
    }

    await this.imageQueue.enqueuePanelImage(id, {
      promptOverride: body?.promptOverride,
      provider: body?.provider ?? "auto",
    });

    return { panelId: id, status: "QUEUED" };
  }

  @Get("panels/:id/prompt")
  @ApiOperation({
    summary: "Lấy prompt vẽ ảnh chuẩn của 1 Panel (để copy sang Gemini Pro / ImageFX)",
  })
  @ApiParam({ name: "id", description: "UUID của Panel" })
  getPanelPrompt(@Param("id", new ParseUUIDPipe()) id: string) {
    if (!this.panelUpload) {
      throw new BadRequestException("PanelUploadService is not available");
    }
    return this.panelUpload.getPanelPrompt(id);
  }

  @Post("panels/:id/upload-asset")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Upload ảnh thủ công (PNG/JPG/WebP dạng base64) cho 1 Panel và đặt làm ảnh đang chọn",
  })
  @ApiParam({ name: "id", description: "UUID của Panel" })
  @ApiBody({
    schema: {
      type: "object",
      required: ["imageBase64"],
      properties: {
        imageBase64: {
          type: "string",
          description: "Chuỗi base64 hoặc data URL (data:image/png;base64,...)",
        },
        mimeType: { type: "string", example: "image/png" },
        fileName: { type: "string", example: "panel-1.png" },
      },
    },
  })
  uploadPanelAsset(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    if (!this.panelUpload) {
      throw new BadRequestException("PanelUploadService is not available");
    }
    return this.panelUpload.uploadPanelAsset(id, body);
  }

  @Post("panels/:id/select-asset")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Select a generated Asset as active for a panel",
  })
  async selectPanelAsset(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: { assetId: string },
  ) {
    if (!body?.assetId) {
      throw new BadRequestException("assetId is required");
    }

    const asset = await this.prisma.asset.findUnique({
      where: { id: body.assetId },
    });
    if (!asset || asset.panelId !== id) {
      throw new NotFoundException(
        `Asset "${body.assetId}" not found for Panel "${id}"`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.asset.updateMany({
        where: { panelId: id, type: "PANEL_IMAGE" },
        data: { isSelected: false },
      }),
      this.prisma.asset.update({
        where: { id: asset.id },
        data: { isSelected: true },
      }),
    ]);

    return { panelId: id, selectedAssetId: asset.id };
  }
}
