import { Injectable, Logger, Optional } from "@nestjs/common";
import { AiCredentialsService } from "../../ai/ai-credentials.service.js";
import { AiTaskRoutingService } from "../../ai/ai-task-routing.service.js";
import { AiUsageGuardService } from "../../ai/ai-usage-guard.service.js";
import type { AgentToolDefinition } from "../tools/agent-tool.interface.js";

export interface AgentLlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AgentLlmTurnResult {
  thought: string;
  toolCall: {
    name: string;
    arguments: Record<string, unknown>;
  } | null;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
}

/**
 * Extract tool call from text responses when a model (e.g. Qwen/DeepSeek on vLLM)
 * outputs `<think>...</think><tool_call>{"name":...,"arguments":...}</tool_call>`
 * or raw JSON `{ "tool": ..., "arguments": ... }` instead of native tool_calls.
 */
export function parseFallbackToolCallFromText(rawText: string): {
  thought: string;
  toolCall: { name: string; arguments: Record<string, unknown> } | null;
} {
  const thinkMatch = rawText.match(/<think>([\s\S]*?)<\/think>/i);
  const thoughtFromThink = thinkMatch?.[1]?.trim() ?? "";
  const cleaned = rawText.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

  // 1. <tool_call>{...}</tool_call>
  const tagMatch = cleaned.match(/<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/i);
  const candidates: string[] = [];
  if (tagMatch?.[1]) candidates.push(tagMatch[1].trim());

  // 2. ```json {...} ```
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch?.[1]) candidates.push(fenceMatch[1].trim());

  // 3. First {...} object in cleaned text
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  }

  for (const rawJson of candidates) {
    try {
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const name = String(
        parsed.name ?? parsed.tool ?? parsed.toolName ?? "",
      ).trim();
      if (!name) continue;
      const rawArgs =
        parsed.arguments ?? parsed.input ?? parsed.params ?? parsed.args ?? {};
      const args =
        typeof rawArgs === "string"
          ? (JSON.parse(rawArgs) as Record<string, unknown>)
          : rawArgs && typeof rawArgs === "object"
            ? (rawArgs as Record<string, unknown>)
            : {};

      const residualThought = cleaned
        .replace(/<tool_call>[\s\S]*?<\/tool_call>/gi, "")
        .replace(/```(?:json)?[\s\S]*?```/gi, "")
        .trim();

      return {
        thought:
          thoughtFromThink ||
          (residualThought && !residualThought.startsWith("{")
            ? residualThought
            : `Gọi công cụ ${name}`),
        toolCall: { name, arguments: args },
      };
    } catch {
      // try next candidate
    }
  }

  return {
    thought: thoughtFromThink || cleaned,
    toolCall: null,
  };
}

@Injectable()
export class AgentLlmClient {
  private readonly logger = new Logger(AgentLlmClient.name);

  constructor(
    @Optional() private readonly taskRouting?: AiTaskRoutingService,
    @Optional() private readonly credentials?: AiCredentialsService,
    @Optional() private readonly usageGuard?: AiUsageGuardService,
  ) {}

