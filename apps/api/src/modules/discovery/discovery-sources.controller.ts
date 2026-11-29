import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from "@nestjs/common";
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { DiscoverySourcesService } from "./discovery-sources.service.js";
import {
  CreateDiscoverySourceSwaggerDto,
  UpdateDiscoverySourceSwaggerDto,
} from "./dto/discovery-swagger.dto.js";

@ApiTags("Discovery Sources")
@Controller("discovery/sources")
export class DiscoverySourcesController {
  constructor(private readonly sourcesService: DiscoverySourcesService) {}

  @Get()
  @ApiOperation({
    summary: "Lấy danh sách nguồn thu thập (tự seed 3 báo Tâm sự VN nếu trống)",
  })
  @ApiResponse({
    status: 200,
    description: "Danh sách nguồn thu thập kèm thống kê totalCollected & lastFetchedAt",
  })
  listSources() {
    return this.sourcesService.listSources();
  }

  @Post()
  @ApiOperation({ summary: "Thêm nguồn thu thập nội dung mới" })
  @ApiBody({ type: CreateDiscoverySourceSwaggerDto })
  @ApiResponse({ status: 201, description: "Tạo nguồn thành công" })
  @ApiResponse({ status: 400, description: "Payload không hợp lệ" })
  createSource(@Body() body: Record<string, unknown>) {
    return this.sourcesService.createSource(body);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Cập nhật cấu hình hoặc bật/tắt nguồn thu thập" })
  @ApiParam({ name: "id", description: "UUID của DiscoverySource" })
  @ApiBody({ type: UpdateDiscoverySourceSwaggerDto })
  @ApiResponse({ status: 200, description: "Cập nhật thành công" })
  @ApiResponse({ status: 404, description: "Không tìm thấy nguồn" })
  updateSource(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.sourcesService.updateSource(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xóa một nguồn thu thập" })
  @ApiParam({ name: "id", description: "UUID của DiscoverySource" })
  @ApiResponse({ status: 200, description: "Đã xóa nguồn" })
  deleteSource(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.sourcesService.deleteSource(id);
  }

  @Post("run-all")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Quét ngay tất cả nguồn đang bật (isEnabled = true)",
  })
  @ApiResponse({
    status: 200,
    description: "Trả về tổng số bài mới, bài trùng và chi tiết từng nguồn",
  })
  runAllEnabledSources() {
    return this.sourcesService.runAllEnabledSources();
  }

  @Post(":id/run")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Quét ngay 1 nguồn cụ thể (lấy trọn bài dài + lọc trùng + chấm điểm AI)",
  })
  @ApiParam({ name: "id", description: "UUID của DiscoverySource" })
  @ApiResponse({
    status: 200,
    description: "Trả về { sourceId, sourceName, collectedCount, skippedDuplicates, filteredOutCount, items }",
  })
  runSource(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.sourcesService.runSource(id);
  }
}
