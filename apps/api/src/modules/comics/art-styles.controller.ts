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
  Res,
} from "@nestjs/common";
import { ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { ArtStylesService } from "./art-styles.service.js";

@ApiTags("Art Styles")
@Controller("art-styles")
export class ArtStylesController {
  constructor(private readonly artStylesService: ArtStylesService) {}

  @Get()
  @ApiOperation({
    summary: "Lấy danh sách các ArtStyle đang bật (data-driven)",
  })
  findAll() {
    return this.artStylesService.findAllActive();
  }

  @Post()
  @ApiOperation({
    summary:
      "Tạo ArtStyle mới (tự cấu hình basePrompt, colorPalette & visualRules)",
  })
  @ApiBody({
    schema: {
      type: "object",
      required: ["name", "slug", "basePrompt"],
      properties: {
        name: { type: "string", example: "Màu Nước Buồn" },
        slug: { type: "string", example: "sad-watercolor" },
        description: { type: "string" },
        basePrompt: { type: "string" },
        negativePrompt: { type: "string" },
        colorPalette: { type: "object" },
        visualRules: { type: "object" },
        isDefault: { type: "boolean", example: false },
      },
    },
  })
  create(@Body() body: Record<string, unknown>) {
    return this.artStylesService.create(body);
  }

  @Patch(":id")
  @ApiOperation({
    summary:
      "Cập nhật ArtStyle (đổi màu, viền, hộp chữ, prompt không cần sửa code)",
  })
  update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.artStylesService.update(id, body);
  }

  @Post(":id/style-reference")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Upload ảnh mẫu phong cách (Style Reference Image) cho ArtStyle để gửi kèm khi vẽ AI",
  })
  uploadStyleReference(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.artStylesService.uploadStyleReference(id, body);
  }

  @Delete(":id/style-reference")
  @ApiOperation({
    summary: "Gỡ ảnh mẫu phong cách khỏi ArtStyle",
  })
  deleteStyleReference(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.artStylesService.deleteStyleReference(id);
  }

  @Get(":id/style-reference/content")
  @ApiOperation({
    summary: "Xem/stream ảnh mẫu phong cách của ArtStyle",
  })
  async getStyleReferenceContent(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Res() res: Response,
  ) {
    const result = await this.artStylesService.getStyleReferenceContent(id);
    if (result.publicUrl) {
      return res.redirect(302, result.publicUrl);
    }
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "no-cache");
    res.send(result.buffer);
  }
}
