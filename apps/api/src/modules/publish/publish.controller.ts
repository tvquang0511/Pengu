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
  Patch,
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
import type { SocialPlatformType } from "./providers/social-publisher.interface.js";
import { PublishPackageService } from "./publish-package.service.js";
import { resolveOwnerId } from "./social-publish.constants.js";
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
      "Đăng ngay hoặc hẹn giờ bộ Comic lên nhiều kênh / Nhóm kênh (FB, IG, Telegram, Webhook, TikTok)",
  })
  createSocialPublishJobs(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers?: Record<string, string | string[] | undefined>,
  ) {
    const ownerId = resolveOwnerId(headers?.["x-owner-id"]);
    const key = extractIdempotencyKey(headers, body);
    if (this.idempotency && key) {
      return this.idempotency.execute({
        key,
        scope: "social_publish",
        payload: { ownerId, comicId: id, ...body },
        handler: () =>
          this.socialPublishService.createPublishJobs(id, body, ownerId),
      });
    }
    return this.socialPublishService.createPublishJobs(id, body, ownerId);
  }

  @Get("comics/:id/social-publish/jobs")
  @ApiOperation({
    summary: "Xem lịch sử & trạng thái các lệnh đăng MXH của bộ Comic",
  })
  listComicPublishJobs(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.socialPublishService.listComicPublishJobs(
      id,
      resolveOwnerId(ownerHeader),
    );
  }

  @Get("social/publish-jobs")
  @ApiOperation({
    summary:
      "Bảng Lịch & Nhật ký Xuất bản tập trung trên mọi kênh của workspace",
  })
  listAllPublishJobs(
    @Headers("x-owner-id") ownerHeader?: string,
    @Query("status") status?: string,
    @Query("platform") platform?: SocialPlatformType,
    @Query("socialAccountId") socialAccountId?: string,
    @Query("comicId") comicId?: string,
    @Query("limit") limit?: string,
  ) {
    return this.socialPublishService.listAllPublishJobs(
      resolveOwnerId(ownerHeader),
      {
        status,
        platform,
        socialAccountId,
        comicId,
        limit: limit ? Number(limit) : undefined,
      },
    );
  }

  @Patch("social/publish-jobs/:jobId")
  @ApiOperation({
    summary: "Đổi giờ hẹn đăng, sửa caption, hoặc hủy lịch (CANCELLED)",
  })
  updateSocialPublishJob(
    @Param("jobId", new ParseUUIDPipe()) jobId: string,
    @Body() body: Record<string, unknown>,
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.socialPublishService.updatePublishJob(
      jobId,
      body,
      resolveOwnerId(ownerHeader),
    );
  }

  @Post("social/publish-jobs/:jobId/retry")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: "Thử lại một lệnh đăng MXH bị lỗi" })
  retrySocialPublishJob(
    @Param("jobId", new ParseUUIDPipe()) jobId: string,
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.socialPublishService.retryPublishJob(
      jobId,
      resolveOwnerId(ownerHeader),
    );
  }
}
