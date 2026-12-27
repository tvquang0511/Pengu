import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import {
  extractIdempotencyKey,
  IdempotencyService,
} from "../../core/idempotency/idempotency.service.js";
import type { CaptionPlatform } from "../ai/prompts/social-caption.prompt.js";
import { PublishPackageService } from "./publish-package.service.js";
import { SocialPublishService } from "./social-publish.service.js";

@ApiTags("Publish & Export")
@Controller()
export class PublishController {
  constructor(
    private readonly publishService: PublishPackageService,
    private readonly socialPublishService: SocialPublishService,
    @Optional() private readonly idempotency?: IdempotencyService,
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

  @Post("comics/:id/captions")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Sinh Smart Caption + CTA + Hashtags chuẩn riêng cho Facebook / Instagram / TikTok theo Brand Kit",
  })
  generateSmartCaption(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body()
    body?: {
      platform?: CaptionPlatform;
      versionId?: string;
      brandKitId?: string;
      customNote?: string;
    },
  ) {
    return this.publishService.generateSmartCaption(id, body ?? {});
  }

  @Get("comics/:id/caption-prompt")
  @ApiOperation({
    summary:
      "Tạo Prompt Copy-Paste để sinh Caption miễn phí qua ChatGPT / Gemini Web",
  })
  getCaptionPrompt(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query("platform") platform?: CaptionPlatform,
    @Query("versionId") versionId?: string,
    @Query("brandKitId") brandKitId?: string,
  ) {
    return this.publishService.getCaptionPrompt(id, {
      platform,
      versionId,
      brandKitId,
    });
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
    @Headers() headers?: Record<string, string | string[] | undefined>,
  ) {
    const key = extractIdempotencyKey(headers, body);
    if (this.idempotency && key) {
      return this.idempotency.execute({
        key,
        scope: "social_publish",
        payload: { comicId: id, ...body },
        handler: () => this.socialPublishService.createPublishJobs(id, body),
      });
    }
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
