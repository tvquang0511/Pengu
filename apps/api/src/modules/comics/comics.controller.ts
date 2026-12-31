import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Optional,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  extractIdempotencyKey,
  IdempotencyService,
} from "../../core/idempotency/idempotency.service.js";
import { ComicVersionsService } from "./comic-versions.service.js";
import { ComicsService } from "./comics.service.js";
import { StoryboardLinterService } from "./linter/storyboard-linter.service.js";
import { listStoryDirections } from "./directions/direction-registry.js";
import {
  CreateComicInputDto,
  CreateComicVersionInputDto,
} from "./dto/create-comic-input.dto.js";

@ApiTags("Comics")
@Controller("comics")
export class ComicsController {
  constructor(
    private readonly comicsService: ComicsService,
    private readonly comicVersionsService: ComicVersionsService,
    @Optional() private readonly idempotency?: IdempotencyService,
    @Optional() private readonly storyboardLinter?: StoryboardLinterService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary:
      "Create a comic and enqueue storyboard generation workflow (202 Accepted)",
  })
  @ApiResponse({
    status: 202,
    description: "Comic queued and workflow started",
  })
  create(
    @Body() dto: CreateComicInputDto,
    @Headers() headers?: Record<string, string | string[] | undefined>,
  ) {
    const key = extractIdempotencyKey(headers, dto);
    if (this.idempotency && key) {
      return this.idempotency.execute({
        key,
        scope: "create_comic",
        payload: dto,
        handler: () => this.comicsService.create(dto),
      });
    }
    return this.comicsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: "Get list of all comics" })
  findAll() {
    return this.comicsService.findAll();
  }

  @Get("directions")
  @ApiOperation({
    summary: "Lấy danh mục các Hướng đi kể chuyện (Story Directions)",
  })
  getDirections() {
    return listStoryDirections();
  }

  @Patch(":id/direction")
  @ApiOperation({
    summary: "Cập nhật Hướng đi kể chuyện (Story Direction) của Comic",
  })
  updateDirection(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: { direction: string },
  ) {
    return this.comicsService.updateDirection(id, body.direction);
  }

  @Get("library")
  @ApiOperation({
    summary: "Get a filtered, paginated comic library summary",
  })
  @ApiQuery({ name: "page", required: false, type: Number, example: 1 })
  @ApiQuery({
    name: "pageSize",
    required: false,
    type: Number,
    example: 12,
    description: "Maximum 48 items per page",
  })
  @ApiQuery({ name: "q", required: false, type: String })
  @ApiQuery({
    name: "status",
    required: false,
    enum: [
      "DRAFT",
      "QUEUED",
      "GENERATING",
      "NEEDS_REVIEW",
      "APPROVED",
      "FAILED",
    ],
  })
  @ApiQuery({
    name: "stage",
    required: false,
    enum: ["RENDERED", "ARTWORK_ONLY", "STORYBOARD_ONLY", "NOT_STARTED"],
  })
  @ApiQuery({ name: "artStyleId", required: false, type: String })
  @ApiQuery({
    name: "createdFrom",
    required: false,
    type: String,
    format: "date-time",
  })
  @ApiQuery({
    name: "createdTo",
    required: false,
    type: String,
    format: "date-time",
    description: "Exclusive upper bound",
  })
  @ApiQuery({
    name: "sort",
    required: false,
    enum: ["updatedAt_desc", "createdAt_desc", "createdAt_asc", "title_asc"],
  })
  findLibrary(@Query() query: Record<string, unknown>) {
    return this.comicsService.findLibrary(query);
  }

  @Post("bulk-delete")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Xóa hàng loạt bộ truyện trong Xưởng Truyện (kèm dọn ảnh Storage & dryRun)",
  })
  bulkDelete(@Body() body: unknown) {
    return this.comicsService.bulkDeleteComics(body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xóa 1 bộ truyện và toàn bộ ảnh liên quan" })
  deleteComic(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.comicsService.deleteComic(id);
  }

  @Get(":id")
  @ApiOperation({
    summary:
      "Get comic details with versions, panels, character links and workflows",
  })
  findOne(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.comicsService.findOne(id);
  }

  @Post(":id/versions")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary:
      "Generate a new ComicVersion storyboard without overwriting previous versions",
  })
  createVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: CreateComicVersionInputDto,
    @Headers() headers?: Record<string, string | string[] | undefined>,
  ) {
    const key = extractIdempotencyKey(headers, dto);
    if (this.idempotency && key) {
      return this.idempotency.execute({
        key,
        scope: "create_version",
        payload: { comicId: id, ...dto },
        handler: () => this.comicVersionsService.createNewVersion(id, dto),
      });
    }
    return this.comicVersionsService.createNewVersion(id, dto);
  }

  @Post(":id/versions/import")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Import storyboard JSON (from ChatGPT / Gemini Web) as a new ComicVersion",
  })
  importVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.comicVersionsService.importStoryboardVersion(id, body);
  }

  @Get(":id/storyboard-prompt")
  @ApiOperation({
    summary: "Build copy-paste storyboard prompt for Google Pro Bridge",
  })
  getStoryboardPrompt(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query("targetPanelCount", new ParseIntPipe({ optional: true }))
    targetPanelCount?: number,
    @Query("visualMode") visualMode?: string,
  ) {
    return this.comicVersionsService.getStoryboardPrompt(
      id,
      targetPanelCount ?? 12,
      visualMode === "SYMBOLIC_ABSTRACT" || visualMode === "CHARACTER_COMIC"
        ? visualMode
        : undefined,
    );
  }

  @Put(":id/versions/:versionId/panels")
  @ApiOperation({
    summary:
      "Edit storyboard panels, dialogue, camera angles and character assignments",
  })
  updateVersionPanels(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.comicVersionsService.updateVersionPanels(id, versionId, body);
  }

  @Patch(":id/versions/:versionId/panels/:panelId")
  @ApiOperation({
    summary:
      "Cập nhật lời dẫn (narration) của 1 panel trực tiếp mà không làm mất ảnh đã vẽ",
  })
  updateSinglePanel(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Param("panelId", new ParseUUIDPipe()) panelId: string,
    @Body() body: { narration?: string | null; sceneDescription?: string },
  ) {
    return this.comicVersionsService.updateSinglePanel(
      id,
      versionId,
      panelId,
      body,
    );
  }

  @Post(":id/versions/:versionId/lint")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Kiểm định chất lượng Storyboard (Tầng 1 Rules 0ms + Tầng 2 LLM Critique)",
  })
  lintStoryboardVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body() body?: { mode?: "rules" | "full" },
  ) {
    if (!this.storyboardLinter) {
      throw new Error("StoryboardLinterService is not available");
    }
    return this.storyboardLinter.lintVersion(id, versionId, body);
  }

  @Post(":id/versions/:versionId/auto-fix")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Tự sửa các khung bị lỗi ERROR/WARNING trong Storyboard (tối đa 2 vòng)",
  })
  autoFixStoryboardVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body() body?: { scope?: "auto" | "text_only" | "full" },
  ) {
    if (!this.storyboardLinter) {
      throw new Error("StoryboardLinterService is not available");
    }
    return this.storyboardLinter.autoFixVersion(id, versionId, body);
  }

  @Post(":id/versions/:versionId/approve")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Approve storyboard version panels (Human Checkpoint #3)",
  })
  approveStoryboardVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
  ) {
    return this.comicVersionsService.approveStoryboardVersion(id, versionId);
  }

  @Delete(":id/versions/:versionId")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Xóa một phiên bản (ComicVersion) của bộ Comic",
  })
  deleteVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
  ) {
    return this.comicVersionsService.deleteVersion(id, versionId);
  }

  @Post(":id/approve")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Approve final rendered comic for publishing (Human Checkpoint #5)",
  })
  approveComic(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.comicsService.approveComic(id);
  }

  @Patch(":id/art-style")
  @ApiOperation({
    summary: "Đổi phong cách vẽ (ArtStyle) cho bộ Comic hiện tại",
  })
  updateArtStyle(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    const artStyleId =
      typeof body?.artStyleId === "string" ? body.artStyleId : "";
    return this.comicsService.updateArtStyle(id, artStyleId);
  }
}
