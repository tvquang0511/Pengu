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
import { CollectorSettingsService } from "./collector-settings.service.js";
import { DiscoveryExternalIngestService } from "./discovery-external-ingest.service.js";
import { DiscoveryService } from "./discovery.service.js";
import {
  BulkCandidateActionSwaggerDto,
  CandidateDecisionSwaggerDto,
  CollectFromRssSwaggerDto,
  CollectFromUrlsSwaggerDto,
  CreateManualCandidateSwaggerDto,
  UpdateCandidateSwaggerDto,
  UpdateCollectorSettingsSwaggerDto,
} from "./dto/discovery-swagger.dto.js";

@ApiTags("Discovery (Content Intelligence)")
@Controller("discovery")
export class DiscoveryController {
  constructor(
    private readonly discoveryService: DiscoveryService,
    @Optional() private readonly settingsService?: CollectorSettingsService,
    @Optional()
    private readonly externalIngestService?: DiscoveryExternalIngestService,
  ) {}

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
    @Query("maxScore", new ParseIntPipe({ optional: true })) maxScore?: number,
    @Query("decision") decision?: string,
    @Query("search") search?: string,
    @Query("category") category?: string,
    @Query("sourceName") sourceName?: string,
    @Query("olderThanDays", new ParseIntPipe({ optional: true }))
    olderThanDays?: number,
    @Query("maxChars", new ParseIntPipe({ optional: true })) maxChars?: number,
    @Query("unscoredOnly") unscoredOnly?: string,
    @Query("hasComic") hasComic?: string,
  ) {
    return this.discoveryService.listCandidates({
      minScore,
      maxScore,
      decision,
      search,
      category,
      sourceName,
      olderThanDays,
      maxChars,
      unscoredOnly: unscoredOnly === "true" || unscoredOnly === "1",
      hasComic: hasComic === "yes" || hasComic === "no" ? hasComic : undefined,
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

  @Post("collect/reddit")
  @ApiOperation({
    summary:
      "Thu thập nhanh chuyện tâm sự từ Reddit (r/unsentletters, r/BreakUps...) kèm tự động Việt hóa",
  })
  collectFromReddit(@Body() body: Record<string, unknown>) {
    return this.discoveryService.collectFromReddit(body);
  }

  @Post("collect/youtube-comments")
  @ApiOperation({
    summary:
      "Thu thập bình luận kể chuyện nhiều cảm xúc dưới MV nhạc buồn YouTube (YouTube Data API v3)",
  })
  collectFromYoutubeComments(@Body() body: Record<string, unknown>) {
    return this.discoveryService.collectFromYoutubeComments(body);
  }

  @Post("collect/youtube-transcript")
  @ApiOperation({
    summary:
      "Bóc phụ đề / lời kể từ video Blog Radio, Podcast tâm sự hoặc kể chuyện đêm khuya trên YouTube",
  })
  collectFromYoutubeTranscript(@Body() body: Record<string, unknown>) {
    return this.discoveryService.collectFromYoutubeTranscript(body);
  }

  @Post("ingest")
  @ApiOperation({
    summary:
      "Cổng Webhook Ingest bảo vệ bằng x-api-key cho n8n / Apify / Bookmarklet / Shortcuts",
  })
  ingestExternal(
    @Headers("x-api-key") apiKey: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    return this.externalIngestService?.ingestWithApiKey(apiKey, body);
  }

  @Post("telegram/webhook")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Direct Telegram Bot Webhook: nhận tin nhắn văn bản hoặc link từ điện thoại đẩy thẳng vào Discovery Inbox",
  })
  handleTelegramWebhook(
    @Headers("x-telegram-bot-api-secret-token") secretToken: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    return this.externalIngestService?.handleTelegramWebhook(secretToken, body);
  }

  @Get("integrations/status")
  @ApiOperation({
    summary:
      "Kiểm tra trạng thái cấu hình YouTube Data API, Webhook Ingest và Telegram Bot",
  })
  getIntegrationsStatus() {
    return this.externalIngestService?.getIntegrationsStatus();
  }

  @Get("seed-matrix")
  @ApiOperation({
    summary: "Lấy danh mục 4 trục Ngân hàng Motif (Story Seed Matrix)",
  })
  getSeedMatrix() {
    return this.discoveryService.getSeedMatrix();
  }

  @Post("seed-prompt")
  @ApiOperation({
    summary:
      "Sinh prompt copy-paste từ tổ hợp Motif để chạy trên Gemini/ChatGPT Web",
  })
  buildSeedPrompt(@Body() body: Record<string, unknown>) {
    return this.discoveryService.buildSeedPrompt(body);
  }

  @Post("generate-from-seeds")
  @ApiOperation({
    summary:
      "Sáng tạo 1–5 câu chuyện ngắn giàu cảm xúc từ Ngân hàng Motif và đẩy thẳng vào Discovery Inbox",
  })
  generateFromSeeds(@Body() body: Record<string, unknown>) {
    return this.discoveryService.generateFromSeeds(body);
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

  @Post("candidates/manual")
  @ApiOperation({
    summary: "Nhập nhanh 1 câu chuyện thủ công trực tiếp vào Discovery Inbox",
  })
  @ApiBody({ type: CreateManualCandidateSwaggerDto })
  @ApiResponse({ status: 201, description: "Đã lưu ứng viên thủ công" })
  createManualCandidate(@Body() body: Record<string, unknown>) {
    return this.discoveryService.createManualCandidate(body);
  }

  @Post("candidates/bulk")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Thao tác hàng loạt (APPROVE / REJECT / DELETE / RESCORE)",
  })
  @ApiBody({ type: BulkCandidateActionSwaggerDto })
  bulkAction(@Body() body: Record<string, unknown>) {
    return this.discoveryService.bulkAction(body);
  }

  @Post("candidates/purge")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Dọn dẹp ứng viên hàng loạt theo bộ lọc (hỗ trợ dryRun preview)",
  })
  purgeCandidates(@Body() body: Record<string, unknown>) {
    return this.discoveryService.purgeCandidates(body);
  }

  @Patch("candidates/:id")
  @ApiOperation({
    summary: "Sửa nhanh tiêu đề, nội dung, bookmark sao hoặc ghi chú biên tập",
  })
  @ApiParam({ name: "id", description: "UUID của Story ứng viên" })
  @ApiBody({ type: UpdateCandidateSwaggerDto })
  updateCandidate(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.discoveryService.updateCandidate(id, body);
  }

  @Delete("candidates/:id")
  @ApiOperation({ summary: "Xóa vĩnh viễn 1 câu chuyện khỏi cơ sở dữ liệu" })
  @ApiParam({ name: "id", description: "UUID của Story ứng viên" })
  deleteCandidate(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.discoveryService.deleteCandidate(id);
  }

  @Post("candidates/:id/re-extract")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Bóc lại toàn bộ nội dung từ link bài gốc (Readability hoặc ép Jina Reader)",
  })
  @ApiParam({ name: "id", description: "UUID của Story ứng viên" })
  reExtractCandidate(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body?: { forceJina?: boolean },
  ) {
    return this.discoveryService.reExtractCandidate(id, Boolean(body?.forceJina));
  }

  @Get("candidates/:id/localization-prompt")
  @ApiOperation({
    summary:
      "Lấy prompt chuyển ngữ giữ chất truyện để copy sang ChatGPT / Gemini Web",
  })
  getCandidateLocalizationPrompt(
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.discoveryService.getCandidateLocalizationPrompt(id);
  }

  @Post("candidates/:id/localization")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Chuyển ngữ truyện tiếng Anh sang tiếng Việt (giữ riêng bản gốc & bản dịch để đối chiếu)",
  })
  localizeCandidate(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.discoveryService.localizeCandidate(id, body);
  }

  @Patch("candidates/:id/localization")
  @ApiOperation({
    summary:
      "Cập nhật bản dịch tiếng Việt, quyền sử dụng nội dung hoặc đổi phiên bản đang dùng (source / translation)",
  })
  updateCandidateLocalization(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.discoveryService.updateCandidateLocalization(id, body);
  }

  @Get("settings")
  @ApiOperation({
    summary: "Lấy cấu hình bộ lọc rác & từ khóa ưu tiên của Content Collector",
  })
  getSettings() {
    return this.settingsService?.getSettings();
  }

  @Patch("settings")
  @ApiOperation({
    summary: "Cập nhật bộ lọc độ dài tối thiểu, từ khóa cấm & từ khóa ưu tiên",
  })
  @ApiBody({ type: UpdateCollectorSettingsSwaggerDto })
  updateSettings(@Body() body: Record<string, unknown>) {
    return this.settingsService?.updateSettings(body);
  }
}
