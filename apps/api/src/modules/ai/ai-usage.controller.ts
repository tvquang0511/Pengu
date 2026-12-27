import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { AiUsageGuardService } from "./ai-usage-guard.service.js";

@ApiTags("AI Usage & Budget Guard")
@Controller("ai/usage")
export class AiUsageController {
  constructor(private readonly usageGuard: AiUsageGuardService) {}

  @Get("summary")
  @ApiOperation({
    summary:
      "Thống kê chi phí AI (LLM & Image) hôm nay, tháng này và 20 nhật ký gần nhất",
  })
  getSummary() {
    return this.usageGuard.getUsageSummary();
  }
}
