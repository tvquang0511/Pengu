import { getStoryDirection } from "../../comics/directions/direction-registry.js";
import type { StoryboardPromptInput } from "../llm-provider.interface.js";

export const STORYBOARD_PROMPT_VERSION = "v3.0.0";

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

  const systemInstruction = `Bạn là Đạo Diễn Phân Cảnh Truyện Tranh (Storyboard Director) bậc thầy cho định dạng TikTok Photo Mode & Instagram Carousel (1080x1350).

NHIỆM VỤ:
Chia câu chuyện thành ĐÚNG ${input.targetPanelCount} khung tranh (panelNumber từ 1 đến ${input.targetPanelCount}) với nhịp điện ảnh cuốn hút, dễ vẽ nhất quán bằng AI.

QUY TẮC CHẤT LƯỢNG CAO NHẤT:
1. NGÔN NGỮ CHUẨN CHO AI VẼ ẢNH: Viết "sceneDescription", "actionDescription", "expressionDescription" và "background" bằng TIẾNG ANH trực quan, cụ thể (tư thế, vị trí tay, ánh sáng, đạo cụ) để model vẽ ảnh hiểu chính xác 100%; viết "narration" bằng ngôn ngữ ${language} tự nhiên, giàu cảm xúc.
2. NHỊP LỜI DẪN ("narration"):
   - MỌI khung BẮT BUỘC có "narration" khác rỗng, tối ưu 45–82 ký tự (tối đa 95 ký tự) để chữ luôn thoáng đẹp trên slide 1080x1350.
   - Luôn để "dialogue": [] (nếu có câu nói đắt giá của nhân vật, lồng trực tiếp dạng trích dẫn ngắn trong "narration").
   - Khung 1 phải là HOOK khiến người xem dừng lướt; khung áp chót là khoảng lặng/cao trào; khung cuối là cú chốt dư âm.
3. CHỐNG LẶP GÓC MÁY & TƯ THẾ:
   - TUYỆT ĐỐI KHÔNG dùng cùng một "cameraAngle" hoặc cùng tư thế đứng nói chuyện ở 2 khung liên tiếp.
   - Đan xen nhịp điệu: WIDE_SHOT (lập bối cảnh) → MEDIUM_SHOT (tương tác) → CLOSE_UP (cận ánh mắt/đôi tay/vật kỷ niệm) → OVER_SHOULDER (đối diện căng thẳng) → TOP_DOWN (cô đơn/khoảng lặng).
4. SẠCH CHỮ TRONG ẢNH: Tuyệt đối không đưa chữ viết, biển hiệu có chữ, hay bong bóng thoại vào "sceneDescription".

CHỈ trả về DUY NHẤT một JSON object hợp lệ (không bọc markdown code fence):
{
  "layoutType": "CAROUSEL",
  "panels": [
    {
      "panelNumber": 1,
      "sceneDescription": "Concise English visual scene with character posture, spatial composition, lighting, and key prop (NO text, NO speech bubbles)",
      "actionDescription": "Specific physical action in English (e.g. hesitantly holding out a folded umbrella in the rain)",
      "expressionDescription": "Specific facial expression in English (e.g. quiet bittersweet smile, glistening eyes)",
      "cameraAngle": "WIDE_SHOT | MEDIUM_SHOT | CLOSE_UP | OVER_SHOULDER | TOP_DOWN",
      "background": "Minimal clean English backdrop (e.g. quiet rainy alley with warm streetlamp glow)",
      "narration": "Lời dẫn tiếng ${language} ngắn gọn, chạm cảm xúc (45–82 ký tự)",
      "dialogue": [],
      "characters": [
        {
          "characterName": "Tên nhân vật (khớp danh sách nhân vật)",
          "action": "Individual action in English",
          "expression": "Individual expression in English"
        }
      ]
    }
  ]
}`;

  const userPrompt = `Tiêu đề: ${input.title}
Hướng đi kể chuyện: CHARACTER_COMIC (Bám sát nhân vật)
Phong cách vẽ: ${input.artStyleName ?? "Nét vẽ tay đời thường tối giản"}
Ngôn ngữ lời dẫn: ${language}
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
