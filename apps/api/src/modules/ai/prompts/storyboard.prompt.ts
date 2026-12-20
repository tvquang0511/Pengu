import { getStoryDirection } from "../../comics/directions/direction-registry.js";
import type { StoryboardPromptInput } from "../llm-provider.interface.js";

export const STORYBOARD_PROMPT_VERSION = "v2.0.0";

export function buildStoryboardPrompt(input: StoryboardPromptInput): {
  systemInstruction: string;
  userPrompt: string;
} {
  const language = input.language ?? "vi";
  const directionDef = getStoryDirection(
    input.direction ?? input.visualMode ?? "CHARACTER_COMIC",
  );
  const defaultAccent = input.accentColorName?.trim() || "crimson red marker";

  if (directionDef.id !== "CHARACTER_COMIC") {
    const systemInstruction = directionDef.buildStoryboardSystemPrompt({
      targetPanelCount: input.targetPanelCount,
      language,
      accentColorName: defaultAccent,
    });

    const userPrompt = `Tiêu đề: ${input.title}
Chế độ kể chuyện: ${directionDef.id} (${directionDef.name})
Phong cách vẽ: ${input.artStyleName ?? "Phong cách tối giản"}
Ngôn ngữ lời dẫn: ${language}
Opening Hook: ${input.openingHook ?? "N/A"}
Tóm tắt: ${input.summary ?? "N/A"}
Xung đột chính / Vật thể mỏ neo: ${input.coreConflict ?? "N/A"}
Cái kết: ${input.ending ?? "N/A"}

Nội dung câu chuyện gốc:
"""
${input.originalText}
"""`;

    return { systemInstruction, userPrompt };
  }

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
      "narration": "BẮT BUỘC có lời dẫn kể chuyện bằng ngôn ngữ ${language} (55–95 ký tự, tối đa 110 ký tự; nếu có câu nói nhân vật thì lồng trực tiếp dạng trích dẫn trong lời dẫn này)",
      "dialogue": [],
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
1. MỌI panel đều BẮT BUỘC có "narration" khác rỗng (55–95 ký tự, giàu cảm xúc, tự nhiên) để render vào hộp chữ vuông ở trên cùng slide; luôn để "dialogue": [] để không sinh bong bóng tròn che mất tranh.
2. Không đưa chữ viết hay bong bóng thoại vào sceneDescription.
3. Số lượng phần tử trong mảng "panels" phải đúng ${input.targetPanelCount}.`;

  const userPrompt = `Tiêu đề: ${input.title}
Hướng đi kể chuyện: CHARACTER_COMIC (Bám sát nhân vật)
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
