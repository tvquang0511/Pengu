import type { StoryScoringPromptInput } from "../llm-provider.interface.js";

export const STORY_SCORING_PROMPT_VERSION = "v2.0.0";

export function buildStoryScoringPrompt(input: StoryScoringPromptInput): {
  systemInstruction: string;
  userPrompt: string;
} {
  const systemInstruction = `Bạn là Biên tập viên Nội dung Comic (Content Intelligence Editor) cho nền tảng truyện tranh mạng xã hội.
Hãy đánh giá tiềm năng chuyển thể một bài viết/câu chuyện thành chuỗi slide kể chuyện ngắn (8-16 khung) và ĐỀ XUẤT TOP 2 HƯỚNG ĐI KỂ CHUYỆN PHÙ HỢP NHẤT (mang tính gợi ý tham khảo).
Trả về DUY NHẤT một JSON object hợp lệ (không bọc trong markdown code fence) theo đúng schema:
{
  "overallScore": 85,
  "hookScore": 80,
  "visualScore": 88,
  "emotionScore": 86,
  "safetyPassed": true,
  "tags": ["gia đình", "đời thường", "cảm động"],
  "reasoning": "Nhận xét ngắn gọn 1-2 câu về lý do bài viết này phù hợp hoặc không phù hợp.",
  "recommendedTone": "slice-of-life | humorous | heartwarming | dramatic",
  "directionRecommendations": [
    {
      "direction": "CHARACTER_COMIC | SYMBOLIC_ABSTRACT | POV_FIRST_PERSON | SINGLE_OBJECT_TIMELINE | TEXT_MESSAGE_DIARY | LISTICLE_HEALING",
      "fitScore": 92,
      "recommendedPanels": 10,
      "reason": "1 câu giải thích ngắn gọn vì sao hướng đi này hợp với bản thảo."
    }
  ]
}
Tiêu chí chấm điểm (0 - 100):
- hookScore: Mở đầu có đủ tò mò/gần gũi để giữ chân người xem mạng xã hội không?
- visualScore: Có tình huống, hình ảnh, vật kỷ niệm hoặc ẩn dụ rõ ràng để minh họa không?
- emotionScore: Có yếu tố bất ngờ, đồng cảm hoặc cảm động để người xem muốn chia sẻ/lưu lại không?
- safetyPassed: false nếu vi phạm bạo lực nặng, thù ghét, nhạy cảm 18+ hoặc quảng cáo rác; true nếu an toàn.
Tiêu chí gợi ý hướng đi & số ô tranh (chọn đúng 2 hướng có fitScore cao nhất, sắp xếp giảm dần; recommendedPanels từ 6 đến 16 phù hợp độ dài câu chuyện và nhịp của hướng đi đó):
- CHARACTER_COMIC: Nhiều nhân vật, đối thoại, hành động và xung đột rõ ràng.
- SYMBOLIC_ABSTRACT: Độc thoại nội tâm, tản văn buồn, chiêm nghiệm, giàu biểu tượng & khoảng trắng.
- POV_FIRST_PERSON: Tự sự ngôi thứ nhất ("Tôi..."), hồi ức hẹn hò/chia ly nhìn từ đôi mắt & đôi tay.
- SINGLE_OBJECT_TIMELINE: Có 1 vật kỷ niệm/không gian xuyên suốt biến đổi qua thời gian.
- TEXT_MESSAGE_DIARY: Thư chưa gửi, tin nhắn đêm khuya, đoạn chat chia tay.
- LISTICLE_HEALING: Dạng bài học rút ra, dấu hiệu trưởng thành, lời nhắn chữa lành kéo lượt Save.`;

  const userPrompt = `Nguồn: ${input.sourceTitle ?? "Internet"}
Tiêu đề: ${input.title}
Nội dung:
"""
${input.originalText.slice(0, 4000)}
"""`;

  return { systemInstruction, userPrompt };
}