  private resolveCandidates(): Array<{
    provider: "openai" | "gemini";
    apiKey: string;
    baseUrl?: string;
    model: string;
    keySource: "BYOK" | "SYSTEM_ENV";
    strict: boolean;
  }> {
    const route = this.taskRouting?.resolveRoute("AGENT_PLANNER");
    const list: Array<{
      provider: "openai" | "gemini";
      apiKey: string;
      baseUrl?: string;
      model: string;
      keySource: "BYOK" | "SYSTEM_ENV";
      strict: boolean;
    }> = [];

    const pushOpenAi = (
      override?: {
        apiKey?: string;
        baseUrl?: string;
        model?: string;
        keySource?: "BYOK" | "SYSTEM_ENV";
      },
      strict = false,
    ) => {
      const byok = this.credentials?.getCachedCredential("LLM", "openai");
      const apiKey =
        override?.apiKey ||
        byok?.apiKey ||
        (process.env.OPENAI_API_KEY ?? process.env.FITAI_API_KEY ?? "").trim();
      if (!apiKey) return;
      const baseUrl = (
        override?.baseUrl ||
        byok?.baseUrl ||
        process.env.OPENAI_BASE_URL ||
        "https://api.openai.com/v1"
      )
        .trim()
        .replace(/\/$/, "");
      const model = (
        override?.model ||
        byok?.model ||
        process.env.OPENAI_MODEL ||
        "gpt-4o-mini"
      ).trim();
      list.push({
        provider: "openai",
        apiKey,
        baseUrl,
        model,
        keySource: override?.keySource ?? (byok ? "BYOK" : "SYSTEM_ENV"),
        strict,
      });
    };

    const pushGemini = (
      override?: {
        apiKey?: string;
        model?: string;
        keySource?: "BYOK" | "SYSTEM_ENV";
      },
      strict = false,
    ) => {
      const byok = this.credentials?.getCachedCredential("LLM", "gemini");
      const apiKey =
        override?.apiKey || byok?.apiKey || (process.env.GEMINI_API_KEY ?? "").trim();
      if (!apiKey) return;
      const model = (
        override?.model ||
        byok?.model ||
        process.env.GEMINI_MODEL ||
        "gemini-2.5-flash"
      ).trim();
      list.push({
        provider: "gemini",
        apiKey,
        model,
        keySource: override?.keySource ?? (byok ? "BYOK" : "SYSTEM_ENV"),
        strict,
      });
    };

    if (route?.provider === "gemini") {
      pushGemini(
        {
          apiKey: route.apiKey,
          model: route.modelOverride,
          keySource: route.credentialId ? "BYOK" : undefined,
        },
        Boolean(route.strict),
      );
      if (!route.strict) pushOpenAi();
    } else if (route?.provider === "openai") {
      pushOpenAi(
        {
          apiKey: route.apiKey,
          baseUrl: route.baseUrl,
          model: route.modelOverride,
          keySource: route.credentialId ? "BYOK" : undefined,
        },
        Boolean(route.strict),
      );
      if (!route.strict) pushGemini();
    } else {
      pushOpenAi();
      pushGemini();
    }

    return list;
  }

