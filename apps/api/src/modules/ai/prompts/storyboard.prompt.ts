import type { StoryboardPromptInput } from "../llm-provider.interface.js";

export const STORYBOARD_PROMPT_VERSION = "v1.0.0";

export function buildStoryboardPrompt(input: StoryboardPromptInput): {
  systemInstruction: string;
  userPrompt: string;
} {
  const language = input.language ?? "vi";
  const characterList =
    input.characters.length > 0
      ? input.characters
          .map(
            (c) =>
              `- "${c.name}"${c.description ? `: ${c.description}` : ""}`,
          )
          .join("\n")
      : "- Nhân vật chính: Nhân vật trung tâm của câu chuyện";

  const systemInstruction = `Bạn là một Đạo diễn Storyboard Truyện Tranh (Comic Storyboard Artist) chuyên chia kịch bản thành các khung tranh (panels) rõ ràng, giàu cảm xúc, phù hợp phong cách vẽ tay tối giản đăng mạng xã hội.
Hãy chia câu chuyện thành ĐÚNG ${input.targetPanelCount} panels và trả về DUY NHẤT một JSON object hợp lệ (không bọc trong markdown code fence) theo đúng schema sau:
{
  "layoutType": "VERTICAL",
  "panels": [
    {
      "panelNumber": 1,
      "sceneDescription": "Mô tả chi tiết bối cảnh & bố cục khung hình để AI vẽ ảnh (không chứa chữ)",
      "actionDescription": "Hành động cụ thể của nhân vật trong khung hình",
      "expressionDescription": "Biểu cảm khuôn mặt (VD: thở dài, mắt tròn xoe ngạc nhiên, mỉm cười nhẹ)",
      "cameraAngle": "WIDE_SHOT | MEDIUM_SHOT | CLOSE_UP | OVER_SHOULDER | TOP_DOWN",
      "background": "Mô tả ngắn bối cảnh nền (VD: phòng khách đơn giản, cửa phòng ngủ)",
      "narration": "Lời dẫn ngắn gọn (tối đa 180 ký tự bằng ngôn ngữ ${language}, hoặc null nếu không cần)",
      "dialogue": [
        {
          "speaker": "Tên nhân vật nói",
          "text": "Câu thoại ngắn gọn tự nhiên (tối đa 120 ký tự bằng ngôn ngữ ${language})",
          "position": "top-left | top-right | bottom-left | bottom-right"
        }
      ],
      "characters": [
        {
          "characterName": "Tên nhân vật (khớp danh sách nhân vật)",
          "action": "Hành động riêng của nhân vật này",
          "expression": "Biểu cảm riêng của nhân vật này"
        }
      ]
    }
  ]
}
Quy tắc quan trọng:
1. Lời thoại (dialogue.text) phải ngắn gọn, súc tích (<= 120 ký tự) để không bị tràn bong bóng thoại khi render.
2. Không đưa chữ viết hay bong bóng thoại vào sceneDescription.
3. Số lượng phần tử trong mảng "panels" phải đúng ${input.targetPanelCount}.`;

  const userPrompt = `Tiêu đề: ${input.title}
Phong cách vẽ: ${input.artStyleName ?? "Nét vẽ tay đời thường tối giản"}
Ngôn ngữ lời thoại/lời dẫn: ${language}
Opening Hook: ${input.openingHook ?? "N/A"}
Tóm tắt: ${input.summary ?? "N/A"}
Xung đột chính: ${input.coreConflict ?? "N/A"}
Cái kết: ${input.ending ?? "N/A"}

Danh sách nhân vật:
${characterList}

Nội dung câu chuyện gốc:
"""
${input.originalText}
"""`;

  return { systemInstruction, userPrompt };
}
