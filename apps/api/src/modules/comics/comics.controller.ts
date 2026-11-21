import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ComicsService } from "./comics.service.js";
import { CreateComicInputDto } from "./dto/create-comic-input.dto.js";

@ApiTags("Comics")
@Controller()
export class ComicsController {
  constructor(private readonly comicsService: ComicsService) {}

  @Get("art-styles")
  @ApiOperation({ summary: "Get active art styles" })
  findArtStyles() {
    return this.comicsService.findArtStyles();
  }

  @Post("comics")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Create a comic and enqueue generation workflow (202 Accepted)",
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
  @ApiOperation({ summary: "Get comic details with versions, panels and workflows" })
  findOne(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.comicsService.findOne(id);
  }
}
