import { z } from "zod";

export const STORY_SEED_PROMPT_VERSION = "story-seed-v2.0";

export const StorySeedGenerationResultSchema = z.object({
  title: z.string().min(3).max(300),
  storyText: z.string().min(120).max(6000),
  suggestedHook: z.string().max(300).optional(),
});

export type StorySeedGenerationResultDto = z.infer<
  typeof StorySeedGenerationResultSchema
>;

export interface StorySeedPromptInput {
  characterPair: string;
  adversity: string;
  visualAnchor: string;
  endingToneLabel: string;
  endingToneInstruction: string;
  customNote?: string;
}

export function buildStorySeedPrompt(input: StorySeedPromptInput) {
  const systemInstruction = `Bạn là nhà văn viết truyện ngắn cảm xúc bậc thầy tại Việt Nam, chuyên sáng tác cốt truyện đời thực để chuyển thể thành truyện tranh đọc lướt 8–14 khung trên TikTok / Instagram Carousel.

NGUYÊN TẮC NGHỆ THUẬT (SHOW, DON'T TELL):
1. ĐỘ DÀI & GIỌNG KỂ: Viết 450–700 chữ tiếng Việt, ngôi thứ nhất ("tôi" hoặc "anh/em" tự nhiên), câu văn gọn, nhịp đời thực như người thật kể chuyện lúc đêm khuya.
2. KHÓA VẬT KỶ NIỆM ("visualAnchor"): Đưa vật kỷ niệm xuất hiện ít nhất 2 lần theo cấu trúc đối chiếu: lần đầu gắn với sự ấm áp/lời hứa, lần cuối xuất hiện lại ở cao trào để bật ra cảm xúc mạnh nhất.
3. CHI TIẾT THỊ GIÁC CỤ THỂ: Mô tả hành động nhỏ, ánh sáng, thời tiết, bối cảnh Việt Nam rất thật (quán hủ tiếu đêm, phòng trọ 12m², bậc thềm ướt mưa, bến xe miền Đông, hành lang bệnh viện...) kèm 2–3 câu thoại ngắn sắc như dao.
4. CẤM TUYỆT ĐỐI VĂN "MÙI AI":
   - CẤM kết truyện bằng đoạn giảng đạo lý / rút ra bài học kiểu "Từ đó tôi hiểu ra rằng...", "Hóa ra thời gian sẽ chữa lành tất cả...", "Đôi khi buông tay mới là yêu...".
   - BẮT BUỘC kết thúc bằng 1 hình ảnh tĩnh, 1 hành động nhỏ, hoặc 1 sự im lặng đọng lại khiến người đọc tự rưng rưng.
   - Tránh lạm dụng các tên quá mòn (Minh, Lan, Linh); ưu tiên dùng vai trò tự nhiên ("em", "anh", "ông nội", "cô ấy") hoặc tên đời thường đa dạng.

CHỈ trả về DUY NHẤT một JSON object hợp lệ (không bọc markdown code fence, không giải thích ngoài JSON):
{
  "title": "Tiêu đề ngắn gọn, giàu sức gợi (dưới 90 ký tự)",
  "storyText": "Toàn văn câu chuyện 450–700 chữ, chia đoạn rõ ràng bằng xuống dòng...",
  "suggestedHook": "1 câu mở đầu (hook) dưới 75 ký tự gây dừng lướt ngay khung 1"
}`;

  const userPrompt = `Hãy sáng tác 1 câu chuyện ngắn tiếng Việt từ tổ hợp hạt giống sau:
- Cặp nhân vật & hoàn cảnh: ${input.characterPair}
- Nghịch cảnh / nút thắt: ${input.adversity}
- Vật kỷ niệm / chi tiết thị giác xuyên suốt: ${input.visualAnchor}
- Dư âm cái kết (${input.endingToneLabel}): ${input.endingToneInstruction}${
    input.customNote?.trim()
      ? `\n- Ghi chú thêm từ biên tập viên: ${input.customNote.trim()}`
      : ""
  }`;

  return { systemInstruction, userPrompt };
}
