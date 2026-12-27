import { Global, Module } from "@nestjs/common";
import { AiCredentialsController } from "./ai-credentials.controller.js";
import { AiCredentialsService } from "./ai-credentials.service.js";
import { AiUsageController } from "./ai-usage.controller.js";
import { AiUsageGuardService } from "./ai-usage-guard.service.js";
import { AiService } from "./ai.service.js";
import { FallbackLlmProvider } from "./providers/fallback-llm.provider.js";
import { GeminiLlmProvider } from "./providers/gemini-llm.provider.js";
import { OpenAiLlmProvider } from "./providers/openai-llm.provider.js";

@Global()
@Module({
  controllers: [AiCredentialsController, AiUsageController],
  providers: [
    AiCredentialsService,
    AiUsageGuardService,
    GeminiLlmProvider,
    OpenAiLlmProvider,
    FallbackLlmProvider,
    AiService,
  ],
  exports: [AiCredentialsService, AiUsageGuardService, AiService],
})
export class AiModule {}
