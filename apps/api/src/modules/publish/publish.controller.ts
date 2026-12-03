import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { PublishPackageService } from "./publish-package.service.js";

@ApiTags("Publish & Export")
@Controller()
export class PublishController {
  constructor(private readonly publishService: PublishPackageService) {}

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
}
