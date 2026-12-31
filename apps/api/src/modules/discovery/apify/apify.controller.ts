import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApifyDiscoveryService } from "./apify-discovery.service.js";

@ApiTags("Discovery · Apify Viral & Trends")
@Controller("discovery")
export class ApifyController {
  constructor(private readonly apifyDiscovery: ApifyDiscoveryService) {}

  @Get("apify/status")
  @ApiOperation({
    summary: "Kiểm tra trạng thái cấu hình APIFY_API_TOKEN và Webhook URL",
  })
  getApifyStatus() {
    return this.apifyDiscovery.getStatus();
  }

  @Post("apify/webhook")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Cổng Webhook nhận kết quả tự động khi Apify Actor chạy xong",
  })
  handleApifyWebhook(
    @Body() body: Record<string, unknown>,
    @Query("sourceId") sourceId?: string,
    @Query("secret") secretQuery?: string,
    @Headers("x-apify-webhook-secret") secretHeader?: string,
  ) {
    return this.apifyDiscovery.handleWebhook(body ?? {}, {
      sourceIdQuery: sourceId,
      secretHeader,
      secretQuery,
    });
  }

  @Post("sources/:id/sync-apify")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Đồng bộ kết quả lần chạy Apify gần nhất (hoặc nạp trực tiếp bằng Dataset ID)",
  })
  syncApifySource(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body?: { datasetId?: string; runId?: string },
  ) {
    return this.apifyDiscovery.syncSourceRun(id, body);
  }

  @Post("apify/sync-pending")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Đồng bộ tất cả các Apify Run đang ở trạng thái chờ (RUNNING)",
  })
  syncAllPendingApifyRuns() {
    return this.apifyDiscovery.syncAllPendingRuns();
  }

  @Post("trends/:id/enrich-comments")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Stage 2 Deep Enrich: Kích hoạt Actor đào top bình luận tâm sự cho 1 bài mẫu viral",
  })
  enrichTrendComments(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: { postUrl?: string; maxComments?: number },
  ) {
    return this.apifyDiscovery.enrichTrendPostComments(id, body ?? {});
  }

  @Get("trends")
  @ApiOperation({
    summary: "Lấy danh sách Bản tin Xu hướng Viral (Viral Trend Briefs)",
  })
  listTrends(
    @Query("platform") platform?: string,
    @Query("status") status?: string,
  ) {
    return this.apifyDiscovery.listTrends({ platform, status });
  }

  @Patch("trends/:id")
  @ApiOperation({
    summary: "Cập nhật trạng thái Trend Brief (NEW | USED | ARCHIVED)",
  })
  updateTrendStatus(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: { status?: "NEW" | "USED" | "ARCHIVED" },
  ) {
    return this.apifyDiscovery.updateTrendStatus(id, body?.status ?? "ARCHIVED");
  }

  @Post("trends/bulk-delete")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Dọn dẹp hàng loạt Viral Trend Briefs (hỗ trợ dryRun)",
  })
  bulkDeleteTrends(@Body() body: Record<string, unknown>) {
    return this.apifyDiscovery.bulkDeleteTrends(body);
  }

  @Post("trends/:id/remix-prompt")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Sinh prompt copy-paste Remix câu chuyện mới từ 1 Trend Brief",
  })
  buildRemixPrompt(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body?: { customNote?: string },
  ) {
    return this.apifyDiscovery.buildTrendRemixPrompt(id, body);
  }

  @Post("trends/:id/generate-story")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Gọi AI sáng tác Story gốc mới 100% từ Trend Brief và đẩy vào Discovery Inbox",
  })
  generateStoryFromTrend(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body?: { customNote?: string; autoScore?: boolean },
  ) {
    return this.apifyDiscovery.generateStoryFromTrend(id, body);
  }
}
