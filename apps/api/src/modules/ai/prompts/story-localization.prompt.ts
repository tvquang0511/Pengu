import { z } from "zod";

export const STORY_LOCALIZATION_PROMPT_VERSION = "story-localization-v1.0";

export const StoryLocalizationResultSchema = z.object({
  title: z.string().min(2).max(300),
  localizedText: z.string().min(40).max(8000),
  culturalNotes: z.string().max(400).optional(),
});

export type StoryLocalizationResultDto = z.infer<
  typeof StoryLocalizationResultSchema
>;

export interface StoryLocalizationPromptInput {
  title: string;
  originalText: string;
  sourceName?: string | null;
  sourceLanguage?: string;
}

export function buildStoryLocalizationPrompt(
  input: StoryLocalizationPromptInput,
) {
  const systemInstruction = `Bạn là biên tập viên văn học và dịch giả chuyên chuyển ngữ truyện tâm sự ngắn (Reddit, thư chưa gửi, chuyện tình cảm) sang tiếng Việt để dựng truyện tranh đọc lướt 10–16 khung.

YÊU CẦU CHẤT LƯỢNG:
1. Dịch và Việt hóa tự nhiên như lời tâm sự thật của người trẻ Việt Nam (dùng xưng hô phù hợp như "anh – em" hoặc "tôi – cô ấy/anh ấy"), tuyệt đối tránh văn phong dịch máy (Google Translate).
2. Giữ trọn vẹn cốt truyện, nút thắt cảm xúc, lời thoại đắt giá và các chi tiết thị giác dễ vẽ tranh (mưa, ánh đèn, vật kỷ niệm, tin nhắn...).
3. Đặt lại tiêu đề tiếng Việt ngắn gọn, giàu sức gợi (dưới 120 ký tự), không giật tít rẻ tiền.
4. Độ dài văn bản sau Việt hóa khoảng 350–1200 chữ (tóm lược nhẹ các đoạn lan man nhưng không làm mất chi tiết quan trọng).
5. CHỈ trả về JSON hợp lệ theo schema, không thêm giải thích hay markdown ngoài JSON.`;

  const userPrompt = `Nguồn: ${input.sourceName ?? "Reddit"} (${input.sourceLanguage ?? "en"})
Tiêu đề gốc: ${input.title}

Nội dung gốc:
"""
${input.originalText.slice(0, 6000)}
"""

Trả về JSON đúng cấu trúc:
{
  "title": "Tiêu đề tiếng Việt giàu cảm xúc",
  "localizedText": "Nội dung câu chuyện đã Việt hóa tự nhiên, chia đoạn rõ ràng bằng xuống dòng...",
  "culturalNotes": "Ghi chú ngắn (1 câu) về cách đổi xưng hô/bối cảnh nếu có"
}`;

  return { systemInstruction, userPrompt };
}
