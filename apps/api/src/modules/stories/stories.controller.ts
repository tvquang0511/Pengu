import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { StoriesService } from "./stories.service.js";
import { AdaptStoryInputDto } from "./dto/adapt-story-input.dto.js";
import { CreateStoryInputDto } from "./dto/create-story-input.dto.js";

@ApiTags("Stories")
@Controller("stories")
export class StoriesController {
  constructor(private readonly storiesService: StoriesService) {}

  @Get("ai-status")
  @ApiOperation({ summary: "Get configured LLM providers status" })
  getAiStatus() {
    return this.storiesService.getAiStatus();
  }

  @Post()
  @ApiOperation({ summary: "Create a new story" })
  create(@Body() dto: CreateStoryInputDto) {
    return this.storiesService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: "Get list of all stories (with optional filters)" })
  findAll(
    @Query("status") status?: string,
    @Query("search") search?: string,
    @Query("language") language?: string,
    @Query("hasComic") hasComic?: string,
    @Query("olderThanDays") olderThanDays?: string,
  ) {
    return this.storiesService.findAll({
      status,
      search,
      language,
      hasComic: hasComic === "yes" || hasComic === "no" ? hasComic : undefined,
      olderThanDays: olderThanDays ? Number(olderThanDays) : undefined,
    });
  }

  @Post("bulk")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Thao tác hàng loạt Kho truyện (ARCHIVE / UNARCHIVE / DELETE)",
  })
  bulkAction(@Body() body: unknown) {
    return this.storiesService.bulkAction(body);
  }

  @Post("purge")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Dọn dẹp Kho truyện hàng loạt theo bộ lọc (hỗ trợ dryRun preview)",
  })
  purgeStories(@Body() body: unknown) {
    return this.storiesService.purgeStories(body);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get story details by ID" })
  findOne(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.storiesService.findOne(id);
  }

  @Get(":id/adaptation-prompt")
  @ApiOperation({
    summary:
      "Build copy-paste prompt for manual Google Pro / ChatGPT Plus adaptation bridge",
  })
  getAdaptationPrompt(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query() query: AdaptStoryInputDto,
  ) {
    return this.storiesService.getAdaptationPrompt(id, query);
  }

  @Post(":id/adapt")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Enqueue AI Story Adaptation job (202 Accepted)",
  })
  @ApiResponse({
    status: 202,
    description: "Story adaptation queued",
  })
  requestAdaptation(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: AdaptStoryInputDto,
  ) {
    return this.storiesService.requestAdaptation(id, dto);
  }

  @Patch(":id/adaptation")
  @ApiOperation({
    summary:
      "Human-in-the-loop edit or manual JSON import of story adaptation script & characters",
  })
  updateAdaptation(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.storiesService.updateAdaptation(id, body);
  }

  @Post(":id/approve")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Approve adapted story script (sets StoryStatus = READY)",
  })
  approveAdaptation(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.storiesService.approveAdaptation(id);
  }
}
