import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { PublishPackageService } from "./publish-package.service.js";
import { SocialPublishService } from "./social-publish.service.js";

@ApiTags("Publish & Export")
@Controller()
export class PublishController {
  constructor(
    private readonly publishService: PublishPackageService,
    private readonly socialPublishService: SocialPublishService,
  ) {}

  @Get("comics/:id/publish-package")
  @ApiOperation({
    summary:
      "Đóng gói sẵn Tiêu đề + Caption + Hashtags TikTok + danh sách trang PNG đã render",
  })
  getPublishPackage(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query("versionId") versionId?: string,
  ) {
    return this.publishService.getPublishPackage(id, versionId);
  }

  @Get("comics/:id/versions/:versionId/export-zip")
  @ApiOperation({
    summary:
      "Tải trọn bộ slide PNG (slide-01.png...) + caption-tiktok.txt trong 1 file .zip",
  })
  async exportVersionZip(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Res() res: Response,
  ) {
    const exported = await this.publishService.exportVersionZip(id, versionId);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${exported.fileName}"`,
    );
    res.send(exported.buffer);
  }

  @Post("comics/:id/social-publish")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary:
      "Đăng ngay hoặc hẹn giờ bộ Comic lên Facebook Page / Instagram Carousel",
  })
  createSocialPublishJobs(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.socialPublishService.createPublishJobs(id, body);
  }

  @Get("comics/:id/social-publish/jobs")
  @ApiOperation({
    summary: "Xem lịch sử & trạng thái các lệnh đăng MXH của bộ Comic",
  })
  listComicPublishJobs(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.socialPublishService.listComicPublishJobs(id);
  }

  @Post("social/publish-jobs/:jobId/retry")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: "Thử lại một lệnh đăng MXH bị lỗi" })
  retrySocialPublishJob(@Param("jobId", new ParseUUIDPipe()) jobId: string) {
    return this.socialPublishService.retryPublishJob(jobId);
  }
}
