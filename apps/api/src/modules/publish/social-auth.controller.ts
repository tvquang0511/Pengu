import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import type { SocialPlatformType } from "./providers/social-publisher.interface.js";
import { SocialAccountsService } from "./social-accounts.service.js";
import { resolveOwnerId } from "./social-publish.constants.js";

@ApiTags("Social Accounts & OAuth")
@Controller("social")
export class SocialAuthController {
  constructor(private readonly accountsService: SocialAccountsService) {}

  @Get("auth/status")
  @ApiOperation({
    summary: "Kiểm tra trạng thái cấu hình OAuth (DB/ENV) và giới hạn từng nền tảng",
  })
  getAuthStatus(@Headers("x-owner-id") ownerHeader?: string) {
    return this.accountsService.getAuthStatus(resolveOwnerId(ownerHeader));
  }

  @Get("auth/meta/url")
  @ApiOperation({
    summary: "Lấy link OAuth để kết nối Facebook Page & Instagram Carousel",
  })
  getMetaAuthUrl(@Headers("x-owner-id") ownerHeader?: string) {
    return this.accountsService.buildMetaAuthUrl(resolveOwnerId(ownerHeader));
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

  // ── Accounts ───────────────────────────────────────────────────

  @Get("accounts")
  @ApiOperation({
    summary: "Danh sách kênh MXH của workspace (hỗ trợ lọc platform, nhóm kênh)",
  })
  listAccounts(
    @Headers("x-owner-id") ownerHeader?: string,
    @Query("platform") platform?: SocialPlatformType,
    @Query("channelGroupId") channelGroupId?: string,
    @Query("includeInactive") includeInactive?: string,
  ) {
    return this.accountsService.listAccounts(resolveOwnerId(ownerHeader), {
      platform,
      channelGroupId,
      includeInactive: includeInactive === "true",
    });
  }

  @Post("accounts/manual")
  @ApiOperation({
    summary:
      "Kết nối thủ công kênh Facebook, Instagram, Telegram Channel, TikTok hoặc Webhook",
  })
  connectManualAccount(
    @Body() body: Record<string, unknown>,
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.accountsService.connectManualAccount(
      body,
      resolveOwnerId(ownerHeader),
    );
  }

  @Patch("accounts/:id")
  @ApiOperation({
    summary:
      "Cập nhật cấu hình riêng của kênh (nhóm, chữ ký, hashtag, khung giờ vàng, hạn mức/ngày)",
  })
  updateAccount(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.accountsService.updateAccount(
      id,
      body,
      resolveOwnerId(ownerHeader),
    );
  }

  @Post("accounts/:id/test")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Kiểm tra kết nối (Token / Bot / Webhook) và cập nhật trạng thái sức khỏe",
  })
  testAccountConnection(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.accountsService.testAccountConnection(
      id,
      resolveOwnerId(ownerHeader),
    );
  }

  @Delete("accounts/:id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Ngắt kết nối một kênh mạng xã hội" })
  deleteAccount(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.accountsService.deleteAccount(id, resolveOwnerId(ownerHeader));
  }

  // ── Channel Groups ─────────────────────────────────────────────

  @Get("groups")
  @ApiOperation({ summary: "Danh sách Nhóm kênh (SocialChannelGroup)" })
  listGroups(@Headers("x-owner-id") ownerHeader?: string) {
    return this.accountsService.listGroups(resolveOwnerId(ownerHeader));
  }

  @Post("groups")
  @ApiOperation({ summary: "Tạo Nhóm kênh mới để đăng đồng loạt 1-click" })
  createGroup(
    @Body() body: Record<string, unknown>,
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.accountsService.createGroup(body, resolveOwnerId(ownerHeader));
  }

  @Patch("groups/:id")
  @ApiOperation({ summary: "Cập nhật Nhóm kênh" })
  updateGroup(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: Record<string, unknown>,
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.accountsService.updateGroup(
      id,
      body,
      resolveOwnerId(ownerHeader),
    );
  }

  @Delete("groups/:id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Xóa Nhóm kênh" })
  deleteGroup(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.accountsService.deleteGroup(id, resolveOwnerId(ownerHeader));
  }

  // ── Provider OAuth Apps (DB-backed) ────────────────────────────

  @Get("provider-apps")
  @ApiOperation({
    summary: "Danh sách cấu hình OAuth App lưu trong DB (không hiển thị secret)",
  })
  listProviderApps(@Headers("x-owner-id") ownerHeader?: string) {
    return this.accountsService.listProviderApps(resolveOwnerId(ownerHeader));
  }

  @Put("provider-apps")
  @ApiOperation({
    summary: "Lưu/Cập nhật Meta hoặc TikTok OAuth App vào DB (mã hóa AES-256-GCM)",
  })
  upsertProviderApp(
    @Body() body: Record<string, unknown>,
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.accountsService.upsertProviderApp(
      body,
      resolveOwnerId(ownerHeader),
    );
  }

  @Delete("provider-apps/:platform")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Xóa cấu hình OAuth App lưu trong DB" })
  deleteProviderApp(
    @Param("platform") platform: SocialPlatformType,
    @Query("scopeOwner") scopeOwner?: "system" | "owner",
    @Headers("x-owner-id") ownerHeader?: string,
  ) {
    return this.accountsService.deleteProviderApp(
      platform,
      resolveOwnerId(ownerHeader),
      scopeOwner === "owner" ? "owner" : "system",
    );
  }
}
