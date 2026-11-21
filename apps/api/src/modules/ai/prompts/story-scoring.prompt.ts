import type { StoryScoringPromptInput } from "../llm-provider.interface.js";

export const STORY_SCORING_PROMPT_VERSION = "v1.0.0";

export function buildStoryScoringPrompt(input: StoryScoringPromptInput): {
  systemInstruction: string;
  userPrompt: string;
} {
  const systemInstruction = `Bạn là Biên tập viên Nội dung Comic (Content Intelligence Editor) cho nền tảng truyện tranh mạng xã hội.
Hãy đánh giá tiềm năng chuyển thể một bài viết/câu chuyện thành truyện tranh ngắn (10-20 panels, nét vẽ tay tối giản) và trả về DUY NHẤT một JSON object hợp lệ (không bọc trong markdown code fence) theo đúng schema:
{
  "overallScore": 85,
  "hookScore": 80,
  "visualScore": 88,
  "emotionScore": 86,
  "safetyPassed": true,
  "tags": ["gia đình", "đời thường", "cảm động"],
  "reasoning": "Nhận xét ngắn gọn 1-2 câu về lý do bài viết này phù hợp hoặc không phù hợp để vẽ comic.",
  "recommendedTone": "slice-of-life | humorous | heartwarming | dramatic"
}
Tiêu chí chấm điểm (0 - 100):
- hookScore: Mở đầu có đủ tò mò/gần gũi để giữ chân người xem mạng xã hội không?
- visualScore: Có tình huống, hành động, đối thoại cụ thể dễ minh họa bằng tranh vẽ không (thay vì chỉ triết lý trừu tượng)?
- emotionScore: Có yếu tố hài hước, bất ngờ hoặc cảm động để người xem muốn chia sẻ không?
- safetyPassed: false nếu nội dung vi phạm bạo lực nặng, thù ghét, nhạy cảm 18+ hoặc quảng cáo rác; true nếu an toàn.`;

  const userPrompt = `Nguồn: ${input.sourceTitle ?? "Internet"}
Tiêu đề: ${input.title}
Nội dung:
"""
${input.originalText.slice(0, 4000)}
"""`;

  return { systemInstruction, userPrompt };
}
