import { z } from "zod";
import { StoryDirectionEnum } from "../../comics/directions/story-direction.types.js";

export const VIRAL_TREND_SYNTHESIS_PROMPT_VERSION = "v2.0.0";

export const SynthesizedTrendItemSchema = z.object({
  topicTitle: z.string().min(4).max(280),
  emotionalCore: z.string().min(10).max(800),
  hookTemplates: z.array(z.string().min(4).max(220)).min(1).max(5),
  visualMotifs: z.array(z.string().min(2).max(160)).min(1).max(6),
  recommendedVisualMode: z.preprocess(
    (v) => {
      const parsed = StoryDirectionEnum.safeParse(
        typeof v === "string" ? v.trim().toUpperCase() : undefined,
      );
      return parsed.success ? parsed.data : "CHARACTER_COMIC";
    },
    StoryDirectionEnum.default("CHARACTER_COMIC"),
  ),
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

  const systemInstruction = `Bạn là Giám Đốc Chiến Lược Nội Dung Viral (Viral Content Strategist) cho hệ sinh thái truyện tranh ngắn TikTok Photo Mode, Instagram Carousel và Facebook tại Việt Nam.

NHIỆM VỤ:
Đọc kỹ chùm bài đăng đang có tương tác cao (chú ý đặc biệt tới các bài có tỷ lệ Share cao, bình luận đồng cảm hoặc đánh dấu [OUTLIER]), rút ra ${maxTrends} Bản tin Xu hướng (Viral Trend Briefs) sắc bén nhất để biên kịch sáng tác câu chuyện gốc mới 100%.

QUY TẮC CHỐNG SÁO RỖNG (ANTI-CLICHÉ — BẮT BUỘC):
1. TUYỆT ĐỐI CẤM các câu chữ "mùi AI" chung chung như: "Khi trái tim quá mệt mỏi, vũ trụ sẽ gửi đến bạn...", "chữa lành tâm hồn tổn thương nơi đô thị", "trong cuộc sống hiện đại đầy áp lực", "những cuộc gặp gỡ định mệnh".
2. MỖI câu trong "hookTemplates" (dưới 75 ký tự) PHẢI gắn với 1 tình huống đời thực cụ thể, 1 con số, 1 lời thoại thật hoặc 1 nghịch lý khiến người lướt phải khựng lại (VD tốt: "Anh hứa cưới em khi mua được xe, rồi anh đi đón người khác trên chiếc xe đó.", "5 năm bên nhau, thứ duy nhất còn lại là 1 chiếc bàn chải chưa kịp vứt.").
3. MỖI mục trong "visualMotifs" phải là vật thể/cảnh vẽ được ngay (VD: "hộp cơm nguội để trên yên xe dưới mưa", "chiếc nhẫn bạc đặt cạnh tờ giấy khám bệnh"), không viết khái niệm trừu tượng như "ánh sáng hy vọng".
4. Chọn đúng 1 trong 6 hướng đi phù hợp nhất cho "recommendedVisualMode":
   - CHARACTER_COMIC (truyện nhiều nhân vật/đối thoại)
   - SYMBOLIC_ABSTRACT (tản văn buồn/ẩn dụ tối giản)
   - POV_FIRST_PERSON (tự sự ngôi thứ nhất nhìn qua đôi tay/khung cửa)
   - SINGLE_OBJECT_TIMELINE (1 vật kỷ niệm biến đổi qua thời gian)
   - TEXT_MESSAGE_DIARY (tin nhắn chưa gửi/nhật ký đêm khuya)
   - LISTICLE_HEALING (cẩm nang/dấu hiệu/bài học chữa lành kéo lượt Save)
5. Không lặp lại ý giữa các trend; mỗi trend đại diện cho 1 góc khai thác khác biệt.

CHỈ trả về DUY NHẤT một JSON object hợp lệ (không bọc markdown code fence):
{
  "trends": [
    {
      "topicTitle": "Tên chủ đề cụ thể, đánh thẳng vào tâm lý người xem",
      "emotionalCore": "Phân tích sắc bén nỗi đau/mâu thuẫn thật khiến người xem bấm Share hoặc bình luận (2-3 câu tiếng Việt)",
      "hookTemplates": [
        "Câu Hook Slide 1 cụ thể, đời thực #1 (dưới 75 ký tự)",
        "Câu Hook Slide 1 cụ thể, đời thực #2",
        "Câu Hook Slide 1 cụ thể, đời thực #3"
      ],
      "visualMotifs": [
        "Vật kỷ niệm / chi tiết thị giác vẽ được ngay #1",
        "Vật kỷ niệm / chi tiết thị giác vẽ được ngay #2",
        "Vật kỷ niệm / chi tiết thị giác vẽ được ngay #3"
      ],
      "recommendedVisualMode": "CHARACTER_COMIC | SYMBOLIC_ABSTRACT | POV_FIRST_PERSON | SINGLE_OBJECT_TIMELINE | TEXT_MESSAGE_DIARY | LISTICLE_HEALING",
      "hashtags": ["tamsu", "chuyentinhbuon", "truyentranh"]
    }
  ]
}`;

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
