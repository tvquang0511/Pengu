import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { StoriesService } from "./stories.service.js";
import { CreateStoryInputDto } from "./dto/create-story-input.dto.js";

@ApiTags("Stories")
@Controller("stories")
export class StoriesController {
  constructor(private readonly storiesService: StoriesService) {}

  @Post()
  @ApiOperation({ summary: "Create a new story" })
  create(@Body() dto: CreateStoryInputDto) {
    return this.storiesService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: "Get list of all stories" })
  findAll() {
    return this.storiesService.findAll();
  }

  @Get(":id")
  @ApiOperation({ summary: "Get story details by ID" })
  findOne(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.storiesService.findOne(id);
  }
}
