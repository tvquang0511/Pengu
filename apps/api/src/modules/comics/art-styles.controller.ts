import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from "@nestjs/common";
import { ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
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
}
