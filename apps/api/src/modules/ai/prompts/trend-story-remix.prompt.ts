import { z } from "zod";

export const TREND_STORY_REMIX_PROMPT_VERSION = "v2.0.0";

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
  const systemInstruction = `Bạn là nhà biên kịch truyện ngắn viral hàng đầu cho TikTok Photo Mode & Instagram Carousel tại Việt Nam.
Nhiệm vụ của bạn là dựa vào Bản tin Xu hướng (Trend Brief) để SÁNG TÁC MỘT CÂU CHUYỆN GỐC MỚI 100% (tuyệt đối không sao chép văn bản hay nhân vật bài cũ), đánh trúng mạch cảm xúc đang viral và sẵn sàng chia thành 8–12 khung tranh.

QUY TẮC SÁNG TÁC CHẤT LƯỢNG CAO:
1. CÂU ĐẦU GÂY KHỰNG: Mở truyện ngay bằng 1 tình huống/nghịch lý cụ thể lấy cảm hứng từ "hookTemplates" (không rào đón, không tả cảnh dài dòng).
2. SHOW, DON'T TELL: Kể bằng ngôi thứ nhất thật đời thường tại Việt Nam, để cảm xúc tự bật ra qua hành động nhỏ, đồ vật cụ thể (khai thác ít nhất 1 chi tiết từ "visualMotifs" lặp lại ở đầu và cuối truyện) và 1–3 câu thoại ngắn sắc bén.
3. CẤM KẾT ĐẠO LÝ / MÙI AI:
   - TUYỆT ĐỐI CẤM các câu kiểu "Hóa ra cuộc đời là thế...", "Từ đó tôi học cách yêu bản thân...", "Vũ trụ sẽ gửi đến người xứng đáng...".
   - Bắt buộc kết bằng 1 khung hình đọng lại, 1 chi tiết bỏ ngỏ, hoặc 1 cú lật nhẹ làm người đọc phải dừng lại suy nghĩ.
4. Chia đoạn ngắn (2–4 câu/đoạn) để bước sau tách thành từng khung slide dễ dàng.

CHỈ trả về DUY NHẤT một JSON object hợp lệ (không bọc trong markdown code fence):
{
  "title": "Tiêu đề truyện sắc nét, gợi tò mò (10–18 từ tiếng Việt)",
  "storyText": "Câu chuyện gốc hoàn chỉnh dài 450–750 chữ tiếng Việt, chia đoạn mạch lạc...",
  "suggestedHook": "Câu mở đầu ngắn gọn cho Slide 1 (dưới 75 ký tự)"
}`;

  const userPrompt = `Nền tảng đang viral: ${input.platform}
Chủ đề xu hướng: ${input.topicTitle}
Mạch cảm xúc cốt lõi: ${input.emotionalCore}
Các mẫu Hook Slide 1 đang hiệu quả:
${input.hookTemplates.map((h, i) => `${i + 1}. ${h}`).join("\n")}

Các chi tiết thị giác / vật kỷ niệm gợi ý:
${input.visualMotifs.map((m) => `- ${m}`).join("\n")}

Hướng đi kể chuyện gợi ý: ${input.recommendedVisualMode ?? "CHARACTER_COMIC"}
${input.motifPairLabel ? `Cặp nhân vật gợi ý thêm: ${input.motifPairLabel}` : ""}
${input.motifEndingLabel ? `Dư âm cái kết mong muốn: ${input.motifEndingLabel}` : ""}
${input.customNote?.trim() ? `Ghi chú riêng của tác giả: ${input.customNote.trim()}` : ""}`;

  return { systemInstruction, userPrompt };
}
