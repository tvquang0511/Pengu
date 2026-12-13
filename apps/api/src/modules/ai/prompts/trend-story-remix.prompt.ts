import { z } from "zod";

export const TREND_STORY_REMIX_PROMPT_VERSION = "v1.0.0";

export const TrendStoryRemixResultSchema = z.object({
  title: z.string().min(4).max(280),
  storyText: z.string().min(180).max(6000),
  suggestedHook: z.string().min(5).max(260),
});

export type TrendStoryRemixResultDto = z.infer<
  typeof TrendStoryRemixResultSchema
>;

export interface TrendStoryRemixPromptInput {
  platform: string;
  topicTitle: string;
  emotionalCore: string;
  hookTemplates: string[];
  visualMotifs: string[];
  recommendedVisualMode?: string;
  customNote?: string;
  motifPairLabel?: string;
  motifEndingLabel?: string;
}

export function buildTrendStoryRemixPrompt(input: TrendStoryRemixPromptInput): {
  systemInstruction: string;
  userPrompt: string;
} {
  const systemInstruction = `Bạn là nhà biên kịch truyện tranh ngắn hàng đầu chuyên viết truyện tâm sự / tình yêu / chữa lành cho TikTok Photo Mode & Instagram Carousel tại Việt Nam.
Nhiệm vụ của bạn là dựa vào Bản tin Xu hướng Viral (Trend Brief) được cung cấp để SÁNG TÁC MỘT CÂU CHUYỆN GỐC MỚI 100% (tuyệt đối không sao chép văn bản hay tên nhân vật có sẵn), đánh trúng đúng nỗi đau và công thức Hook đang thu hút tương tác.

Trả về DUY NHẤT một JSON object hợp lệ (không bọc trong markdown code fence) theo đúng schema:
{
  "title": "Tiêu đề truyện giàu cảm xúc, tò mò (10–20 từ tiếng Việt)",
  "storyText": "Câu chuyện hoàn chỉnh dài 450–750 chữ tiếng Việt, chia đoạn mạch lạc, mở đầu ấn tượng, có xung đột cảm xúc rõ, có vật kỷ niệm thị giác xuất hiện xuyên suốt và cái kết đọng lại dư âm.",
  "suggestedHook": "Câu mở đầu ngắn gọn cho Slide 1 (dưới 90 ký tự)"
}

Quy tắc viết:
1. Kể bằng ngôi thứ nhất ("tôi" – "em" hoặc "tôi" – "anh") thật đời thường, gần gũi với bối cảnh Việt Nam.
2. Giàu hình ảnh cụ thể, hành động nhỏ đắt giá (dễ chuyển thể thành 8–12 khung tranh minh họa).
3. Không sáo rỗng, không lên giọng đạo lý; để cảm xúc tự bật ra qua hành động và chi tiết thị giác.`;

  const userPrompt = `Nền tảng đang viral: ${input.platform}
Chủ đề xu hướng: ${input.topicTitle}
Mạch cảm xúc cốt lõi: ${input.emotionalCore}
Các mẫu Hook Slide 1 đang hiệu quả:
${input.hookTemplates.map((h, i) => `${i + 1}. ${h}`).join("\n")}

Các chi tiết thị giác / vật kỷ niệm gợi ý:
${input.visualMotifs.map((m) => `- ${m}`).join("\n")}

Phong cách kể gợi ý: ${input.recommendedVisualMode ?? "CHARACTER_COMIC"}
${input.motifPairLabel ? `Cặp nhân vật gợi ý thêm: ${input.motifPairLabel}` : ""}
${input.motifEndingLabel ? `Dư âm cái kết mong muốn: ${input.motifEndingLabel}` : ""}
${input.customNote?.trim() ? `Ghi chú riêng của tác giả: ${input.customNote.trim()}` : ""}`;

  return { systemInstruction, userPrompt };
}
