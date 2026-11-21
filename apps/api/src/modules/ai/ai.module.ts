import { Global, Module } from "@nestjs/common";
import { AiService } from "./ai.service.js";
import { FallbackLlmProvider } from "./providers/fallback-llm.provider.js";
import { GeminiLlmProvider } from "./providers/gemini-llm.provider.js";
import { OpenAiLlmProvider } from "./providers/openai-llm.provider.js";

@Global()
@Module({
  providers: [
    GeminiLlmProvider,
    OpenAiLlmProvider,
    FallbackLlmProvider,
    AiService,
  ],
  exports: [AiService],
})
export class AiModule {}
