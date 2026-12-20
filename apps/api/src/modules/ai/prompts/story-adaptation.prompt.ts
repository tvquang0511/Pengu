import { getStoryDirection } from "../../comics/directions/direction-registry.js";
import type { StoryAdaptationPromptInput } from "../llm-provider.interface.js";

export const STORY_ADAPTATION_PROMPT_VERSION = "v3.0.0";

export function buildStoryAdaptationPrompt(input: StoryAdaptationPromptInput): {
  systemInstruction: string;
  userPrompt: string;
} {
  const language = input.language ?? "vi";
  const targetPanelCount = input.targetPanelCount ?? 12;
  const tone =
    input.tone ?? "đời thường, chân thật, giàu cảm xúc, không sáo rỗng";
  const directionDef = getStoryDirection(input.direction);

  const systemInstruction = `Bạn là Giám Đốc Biên Kịch Truyện Tranh (Comic Adaptation Director) chuyên chuyển thể truyện đời thực thành kịch bản chuỗi slide 6–16 khung cực cuốn cho TikTok Photo Mode & Instagram Carousel.

${directionDef.buildAdaptationInstruction()}

NGUYÊN TẮC CHẤT LƯỢNG CAO NHẤT:
1. OPENING HOOK ĐẮT GIÁ: Câu "openingHook" phải dài 10–18 từ, đánh thẳng vào mâu thuẫn, nghịch lý hoặc chi tiết gây tò mò ngay giây đầu tiên. CẤM mở đầu sáo rỗng kiểu "Trong cuộc sống hiện đại...", "Có những nỗi đau...".
2. CẤU TRÚC CẢM XÚC SẮC NÉT ("emotionalBeats"): Chia đúng 5 nhịp HOOK → SETUP → ESCALATION → CLIMAX → PUNCHLINE, mỗi nhịp phải gắn với 1 hình ảnh hoặc hành động cụ thể (Show, Don't Tell — không nói chung chung "nhân vật rất buồn").
3. CÁI KẾT ĐỌNG DƯ ÂM ("ending"): Kết bằng 1 hình ảnh, 1 hành động nhỏ, hoặc 1 sự thật lặng người — TUYỆT ĐỐI KHÔNG kết kiểu lên giọng đạo lý hay tổng kết bài học sáo rỗng.
4. QUY TẮC MÔ TẢ NHÂN VẬT CHO AI VẼ ẢNH: Nếu hướng đi yêu cầu nhân vật, hãy viết các trường "appearance" và "clothing" bằng cụm từ TIẾNG ANH trực quan, ngắn gọn, dễ khóa nhất quán (VD: "short messy black hair", "oversized beige cardigan, dark jeans") để truyền thẳng sang bước sinh ảnh không bị sai lệch.

CHỈ trả về DUY NHẤT một JSON object hợp lệ (không bọc trong markdown code fence, không thêm lời bình):
{
  "summary": "Tóm tắt cốt truyện súc tích 2-3 câu bằng ngôn ngữ ${language}",
  "openingHook": "Câu mở đầu gây dừng lướt ngay khung 1 (10-18 từ, ngôn ngữ ${language})",
  "coreConflict": "Xung đột chính, vật thể mỏ neo, hoặc nút thắt cảm xúc tạo lực hút",
  "ending": "Cú chốt giàu dư âm ở khung cuối (gắn với hình ảnh/chi tiết cụ thể)",
  "tone": "slice-of-life | humorous | heartwarming | dramatic | bittersweet",
  "recommendedPanelCount": ${targetPanelCount},
  "emotionalBeats": [
    {
      "beatOrder": 1,
      "stage": "HOOK | SETUP | ESCALATION | CLIMAX | PUNCHLINE",
      "summary": "Mô tả cụ thể sự kiện & chi tiết hình ảnh đắt giá của nhịp này"
    }
  ],
  "characters": ${
    directionDef.requiresCharacters
      ? `[
    {
      "name": "Tên hoặc vai trò nhân vật (VD: Minh, Người mẹ)",
      "description": "Vai trò ngắn gọn trong câu chuyện",
      "appearance": {
        "gender": "male | female | unspecified",
        "ageGroup": "child | teen | young adult | middle-aged | elderly",
        "hairStyle": "Concise English hair description (e.g. shoulder-length wavy dark hair)",
        "distinctiveFeatures": "Concise English visual anchor (e.g. thin round glasses, tired gentle eyes)"
      },
      "clothing": {
        "top": "Concise English top outfit kept across panels (e.g. faded grey hoodie)",
        "bottom": "Concise English bottom outfit (e.g. dark straight pants)",
        "accessories": "Concise English accessory or 'none' (e.g. worn red wool scarf)",
        "colors": "Concise English color palette (e.g. muted grey, crimson red)"
      },
      "personality": {
        "traits": ["tính cách 1", "tính cách 2"],
        "defaultExpression": "Concise English default expression (e.g. quiet wistful gaze)"
      }
    }
  ]`
      : "[]"
  }
}`;

  const userPrompt = `Tiêu đề: ${input.title}
Hướng đi kể chuyện: ${directionDef.id} (${directionDef.name})
Ngôn ngữ đầu ra (summary/hook/beats/ending): ${language}
Tông giọng mong muốn: ${tone}
Số khung tranh dự kiến: ${targetPanelCount} panels

Nội dung câu chuyện gốc:
"""
${input.originalText}
"""`;

  return { systemInstruction, userPrompt };
}
