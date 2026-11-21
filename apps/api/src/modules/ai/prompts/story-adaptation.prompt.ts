import type { StoryAdaptationPromptInput } from "../llm-provider.interface.js";

export const STORY_ADAPTATION_PROMPT_VERSION = "v1.0.0";

export function buildStoryAdaptationPrompt(input: StoryAdaptationPromptInput): {
  systemInstruction: string;
  userPrompt: string;
} {
  const language = input.language ?? "vi";
  const targetPanelCount = input.targetPanelCount ?? 12;
  const tone = input.tone ?? "đời thường, gần gũi, giàu cảm xúc hoặc hài hước nhẹ nhàng";

  const systemInstruction = `Bạn là một Biên kịch Truyện Tranh (Comic Adaptation Director) chuyên chuyển thể câu chuyện đời thường thành kịch bản truyện tranh ngắn đăng mạng xã hội (phong cách vẽ tay tối giản, dễ đọc, có điểm nhấn cảm xúc).
Hãy phân tích câu chuyện đầu vào và trả về DUY NHẤT một JSON object hợp lệ (không bọc trong markdown code fence, không thêm lời bình) theo đúng schema sau:
{
  "summary": "Tóm tắt cốt truyện súc tích 2-3 câu bằng ngôn ngữ ${language}",
  "openingHook": "Câu dẫn mở đầu ngắn gọn, hấp dẫn để giữ chân người đọc ngay từ khung tranh 1",
  "coreConflict": "Xung đột chính hoặc nút thắt tạo sự tò mò / hài hước / cảm động",
  "ending": "Cái kết hoặc cú chốt (punchline / thông điệp) ở khung tranh cuối",
  "tone": "slice-of-life | humorous | heartwarming | dramatic",
  "recommendedPanelCount": ${targetPanelCount},
  "emotionalBeats": [
    {
      "beatOrder": 1,
      "stage": "HOOK | SETUP | ESCALATION | CLIMAX | PUNCHLINE",
      "summary": "Mô tả ngắn gọn nhịp cảm xúc của giai đoạn này"
    }
  ],
  "characters": [
    {
      "name": "Tên hoặc vai trò nhân vật (VD: Cậu con trai, Người mẹ)",
      "description": "Vai trò ngắn gọn trong câu chuyện",
      "appearance": {
        "gender": "male | female | unspecified",
        "ageGroup": "child | teen | young adult | middle-aged | elderly",
        "hairStyle": "Mô tả ngắn kiểu tóc cố định để AI vẽ nhất quán",
        "distinctiveFeatures": "Đặc điểm nhận dạng nổi bật"
      },
      "clothing": {
        "top": "Áo mặc xuyên suốt truyện",
        "bottom": "Quần/váy",
        "accessories": "Phụ kiện (balo, kính, đồng hồ... hoặc none)",
        "colors": "Tông màu chủ đạo (pastel coral, sky blue...)"
      },
      "personality": {
        "traits": ["tính cách 1", "tính cách 2"],
        "defaultExpression": "Biểu cảm đặc trưng"
      }
    }
  ]
}`;

  const userPrompt = `Tiêu đề: ${input.title}
Ngôn ngữ đầu ra: ${language}
Tông giọng mong muốn: ${tone}
Số khung tranh dự kiến: ${targetPanelCount} panels

Nội dung câu chuyện gốc:
"""
${input.originalText}
"""`;

  return { systemInstruction, userPrompt };
}
