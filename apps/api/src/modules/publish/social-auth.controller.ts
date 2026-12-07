import {
  Body,
  Controller,
  Delete,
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
import { SocialAccountsService } from "./social-accounts.service.js";

@ApiTags("Social Accounts & OAuth")
@Controller("social")
export class SocialAuthController {
  constructor(private readonly accountsService: SocialAccountsService) {}

  @Get("auth/status")
  @ApiOperation({
    summary: "Kiểm tra trạng thái cấu hình Meta OAuth trên server",
  })
  getAuthStatus() {
    return this.accountsService.getAuthStatus();
  }

  @Get("auth/meta/url")
  @ApiOperation({
    summary: "Lấy link OAuth để kết nối Facebook Page & Instagram Carousel",
  })
  getMetaAuthUrl() {
    return this.accountsService.buildMetaAuthUrl();
  }

  @Get("auth/meta/callback")
  @ApiOperation({
    summary: "OAuth callback nhận code từ Meta và lưu Facebook Page / Instagram",
  })
  async handleMetaCallback(
    @Query("code") code: string | undefined,
    @Query("state") state: string | undefined,
    @Query("error") error: string | undefined,
    @Query("error_description") errorDescription: string | undefined,
    @Res() res: Response,
  ) {
    const result = await this.accountsService.handleMetaCallback({
      code,
      state,
      error,
      errorDescription,
    });
    return res.redirect(302, result.redirectUrl);
  }

  @Get("accounts")
  @ApiOperation({
    summary: "Danh sách kênh mạng xã hội (Facebook/Instagram/TikTok) đã kết nối",
  })
  listAccounts() {
    return this.accountsService.listAccounts();
  }

  @Post("accounts/manual")
  @ApiOperation({
    summary: "Kết nối thủ công Facebook Page / Instagram bằng Access Token",
  })
  connectManualAccount(@Body() body: Record<string, unknown>) {
    return this.accountsService.connectManualAccount(body);
  }

  @Delete("accounts/:id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Ngắt kết nối một kênh mạng xã hội" })
  deleteAccount(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.accountsService.deleteAccount(id);
  }
}
