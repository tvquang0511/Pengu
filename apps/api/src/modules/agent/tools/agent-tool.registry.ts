import { Injectable, Optional } from "@nestjs/common";
import {
  runWithAiContext,
  type AiRouteOverride,
} from "../../ai/ai-execution-context.js";
import type {
  AgentToolContext,
  AgentToolDefinition,
  AgentToolResult,
} from "./agent-tool.interface.js";
import { DiscoveryToolsProvider } from "./discovery.tools.js";
import { ProductionToolsProvider } from "./production.tools.js";
import { PublishAndControlToolsProvider } from "./publish-and-control.tools.js";
import { RefinementToolsProvider } from "./refinement.tools.js";

@Injectable()
export class AgentToolRegistry {
  private readonly toolsMap = new Map<string, AgentToolDefinition>();

  constructor(
    discoveryTools: DiscoveryToolsProvider,
    productionTools: ProductionToolsProvider,
    publishTools: PublishAndControlToolsProvider,
    @Optional() refinementTools?: RefinementToolsProvider,
  ) {
    const all = [
      ...discoveryTools.getTools(),
      ...productionTools.getTools(),
      ...publishTools.getTools(),
      ...(refinementTools?.getTools() ?? []),
    ];
    for (const tool of all) {
      this.toolsMap.set(tool.name, tool);
    }
  }

  getAllTools(): AgentToolDefinition[] {
    return Array.from(this.toolsMap.values());
  }

  getTool(name: string): AgentToolDefinition | undefined {
    return this.toolsMap.get(name);
  }

  async executeTool(
    toolName: string,
    rawArgs: Record<string, unknown>,
    ctx: AgentToolContext,
  ): Promise<AgentToolResult> {
    const tool = this.toolsMap.get(toolName);
    if (!tool) {
      return {
        ok: false,
        errorCode: "UNKNOWN_TOOL",
        summary: `Công cụ "${toolName}" không tồn tại. Danh sách hợp lệ: ${Array.from(this.toolsMap.keys()).join(", ")}.`,
      };
    }

    // HARD GUARDRAIL #1: No-Render-Before-Lint Gate
    if (
      (toolName === "dispatch_panel_images" ||
        toolName === "render_comic_slides") &&
      !ctx.state.lastLint
    ) {
      return {
        ok: false,
        errorCode: "LINT_REQUIRED_BEFORE_ARTWORK",
        summary:
          "Chốt chặn chất lượng: Phải gọi lint_storyboard trước khi vẽ ảnh hoặc render slide.",
      };
    }

    const parsed = tool.inputSchema.safeParse(rawArgs ?? {});
    if (!parsed.success) {
      return {
        ok: false,
        errorCode: "INVALID_TOOL_ARGUMENTS",
        summary: `Tham số gọi ${toolName} chưa hợp lệ: ${parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ")}`,
      };
    }

    const stepOverride = (parsed.data as { aiOverride?: AiRouteOverride })
      ?.aiOverride;

    return runWithAiContext(
      {
        ownerId: ctx.ownerId,
        correlationId: ctx.runId,
        comicId: ctx.comicId ?? undefined,
        operation: `agent:${toolName}`,
        runRoutingOverrides: ctx.routingOverrides,
        stepOverride,
      },
      async () => {
        try {
          return await tool.execute(parsed.data, ctx);
        } catch (error) {
          return {
            ok: false,
            errorCode: "TOOL_EXECUTION_ERROR",
            retryable: true,
            summary: `Lỗi khi chạy ${toolName}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          };
        }
      },
    );
  }
}
