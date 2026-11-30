import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ComicsService } from "./comics.service.js";
import {
  CreateComicInputDto,
  CreateComicVersionInputDto,
} from "./dto/create-comic-input.dto.js";

@ApiTags("Comics")
@Controller()
export class ComicsController {
  constructor(private readonly comicsService: ComicsService) {}

  @Get("art-styles")
  @ApiOperation({ summary: "Lấy danh sách các ArtStyle đang bật (data-driven)" })
  findArtStyles() {
    return this.comicsService.findArtStyles();
  }

  @Post("art-styles")
  @ApiOperation({ summary: "Tạo ArtStyle mới (tự cấu hình basePrompt, colorPalette & visualRules)" })
  @ApiBody({
    schema: {
      type: "object",
      required: ["name", "slug", "basePrompt"],
      properties: {
        name: { type: "string", example: "Màu Nước Buồn" },
        slug: { type: "string", example: "sad-watercolor" },
        description: { type: "string" },
        basePrompt: { type: "string" },
        negativePrompt: { type: "string" },
        colorPalette: { type: "object" },
        visualRules: { type: "object" },
        isDefault: { type: "boolean", example: false },
      },
    },
  })
  createArtStyle(@Body() body: Record<string, unknown>) {
    return this.comicsService.createArtStyle(body);
  }

  @Patch("art-styles/:id")
  @ApiOperation({ summary: "Cập nhật ArtStyle (đổi màu, viền, hộp chữ, prompt không cần sửa code)" })
  updateArtStyle(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.comicsService.updateArtStyle(id, body);
  }

  @Post("comics")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Create a comic and enqueue storyboard generation workflow (202 Accepted)",
  })
  @ApiResponse({
    status: 202,
    description: "Comic queued and workflow started",
  })
  create(@Body() dto: CreateComicInputDto) {
    return this.comicsService.create(dto);
  }

  @Get("comics")
  @ApiOperation({ summary: "Get list of all comics" })
  findAll() {
    return this.comicsService.findAll();
  }

  @Get("comics/:id")
  @ApiOperation({
    summary: "Get comic details with versions, panels, character links and workflows",
  })
  findOne(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.comicsService.findOne(id);
  }

  @Post("comics/:id/versions")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Generate a new ComicVersion storyboard without overwriting previous versions",
  })
  createVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: CreateComicVersionInputDto,
  ) {
    return this.comicsService.createNewVersion(id, dto);
  }

  @Get("comics/:id/storyboard-prompt")
  @ApiOperation({
    summary: "Build copy-paste storyboard prompt for Google Pro Bridge",
  })
  getStoryboardPrompt(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query("targetPanelCount", new ParseIntPipe({ optional: true }))
    targetPanelCount?: number,
  ) {
    return this.comicsService.getStoryboardPrompt(id, targetPanelCount ?? 12);
  }

  @Put("comics/:id/versions/:versionId/panels")
  @ApiOperation({
    summary: "Edit storyboard panels, dialogue, camera angles and character assignments",
  })
  updateVersionPanels(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.comicsService.updateVersionPanels(id, versionId, body);
  }

  @Post("comics/:id/versions/:versionId/approve")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Approve storyboard version panels (Human Checkpoint #3)",
  })
  approveStoryboardVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
  ) {
    return this.comicsService.approveStoryboardVersion(id, versionId);
  }

  @Post("comics/:id/approve")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Approve final rendered comic for publishing (Human Checkpoint #5)",
  })
  approveComic(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.comicsService.approveComic(id);
  }
}
