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
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { DiscoveryService } from "./discovery.service.js";
import {
  CandidateDecisionSwaggerDto,
  CollectFromRssSwaggerDto,
  CollectFromUrlsSwaggerDto,
} from "./dto/discovery-swagger.dto.js";

@ApiTags("Discovery (Content Intelligence)")
@Controller("discovery")
export class DiscoveryController {
  constructor(private readonly discoveryService: DiscoveryService) {}

  @Get("candidates")
  @ApiOperation({
    summary: "Lấy danh sách câu chuyện trong Discovery Inbox (sắp theo điểm AI)",
  })
  @ApiQuery({
    name: "minScore",
    required: false,
    type: Number,
    example: 0,
    description: "Điểm AI tối thiểu (0 để xem cả bài mới chưa chấm xong)",
  })
  @ApiQuery({
    name: "decision",
    required: false,
    enum: ["PENDING", "APPROVED", "REJECTED", "ALL"],
    example: "ALL",
    description: "Trạng thái duyệt của ứng viên",
  })
  @ApiQuery({
    name: "search",
    required: false,
    type: String,
    description: "Từ khóa tìm theo tiêu đề / nội dung / tên nguồn",
  })
  @ApiQuery({
    name: "category",
    required: false,
    type: String,
    example: "tinh-yeu",
    description: "Lọc theo chủ đề",
  })
  @ApiQuery({
    name: "sourceName",
    required: false,
    type: String,
    description: "Lọc theo tên nguồn (VD: VnExpress - Tâm sự)",
  })
  @ApiResponse({
    status: 200,
    description: "Danh sách Story ứng viên kèm metadata.discovery",
  })
  listCandidates(
    @Query("minScore", new ParseIntPipe({ optional: true })) minScore?: number,
    @Query("decision") decision?: string,
    @Query("search") search?: string,
    @Query("category") category?: string,
    @Query("sourceName") sourceName?: string,
  ) {
    return this.discoveryService.listCandidates({
      minScore,
      decision,
      search,
      category,
      sourceName,
    });
  }

  @Post("collect/rss")
  @ApiOperation({
    summary: "Thu thập nhanh từ 1 RSS/Atom Feed (không cần lưu nguồn)",
  })
  @ApiBody({ type: CollectFromRssSwaggerDto })
  @ApiResponse({
    status: 201,
    description: "Trả về { collectedCount, skippedDuplicates, filteredOutCount, items }",
  })
  collectFromRss(@Body() body: Record<string, unknown>) {
    return this.discoveryService.collectFromRss(body);
  }

  @Post("collect/urls")
  @ApiOperation({
    summary: "Thu thập nhanh từ danh sách URL bài viết cụ thể",
  })
  @ApiBody({ type: CollectFromUrlsSwaggerDto })
  @ApiResponse({
    status: 201,
    description: "Trả về { collectedCount, skippedDuplicates, filteredOutCount, items }",
  })
  collectFromUrls(@Body() body: Record<string, unknown>) {
    return this.discoveryService.collectFromUrls(body);
  }

  @Post("candidates/:id/score")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Đẩy câu chuyện vào hàng đợi AI chấm điểm (202 Accepted)",
  })
  @ApiParam({ name: "id", description: "UUID của Story ứng viên" })
  @ApiResponse({ status: 202, description: "Đã đưa vào queue story-scoring" })
  triggerScore(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.discoveryService.triggerScore(id);
  }

  @Post("candidates/:id/decision")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Duyệt hoặc loại bỏ ứng viên (Human Checkpoint #1; tự đẩy sang Adaptation nếu autoAdapt=true)",
  })
  @ApiParam({ name: "id", description: "UUID của Story ứng viên" })
  @ApiBody({ type: CandidateDecisionSwaggerDto })
  @ApiResponse({ status: 200, description: "Cập nhật quyết định thành công" })
  decideCandidate(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.discoveryService.decideCandidate(id, body);
  }
}
