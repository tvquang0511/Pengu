import { z } from "zod";

export const STORY_LOCALIZATION_PROMPT_VERSION = "story-localization-v2.1";
export const MAX_LOCALIZATION_SINGLE_CHUNK_CHARS = 5500;
export const MAX_LOCALIZATION_TOTAL_CHARS = 24000;

export const StoryLocalizationResultSchema = z.object({
  title: z.string().min(2).max(300),
  localizedText: z.string().min(30).max(24000),
  culturalNotes: z.string().max(600).optional(),
});

export type StoryLocalizationResultDto = z.infer<
  typeof StoryLocalizationResultSchema
>;

export interface StoryLocalizationPromptInput {
  title: string;
  originalText: string;
  sourceName?: string | null;
  sourceLanguage?: string;
  chunkIndex?: number;
  totalChunks?: number;
}

export function splitStoryIntoTranslationChunks(
  rawText: string,
  maxChunkChars = MAX_LOCALIZATION_SINGLE_CHUNK_CHARS,
): string[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  if (normalized.length <= maxChunkChars) {
    return [normalized];
  }

  const paragraphs = normalized.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = "";

  const pushCurrent = () => {
    if (current.trim()) {
      chunks.push(current.trim());
      current = "";
    }
  };

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    if (trimmed.length > maxChunkChars) {
      pushCurrent();
      const sentences = trimmed.split(/(?<=[.!?…])\s+/);
      let sentenceBuf = "";
      for (const sentence of sentences) {
        if (sentence.length > maxChunkChars) {
          if (sentenceBuf.trim()) {
            chunks.push(sentenceBuf.trim());
            sentenceBuf = "";
          }
          for (let i = 0; i < sentence.length; i += maxChunkChars) {
            chunks.push(sentence.slice(i, i + maxChunkChars));
          }
          continue;
        }
        const candidate = sentenceBuf
          ? `${sentenceBuf} ${sentence}`
          : sentence;
        if (candidate.length > maxChunkChars) {
          chunks.push(sentenceBuf.trim());
          sentenceBuf = sentence;
        } else {
          sentenceBuf = candidate;
        }
      }
      if (sentenceBuf.trim()) {
        chunks.push(sentenceBuf.trim());
      }
      continue;
    }

    const candidate = current ? `${current}\n\n${trimmed}` : trimmed;
    if (candidate.length > maxChunkChars) {
      pushCurrent();
      current = trimmed;
    } else {
      current = candidate;
    }
  }

  pushCurrent();
  return chunks;
}

export function buildStoryLocalizationPrompt(
  input: StoryLocalizationPromptInput,
) {
  const isChunked =
    typeof input.totalChunks === "number" && input.totalChunks > 1;
  const chunkInstruction = isChunked
    ? `\nLƯU Ý PHÂN ĐOẠN: Đây là PHẦN ${(input.chunkIndex ?? 0) + 1}/${input.totalChunks} của câu chuyện. Hãy dịch ĐẦY ĐỦ từ đầu đến cuối phần này, giữ liền mạch giọng kể và đại từ xưng hô, KHÔNG viết lời mở đầu hay kết luận tự bịa.`
    : "";

  const systemInstruction = `Bạn là dịch giả văn học chuyên chuyển ngữ truyện tự sự ngắn sang tiếng Việt tự nhiên, giàu cảm xúc và trung thành tuyệt đối với nguyên tác.

QUY TẮC CHUYỂN NGỮ BẮT BUỘC:
1. Nhận diện đúng giọng kể của tác giả (tâm sự chân thật, dịu dàng, hài khô, căng thẳng, day dứt...) và giữ nhất quán giọng đó từ đầu đến cuối.
2. Dịch theo ý nghĩa và sắc thái tiếng Việt tự nhiên, mượt mà; tránh bám cứng trật tự từ tiếng Anh kiểu dịch máy.
3. Chọn đại từ xưng hô đúng quan hệ nhân vật và ngữ cảnh thực tế trong bài (tôi – cô ấy/anh ấy, tôi – mẹ, mình – cậu, anh – em...); KHÔNG mặc định biến mọi câu chuyện thành "anh – em".
4. TUYỆT ĐỐI KHÔNG TÓM LƯỢC, KHÔNG CẮT BỚT ĐOẠN CUỐI, KHÔNG TỰ Ý ĐỔI TÌNH TIẾT: giữ nguyên sự kiện, tên riêng, con số, thời gian, địa điểm, lời thoại, vật kỷ niệm/chi tiết thị giác, phủ định và cái kết của truyện.
5. Thành ngữ hoặc tiếng lóng chỉ chuyển sang cách diễn đạt tiếng Việt tương đương về sắc thái, không tự ý đổi bối cảnh văn hóa của câu chuyện.
6. GIỮ NHỊP CÂU NGẮN & NGẮT ĐOẠN CẢM XÚC: Nếu nguyên tác dùng các câu ngắn đứt quãng để tạo sức nặng cảm xúc, hãy giữ nguyên nhịp câu ngắn đó trong tiếng Việt (không gộp nhiều câu ngắn thành câu ghép dài kiểu văn báo chí).
7. Mọi giải thích về lựa chọn từ ngữ/xưng hô (nếu có) chỉ đặt trong trường "culturalNotes", tuyệt đối không chèn nhận xét vào nội dung truyện.${chunkInstruction}
8. CHỈ trả về JSON hợp lệ theo schema, không kèm markdown hay văn bản ngoài JSON.`;

  const userPrompt = `Nguồn: ${input.sourceName ?? "External Source"} (${input.sourceLanguage ?? "en"})${isChunked ? ` · Phần ${(input.chunkIndex ?? 0) + 1}/${input.totalChunks}` : ""}
Tiêu đề gốc: ${input.title}

Nội dung gốc cần chuyển ngữ đầy đủ:
"""
${input.originalText}
"""

Trả về JSON đúng cấu trúc:
{
  "title": "Tiêu đề tiếng Việt tự nhiên, trung thành với tiêu đề gốc",
  "localizedText": "Toàn bộ nội dung đã chuyển ngữ sang tiếng Việt tự nhiên, giữ nguyên chia đoạn bằng xuống dòng...",
  "culturalNotes": "Ghi chú ngắn (1-2 câu) về lựa chọn xưng hô hoặc thành ngữ đã xử lý"
}`;

  return { systemInstruction, userPrompt };
}
