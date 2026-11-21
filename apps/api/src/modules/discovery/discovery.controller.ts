import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { DiscoveryService } from "./discovery.service.js";

@ApiTags("Discovery (Content Intelligence)")
@Controller("discovery")
export class DiscoveryController {
  constructor(private readonly discoveryService: DiscoveryService) {}

  @Get("candidates")
  @ApiOperation({
    summary: "List collected story candidates sorted by AI score",
  })
  listCandidates(
    @Query("minScore", new ParseIntPipe({ optional: true })) minScore?: number,
    @Query("decision") decision?: string,
    @Query("search") search?: string,
  ) {
    return this.discoveryService.listCandidates({
      minScore,
      decision,
      search,
    });
  }

  @Post("collect/rss")
  @ApiOperation({
    summary: "Collect and deduplicate stories from an RSS/Atom feed",
  })
  collectFromRss(@Body() body: Record<string, unknown>) {
    return this.discoveryService.collectFromRss(body);
  }

  @Post("collect/urls")
  @ApiOperation({
    summary: "Collect and deduplicate stories from a batch of article URLs",
  })
  collectFromUrls(@Body() body: Record<string, unknown>) {
    return this.discoveryService.collectFromUrls(body);
  }

  @Post("candidates/:id/score")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Enqueue AI scoring job for a candidate story",
  })
  triggerScore(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.discoveryService.triggerScore(id);
  }

  @Post("candidates/:id/decision")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Approve or reject a candidate story (Human Checkpoint #1; optionally triggers adaptation)",
  })
  decideCandidate(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.discoveryService.decideCandidate(id, body);
  }
}