  private async callOpenAiProtocol(
    cfg: {
      apiKey: string;
      baseUrl: string;
      model: string;
    },
    messages: AgentLlmMessage[],
    tools: AgentToolDefinition[],
  ): Promise<AgentLlmTurnResult> {
    const startedAt = Date.now();
    const openAiTools = tools.map((t) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parametersJsonSchema,
      },
    }));

    const isQwen = cfg.model.toLowerCase().includes("qwen");
    const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        tools: openAiTools,
        tool_choice: "auto",
        temperature: 0.2,
        max_tokens: 1200,
        ...(isQwen
          ? { chat_template_kwargs: { enable_thinking: false } }
          : {}),
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(`OpenAI-compatible HTTP ${response.status}: ${errText.slice(0, 260)}`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{
            function?: { name?: string; arguments?: string };
          }>;
        };
      }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const msg = payload.choices?.[0]?.message;
    const rawContent = String(msg?.content ?? "").trim();
    const inputTokens = Number(payload.usage?.prompt_tokens ?? 0);
    const outputTokens = Number(payload.usage?.completion_tokens ?? 0);
    const durationMs = Date.now() - startedAt;

    const nativeCall = msg?.tool_calls?.[0]?.function;
    if (nativeCall?.name) {
      let args: Record<string, unknown> = {};
      if (nativeCall.arguments) {
        try {
          args = JSON.parse(nativeCall.arguments) as Record<string, unknown>;
        } catch {
          args = {};
        }
      }
      const cleanThought = rawContent
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .trim();
      return {
        thought: cleanThought || `Gọi công cụ ${nativeCall.name}`,
        toolCall: { name: nativeCall.name.trim(), arguments: args },
        provider: "openai",
        model: cfg.model,
        inputTokens,
        outputTokens,
        durationMs,
      };
    }

    const parsed = parseFallbackToolCallFromText(rawContent);
    return {
      thought: parsed.thought,
      toolCall: parsed.toolCall,
      provider: "openai",
      model: cfg.model,
      inputTokens,
      outputTokens,
      durationMs,
    };
  }

  private async callGeminiProtocol(
    cfg: { apiKey: string; model: string },
    messages: AgentLlmMessage[],
    tools: AgentToolDefinition[],
  ): Promise<AgentLlmTurnResult> {
    const startedAt = Date.now();
    const systemMsg = messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");
    const contents = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

    const functionDeclarations = tools.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.parametersJsonSchema,
    }));

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: systemMsg
          ? { parts: [{ text: systemMsg }] }
          : undefined,
        contents,
        tools: [{ functionDeclarations }],
        toolConfig: {
          functionCallingConfig: {
            mode: "ANY",
          },
        },
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 1200,
        },
      }),
      signal: AbortSignal.timeout(90_000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(`Gemini HTTP ${response.status}: ${errText.slice(0, 260)}`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            text?: string;
            functionCall?: { name?: string; args?: Record<string, unknown> };
          }>;
        };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
      };
    };

    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    const textParts = parts
      .map((p) => p.text ?? "")
      .filter(Boolean)
      .join("\n")
      .trim();
    const fnCall = parts.find((p) => p.functionCall?.name)?.functionCall;
    const inputTokens = Number(payload.usageMetadata?.promptTokenCount ?? 0);
    const outputTokens = Number(
      payload.usageMetadata?.candidatesTokenCount ?? 0,
    );
    const durationMs = Date.now() - startedAt;

    if (fnCall?.name) {
      return {
        thought: textParts || `Gọi công cụ ${fnCall.name}`,
        toolCall: {
          name: fnCall.name.trim(),
          arguments: (fnCall.args ?? {}) as Record<string, unknown>,
        },
        provider: "gemini",
        model: cfg.model,
        inputTokens,
        outputTokens,
        durationMs,
      };
    }

    const parsed = parseFallbackToolCallFromText(textParts);
    return {
      thought: parsed.thought,
      toolCall: parsed.toolCall,
      provider: "gemini",
      model: cfg.model,
      inputTokens,
      outputTokens,
      durationMs,
    };
  }

  async decideNextAction(
    messages: AgentLlmMessage[],
    tools: AgentToolDefinition[],
  ): Promise<AgentLlmTurnResult> {
    const candidates = this.resolveCandidates();
    if (candidates.length === 0) {
      throw new Error(
        "Chưa cấu hình LLM API Key nào (BYOK hoặc .env) cho AGENT_PLANNER.",
      );
    }

    await this.usageGuard?.assertWithinBudget({
      category: "LLM",
      provider: candidates[0].provider,
      operation: "AGENT_PLANNER",
    });

    let lastError: unknown;
    for (const candidate of candidates) {
      this.logger.log(
        `AGENT_PLANNER calling ${candidate.provider} (${candidate.model})...`,
      );
      try {
        const result =
          candidate.provider === "openai"
            ? await this.callOpenAiProtocol(
                {
                  apiKey: candidate.apiKey,
                  baseUrl: candidate.baseUrl ?? "https://api.openai.com/v1",
                  model: candidate.model,
                },
                messages,
                tools,
              )
            : await this.callGeminiProtocol(
                {
                  apiKey: candidate.apiKey,
                  model: candidate.model,
                },
                messages,
                tools,
              );

        this.logger.log(
          `AGENT_PLANNER ${result.provider}/${result.model} -> ${result.toolCall?.name ?? "no_tool_call"} (${result.durationMs}ms)`,
        );

        await this.usageGuard?.recordUsage({
          category: "LLM",
          provider: result.provider,
          model: result.model,
          operation: "AGENT_PLANNER",
          keySource: candidate.keySource,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          durationMs: result.durationMs,
          status: "OK",
        });

        return result;
      } catch (err) {
        lastError = err;
        this.logger.warn(
          `AgentLlmClient provider "${candidate.provider}" (${candidate.model}) failed: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
        if (candidate.strict) break;
      }
    }

    throw lastError ?? new Error("AgentLlmClient failed on all providers");
  }
}
