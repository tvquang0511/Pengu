import { z } from "zod";

export const STORY_SEED_PROMPT_VERSION = "story-seed-v1.0";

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
  const systemInstruction = `Bạn là nhà biên kịch truyện ngắn cảm xúc Việt Nam chuyên viết cốt truyện cho truyện tranh dọc 10–16 khung (TikTok / Instagram Carousel).

NGUYÊN TẮC SÁNG TÁC:
1. Viết câu chuyện đời thực Việt Nam dài 450–700 chữ, ngôi thứ nhất ("tôi" hoặc "anh/em"), giọng văn mộc mạc, chân thật, không sến súa hay giáo điều.
2. Đưa vật kỷ niệm / chi tiết thị giác (visualAnchor) xuất hiện ít nhất 2 lần: một lần ở đầu/giữa (gắn với kỷ niệm) và một lần ở cao trào/cái kết (tạo cú chạm cảm xúc mạnh).
3. Giàu cảnh hành động cụ thể, bối cảnh đời thường Việt Nam (phòng trọ, quán ăn đêm, cơn mưa, bệnh viện, bến xe...) và 2–4 câu thoại ngắn đắt giá để bước sau dễ chuyển thành Storyboard.
4. Có nhịp mở đầu gây tò mò ngay câu đầu tiên, mâu thuẫn rõ ràng và cái kết đọng lại dư âm đúng với tông màu yêu cầu.
5. CHỈ trả về JSON hợp lệ theo đúng cấu trúc, không kèm giải thích ngoài JSON.`;

  const userPrompt = `Hãy sáng tác 1 câu chuyện ngắn tiếng Việt từ tổ hợp hạt giống sau:
- Cặp nhân vật & hoàn cảnh: ${input.characterPair}
- Nghịch cảnh / nút thắt: ${input.adversity}
- Vật kỷ niệm / chi tiết thị giác xuyên suốt: ${input.visualAnchor}
- Dư âm cái kết (${input.endingToneLabel}): ${input.endingToneInstruction}${
    input.customNote?.trim()
      ? `\n- Ghi chú thêm từ biên tập viên: ${input.customNote.trim()}`
      : ""
  }

Trả về JSON đúng cấu trúc:
{
  "title": "Tiêu đề ngắn gọn, chạm cảm xúc (dưới 100 ký tự)",
  "storyText": "Toàn văn câu chuyện 450–700 chữ, chia đoạn rõ ràng bằng xuống dòng...",
  "suggestedHook": "1 câu mở đầu (hook) dưới 20 chữ cho khung 1"
}`;

  return { systemInstruction, userPrompt };
}
