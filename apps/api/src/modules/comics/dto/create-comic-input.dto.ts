import { Type } from "class-transformer";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateComicInputDto {
  @ApiProperty({
    description: "UUID của câu chuyện gốc (Story)",
    example: "550e8400-e29b-41d4-a716-446655440000",
  })
  @IsUUID()
  storyId!: string;

  @ApiPropertyOptional({
    description:
      "UUID của ArtStyle (nếu bỏ trống sẽ tự động chọn ArtStyle mặc định)",
    example: "550e8400-e29b-41d4-a716-446655440001",
  })
  @IsOptional()
  @IsUUID()
  artStyleId?: string;

  @ApiPropertyOptional({
    enum: [
      "CHARACTER_COMIC",
      "SYMBOLIC_ABSTRACT",
      "POV_FIRST_PERSON",
      "SINGLE_OBJECT_TIMELINE",
      "TEXT_MESSAGE_DIARY",
      "LISTICLE_HEALING",
    ],
    default: "CHARACTER_COMIC",
  })
  @IsOptional()
  @IsIn([
    "CHARACTER_COMIC",
    "SYMBOLIC_ABSTRACT",
    "POV_FIRST_PERSON",
    "SINGLE_OBJECT_TIMELINE",
    "TEXT_MESSAGE_DIARY",
    "LISTICLE_HEALING",
  ])
  direction?:
    | "CHARACTER_COMIC"
    | "SYMBOLIC_ABSTRACT"
    | "POV_FIRST_PERSON"
    | "SINGLE_OBJECT_TIMELINE"
    | "TEXT_MESSAGE_DIARY"
    | "LISTICLE_HEALING";

  @ApiPropertyOptional({
    description: "Tiêu đề Comic (mặc định lấy theo tiêu đề Story)",
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  title?: string;

  @ApiPropertyOptional({
    description: "Số lượng panel mục tiêu (4 - 20 panels)",
    default: 12,
    minimum: 1,
    maximum: 30,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  targetPanelCount?: number;

  @ApiPropertyOptional({
    enum: ["auto", "gemini", "openai", "fallback"],
    default: "auto",
  })
  @IsOptional()
  @IsIn(["auto", "gemini", "openai", "fallback"])
  provider?: "auto" | "gemini" | "openai" | "fallback";

  @ApiPropertyOptional({
    description:
      "Nếu false sẽ chỉ tạo Comic ở trạng thái DRAFT, không tự động gọi API AI sinh Storyboard",
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  autoGenerateStoryboard?: boolean;
}

export class CreateComicVersionInputDto {
  @ApiPropertyOptional({
    description: "Số lượng panel cho version mới",
    default: 12,
    minimum: 1,
    maximum: 30,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  targetPanelCount?: number;

  @ApiPropertyOptional({
    enum: ["auto", "gemini", "openai", "fallback"],
    default: "auto",
  })
  @IsOptional()
  @IsIn(["auto", "gemini", "openai", "fallback"])
  provider?: "auto" | "gemini" | "openai" | "fallback";

  @ApiPropertyOptional({
    description:
      "Nếu false sẽ chỉ tạo Comic ở trạng thái DRAFT, không tự động gọi API AI sinh Storyboard",
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  autoGenerateStoryboard?: boolean;
}
