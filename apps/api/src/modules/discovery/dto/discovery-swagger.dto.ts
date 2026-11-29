import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateDiscoverySourceSwaggerDto {
  @ApiProperty({
    example: "VnExpress - Tâm sự",
    description: "Tên hiển thị của nguồn thu thập",
  })
  name!: string;

  @ApiProperty({
    enum: [
      "RSS",
      "URLS",
      "REDDIT",
      "YOUTUBE_COMMENTS",
      "YOUTUBE_TRANSCRIPT",
      "SEED_MATRIX",
    ],
    example: "RSS",
    description: "Loại nguồn thu thập",
  })
  type!: string;

  @ApiProperty({
    example: {
      feedUrl: "https://vnexpress.net/rss/tam-su.rss",
      limit: 10,
    },
    description: "Cấu hình chi tiết theo từng loại nguồn (RSS cần feedUrl & limit)",
  })
  config!: Record<string, unknown>;

  @ApiPropertyOptional({
    example: "tinh-yeu",
    default: "tinh-yeu",
    description: "Chủ đề phân loại (tinh-yeu, gia-dinh, doi-thuong, cong-so)",
  })
  category?: string;

  @ApiPropertyOptional({
    example: "vi",
    default: "vi",
  })
  language?: string;

  @ApiPropertyOptional({ example: true, default: true })
  isEnabled?: boolean;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description: "Tự động đẩy vào hàng đợi AI chấm điểm sau khi thu thập",
  })
  autoScore?: boolean;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description: "Tự động mở link bài báo lấy trọn nội dung dài bằng Readability",
  })
  fetchFullArticle?: boolean;
}

export class UpdateDiscoverySourceSwaggerDto {
  @ApiPropertyOptional({ example: "VnExpress - Tâm sự (Cập nhật)" })
  name?: string;

  @ApiPropertyOptional({
    example: { feedUrl: "https://vnexpress.net/rss/tam-su.rss", limit: 15 },
  })
  config?: Record<string, unknown>;

  @ApiPropertyOptional({ example: "tinh-yeu" })
  category?: string;

  @ApiPropertyOptional({ example: "vi" })
  language?: string;

  @ApiPropertyOptional({ example: true })
  isEnabled?: boolean;

  @ApiPropertyOptional({ example: true })
  autoScore?: boolean;

  @ApiPropertyOptional({ example: true })
  fetchFullArticle?: boolean;
}

export class CollectFromRssSwaggerDto {
  @ApiProperty({
    example: "https://vnexpress.net/rss/tam-su.rss",
    description: "URL của RSS/Atom feed",
  })
  feedUrl!: string;

  @ApiPropertyOptional({ example: "VnExpress - Tâm sự" })
  sourceName?: string;

  @ApiPropertyOptional({ example: 10, default: 10, minimum: 1, maximum: 30 })
  limit?: number;

  @ApiPropertyOptional({ example: true, default: true })
  autoScore?: boolean;

  @ApiPropertyOptional({ example: true, default: true })
  fetchFullArticle?: boolean;

  @ApiPropertyOptional({ example: "vi", default: "vi" })
  language?: string;

  @ApiPropertyOptional({ example: "tinh-yeu" })
  category?: string;
}

export class CollectFromUrlsSwaggerDto {
  @ApiProperty({
    type: [String],
    example: ["https://vnexpress.net/tam-su-chuyen-tinh-4800000.html"],
    description: "Danh sách URL bài viết (tối đa 20 link/lần)",
  })
  urls!: string[];

  @ApiPropertyOptional({ example: "Sưu tầm thủ công" })
  sourceName?: string;

  @ApiPropertyOptional({ example: true, default: true })
  autoScore?: boolean;

  @ApiPropertyOptional({ example: "vi", default: "vi" })
  language?: string;

  @ApiPropertyOptional({ example: "tinh-yeu" })
  category?: string;
}

export class CandidateDecisionSwaggerDto {
  @ApiProperty({
    enum: ["APPROVED", "REJECTED"],
    example: "APPROVED",
    description: "Duyệt để sản xuất Comic hoặc loại bỏ",
  })
  decision!: "APPROVED" | "REJECTED";

  @ApiPropertyOptional({
    example: true,
    default: true,
    description: "Tự động đẩy sang Công đoạn 2 (Story Adaptation) nếu APPROVED",
  })
  autoAdapt?: boolean;
}

export class UpdateCandidateSwaggerDto {
  @ApiPropertyOptional({ example: "Tiêu đề đã biên tập gọn lại" })
  title?: string;

  @ApiPropertyOptional({ example: "Nội dung câu chuyện đã chỉnh sửa sạch..." })
  originalText?: string;

  @ApiPropertyOptional({ example: true })
  isBookmarked?: boolean;

  @ApiPropertyOptional({ example: "Ý tưởng: vẽ cảnh mưa chiều rất đắt giá" })
  editorNote?: string;
}

export class BulkCandidateActionSwaggerDto {
  @ApiProperty({ type: [String], example: ["550e8400-e29b-41d4-a716-446655440000"] })
  ids!: string[];

  @ApiProperty({ enum: ["APPROVE", "REJECT", "DELETE", "RESCORE"], example: "DELETE" })
  action!: "APPROVE" | "REJECT" | "DELETE" | "RESCORE";

  @ApiPropertyOptional({ example: true, default: true })
  autoAdapt?: boolean;
}

export class CreateManualCandidateSwaggerDto {
  @ApiProperty({ example: "Chiếc ô rách dưới cơn mưa chiều" })
  title!: string;

  @ApiProperty({
    example: "Anh và em quen nhau từ những năm đại học nghèo khó...",
  })
  originalText!: string;

  @ApiPropertyOptional({ example: "Facebook Confession" })
  sourceName?: string;

  @ApiPropertyOptional({ example: "tinh-yeu" })
  category?: string;

  @ApiPropertyOptional({ example: true, default: true })
  autoScore?: boolean;
}

export class UpdateCollectorSettingsSwaggerDto {
  @ApiPropertyOptional({ example: 120 })
  minContentLength?: number;

  @ApiPropertyOptional({ example: 8000 })
  maxContentLength?: number;

  @ApiPropertyOptional({
    type: [String],
    example: ["tuyển dụng", "quảng cáo", "khuyến mãi"],
  })
  blacklistKeywords?: string[];

  @ApiPropertyOptional({
    type: [String],
    example: ["tình yêu", "người yêu", "chia tay", "vợ chồng"],
  })
  includeKeywords?: string[];
}
