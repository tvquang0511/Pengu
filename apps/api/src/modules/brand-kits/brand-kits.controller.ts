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
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { BrandKitsService } from "./brand-kits.service.js";

@ApiTags("Brand Kits (Channel Identity)")
@Controller("brand-kits")
export class BrandKitsController {
  constructor(private readonly brandKits: BrandKitsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách Brand Kit (Hồ sơ kênh)" })
  list() {
    return this.brandKits.list();
  }

  @Get("default")
  @ApiOperation({
    summary:
      "Lấy Brand Kit mặc định (trả về Virtual Default an toàn nếu chưa tạo)",
  })
  getDefault() {
    return this.brandKits.getDefault();
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Tạo Brand Kit mới" })
  create(@Body() body: Record<string, unknown>) {
    return this.brandKits.create(body as any);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Cập nhật Brand Kit hoặc đặt làm mặc định" })
  update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.brandKits.update(id, body as any);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xóa Brand Kit" })
  remove(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.brandKits.remove(id);
  }
}
