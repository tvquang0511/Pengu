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
import { AiCredentialsService } from "./ai-credentials.service.js";
import { AiService } from "./ai.service.js";

@ApiTags("AI Credentials (BYOK Vault)")
@Controller("ai/credentials")
export class AiCredentialsController {
  constructor(
    private readonly credentialsService: AiCredentialsService,
    private readonly aiService: AiService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      "Danh sách API Key AI cá nhân (BYOK, đã che key) kèm trạng thái hệ thống",
  })
  async list() {
    const credentials = await this.credentialsService.listPublicCredentials();
    return {
      credentials,
      llmStatus: this.aiService.getProviderStatus(),
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Thêm API Key AI mới (mã hóa AES-256-GCM trong database)",
  })
  create(
    @Body()
    body: {
      label: string;
      category?: string;
      provider: string;
      apiKey: string;
      baseUrl?: string;
      model?: string;
      extraConfig?: Record<string, unknown>;
      isDefault?: boolean;
    },
  ) {
    return this.credentialsService.createCredential(body);
  }

  @Patch(":id")
  @ApiOperation({
    summary: "Cập nhật thông tin, trạng thái bật/tắt, mặc định hoặc xoay vòng API Key",
  })
  update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body()
    body: Partial<{
      label: string;
      apiKey: string;
      baseUrl: string;
      model: string;
      extraConfig: Record<string, unknown>;
      isEnabled: boolean;
      isDefault: boolean;
    }>,
  ) {
    return this.credentialsService.updateCredential(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xóa API Key khỏi kho mã hóa" })
  remove(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.credentialsService.deleteCredential(id);
  }

  @Post(":id/test")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Kiểm tra kết nối trực tiếp tới provider bằng API Key này" })
  test(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.credentialsService.testCredential(id);
  }
}
