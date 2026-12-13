import { z } from "zod";

export const VIRAL_TREND_SYNTHESIS_PROMPT_VERSION = "v1.0.0";

export const SynthesizedTrendItemSchema = z.object({
  topicTitle: z.string().min(4).max(280),
  emotionalCore: z.string().min(10).max(800),
  hookTemplates: z.array(z.string().min(4).max(220)).min(1).max(5),
  visualMotifs: z.array(z.string().min(2).max(160)).min(1).max(6),
  recommendedVisualMode: z
    .enum(["CHARACTER_COMIC", "SYMBOLIC_ABSTRACT"])
    .default("CHARACTER_COMIC"),
  hashtags: z.array(z.string().min(1).max(60)).max(8).default([]),
});

export const ViralTrendSynthesisResultSchema = z.object({
  trends: z.array(SynthesizedTrendItemSchema).min(1).max(6),
});

export type SynthesizedTrendItemDto = z.infer<typeof SynthesizedTrendItemSchema>;
export type ViralTrendSynthesisResultDto = z.infer<
  typeof ViralTrendSynthesisResultSchema
>;

export interface ViralTrendSynthesisPromptInput {
  platform: "FACEBOOK" | "TIKTOK" | "INSTAGRAM";
  sourceName: string;
  category?: string;
  maxTrends?: number;
  posts: Array<{
    text: string;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    topComments: string[];
    hashtags: string[];
  }>;
}

export function buildViralTrendSynthesisPrompt(
  input: ViralTrendSynthesisPromptInput,
): {
  systemInstruction: string;
  userPrompt: string;
} {
  const maxTrends = Math.min(Math.max(input.maxTrends ?? 4, 1), 5);

  const systemInstruction = `Bạn là Giám đốc Nội dung (Content Strategist) chuyên phân tích xu hướng truyện tranh ngắn TikTok / Instagram / Facebook tại Việt Nam.
Nhiệm vụ của bạn là đọc chùm bài đăng đang có tương tác cao (views, likes, shares, bình luận) và đúc kết thành ${maxTrends} chủ đề xu hướng (Viral Trend Briefs) đắt giá nhất để biên kịch sáng tác câu chuyện gốc mới 100% (không sao chép nguyên văn bài gốc).

Trả về DUY NHẤT một JSON object hợp lệ (không bọc trong markdown code fence) theo đúng schema:
{
  "trends": [
    {
      "topicTitle": "Tên chủ đề xu hướng ngắn gọn, đánh thẳng vào tâm lý (VD: Hứa cưới khi vững vàng nhưng lại buông tay đúng ngày sinh nhật)",
      "emotionalCore": "Phân tích ngắn gọn nỗi đau / mâu thuẫn cảm xúc cốt lõi khiến người xem đồng cảm và bấm Share (2-3 câu tiếng Việt)",
      "hookTemplates": [
        "Mẫu câu mở đầu Slide 1 gây dừng lướt #1 (dưới 90 ký tự)",
        "Mẫu câu mở đầu Slide 1 gây dừng lướt #2",
        "Mẫu câu mở đầu Slide 1 gây dừng lướt #3"
      ],
      "visualMotifs": [
        "Chi tiết hình ảnh / vật kỷ niệm đắt giá dễ vẽ tranh #1",
        "Chi tiết hình ảnh #2",
        "Chi tiết hình ảnh #3"
      ],
      "recommendedVisualMode": "CHARACTER_COMIC hoặc SYMBOLIC_ABSTRACT",
      "hashtags": ["tamsu", "chuyentinhbuon", "truyentranh"]
    }
  ]
}

Quy tắc:
- Viết hoàn toàn bằng tiếng Việt tự nhiên, gần gũi với giới trẻ Việt Nam.
- Chọn "SYMBOLIC_ABSTRACT" nếu chủ đề mang tính chiêm nghiệm/ẩn dụ tối giản; chọn "CHARACTER_COMIC" nếu câu chuyện có diễn biến nhân vật rõ ràng.
- Không lặp lại y nguyên nội dung giữa các trend.`;

  const postBlocks = input.posts
    .slice(0, 22)
    .map((p, idx) => {
      const commentsBlock =
        p.topComments.length > 0
          ? `\n  Bình luận nổi bật: ${p.topComments.slice(0, 3).join(" | ")}`
          : "";
      const tagsBlock =
        p.hashtags.length > 0
          ? `\n  Hashtags: ${p.hashtags.slice(0, 6).join(", ")}`
          : "";
      return `[Bài #${idx + 1}] Views: ${p.views} | Likes: ${p.likes} | Shares: ${p.shares} | Comments: ${p.comments}\n  Nội dung: ${p.text.slice(0, 380)}${tagsBlock}${commentsBlock}`;
    })
    .join("\n\n");

  const userPrompt = `Nền tảng: ${input.platform}
Nguồn quét: ${input.sourceName}
Chủ đề mục tiêu: ${input.category ?? "tinh-yeu"}
Tổng số bài viral thu thập: ${input.posts.length}

Dữ liệu các bài đang viral:
${postBlocks}`;

  return { systemInstruction, userPrompt };
}
