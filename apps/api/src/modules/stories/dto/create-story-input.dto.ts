import { IsOptional, IsString, IsUrl, MaxLength, MinLength } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateStoryInputDto {
  @ApiProperty({
    example: "Chuyện đi làm sáng thứ Hai",
    description: "Tiêu đề câu chuyện",
  })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title!: string;

  @ApiProperty({
    example:
      "Sáng thứ Hai hẹn đồng hồ 6h30 dậy tập thể dục, tắt chuông chợp mắt 5 phút mở mắt ra đã 8h45...",
    description: "Nội dung câu chuyện gốc",
  })
  @IsString()
  @MinLength(1)
  originalText!: string;

  @ApiPropertyOptional({ example: "https://example.com/story-1" })
  @IsOptional()
  @IsUrl()
  sourceUrl?: string;

  @ApiPropertyOptional({ example: "Chuyện công sở" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  sourceTitle?: string;

  @ApiPropertyOptional({ example: "vi", default: "vi" })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;
}
