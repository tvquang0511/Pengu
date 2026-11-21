import { Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class AdaptStoryInputDto {
  @ApiPropertyOptional({
    enum: ["auto", "gemini", "openai", "fallback"],
    default: "auto",
  })
  @IsOptional()
  @IsIn(["auto", "gemini", "openai", "fallback"])
  provider?: "auto" | "gemini" | "openai" | "fallback";

  @ApiPropertyOptional({ example: "humorous" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  tone?: string;

  @ApiPropertyOptional({ default: 12, minimum: 1, maximum: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  targetPanelCount?: number;
}
