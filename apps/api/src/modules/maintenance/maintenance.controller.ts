import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import {
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { MaintenanceService } from "./maintenance.service.js";

@ApiTags("Maintenance")
@Controller("maintenance")
export class MaintenanceController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  @Get("queues")
  @ApiOperation({
    summary: "Xem trạng thái 4 hàng đợi BullMQ (waiting/active/completed/failed/delayed)",
  })
  @ApiResponse({ status: 200, description: "Thống kê các hàng đợi BullMQ" })
  getQueuesOverview() {
    return this.maintenanceService.getQueuesOverview();
  }

  @Post("queues/:name/retry-failed")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Chạy lại các job bị failed trong 1 queue" })
  @ApiParam({
    name: "name",
    enum: [
      "story-scoring",
      "story-adaptation",
      "comic-generation",
      "image-generation",
    ],
  })
  retryFailedJobs(@Param("name") name: string) {
    return this.maintenanceService.retryFailedJobs(name);
  }

  @Post("queues/:name/clean")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Dọn dẹp job failed hoặc completed cũ trong 1 queue" })
  @ApiParam({
    name: "name",
    enum: [
      "story-scoring",
      "story-adaptation",
      "comic-generation",
      "image-generation",
    ],
  })
  @ApiQuery({
    name: "status",
    required: false,
    enum: ["failed", "completed"],
    example: "failed",
  })
  cleanQueue(
    @Param("name") name: string,
    @Query("status") status?: "completed" | "failed",
  ) {
    return this.maintenanceService.cleanQueue(
      name,
      status === "completed" ? "completed" : "failed",
    );
  }

  @Get("storage")
  @ApiOperation({
    summary: "Thống kê số lượng file & dung lượng (MB) trong ./storage",
  })
  getStorageStats() {
    return this.maintenanceService.getStorageStats();
  }

  @Get("config")
  @ApiOperation({
    summary: "Xem cấu hình môi trường đang chạy (đã ẩn API key & mật khẩu DB)",
  })
  getSafeConfig() {
    return this.maintenanceService.getSafeConfig();
  }
}
