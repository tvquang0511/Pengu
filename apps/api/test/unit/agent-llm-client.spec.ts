import { describe, expect, it } from "vitest";
import { parseFallbackToolCallFromText } from "../../src/modules/agent/llm/agent-llm.client.js";

describe("parseFallbackToolCallFromText (Qwen/vLLM Dual-Protocol Parser)", () => {
  it("strips <think> block and extracts <tool_call> JSON", () => {
    const raw = `<think>
Tôi cần kiểm định Storyboard trước khi vẽ tranh.
</think>
<tool_call>
{"name": "lint_storyboard", "arguments": {"mode": "full"}}
</tool_call>`;

    const res = parseFallbackToolCallFromText(raw);
    expect(res.thought).toContain("kiểm định Storyboard");
    expect(res.toolCall).toEqual({
      name: "lint_storyboard",
      arguments: { mode: "full" },
    });
  });

  it("extracts JSON tool call from markdown code fence", () => {
    const raw = `Đang đọc Brand Kit mặc định.
\`\`\`json
{"tool": "get_active_brand_kit", "arguments": {}}
\`\`\``;

    const res = parseFallbackToolCallFromText(raw);
    expect(res.toolCall).toEqual({
      name: "get_active_brand_kit",
      arguments: {},
    });
  });

  it("returns null toolCall when response is plain text", () => {
    const res = parseFallbackToolCallFromText("Xin chào, tôi đã hoàn tất.");
    expect(res.toolCall).toBeNull();
    expect(res.thought).toBe("Xin chào, tôi đã hoàn tất.");
  });
});
